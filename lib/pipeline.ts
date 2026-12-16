import "server-only";
import { randomUUID } from "node:crypto";
import { headerIndex, parseCsv, toCsv } from "./csv";
import { isUniqueViolation, sql, withTransaction } from "./db";
import { asBool, asInt, asObject, asStr, clampText, idOk, shanghaiStamp, shanghaiToday } from "./format";
import { normalizeStateToken } from "./geo";
import type { Actor } from "./http";
import { getProvider } from "./llm";
import type { LlmMode } from "./llm/types";
import { isStatus, sourceLabel, statusLabel, type LeadStatus } from "./labels";
import type { ActivityItem, DraftItem, LeadCard, LeadDetail, NoteItem, TaskItem } from "./records";
import { scoreByRules } from "./score";
import { roleChangeError } from "./labels";
import { memberRows } from "./workspace";

const LEAD_SELECT = `select l.id, l.status, l.owner_id, l.source, l.score, l.score_mode, l.score_provider, l.score_explanation, l.score_signals, l.updated_at,
  p.id as person_id, p.name as person_name, p.title, p.email, p.phone, p.is_sample as person_sample,
  c.id as company_id, c.name as company_name, c.industry, c.city, c.state, c.country, c.unit_count, c.brand,
  c.description, c.keywords, c.is_sample as company_sample,
  coalesce(owner.display_name, '') as owner_name
  from leads l
  join people p on p.id = l.person_id
  join companies c on c.id = l.company_id
  left join profiles owner on owner.id = l.owner_id`;

export async function listLeads(workspaceId: string): Promise<LeadCard[]> {
  const rows = await sql<Record<string, unknown>>(
    `${LEAD_SELECT} where l.workspace_id = $1 order by l.updated_at desc limit 300`,
    [workspaceId],
  );
  return rows.map(cardFrom);
}

export async function getLead(workspaceId: string, id: string): Promise<LeadDetail | null> {
  if (!idOk(id)) return null;
  const rows = await sql<Record<string, unknown>>(`${LEAD_SELECT} where l.workspace_id = $1 and l.id = $2`, [workspaceId, id]);
  const row = rows[0];
  if (!row) return null;
  const [notes, tasks, activities, drafts] = await Promise.all([
    sql<Record<string, unknown>>(
      `select n.id, n.body, n.created_at, coalesce(p.display_name, '成员') as author
       from notes n left join profiles p on p.id = n.author_id
       where n.workspace_id = $1 and n.lead_id = $2 order by n.created_at desc`,
      [workspaceId, id],
    ),
    sql<Record<string, unknown>>(
      `select t.id, t.title, to_char(t.due_on, 'YYYY-MM-DD') as due_on, t.status, t.assignee_id, t.created_at,
              coalesce(p.display_name, '未分配') as assignee_name
       from tasks t left join profiles p on p.id = t.assignee_id
       where t.workspace_id = $1 and t.lead_id = $2
       order by case when t.status = 'open' then 0 else 1 end, t.due_on nulls last`,
      [workspaceId, id],
    ),
    sql<Record<string, unknown>>(
      `select id, summary, kind, created_at from activities
       where workspace_id = $1 and lead_id = $2 order by created_at desc limit 40`,
      [workspaceId, id],
    ),
    sql<Record<string, unknown>>(
      `select d.id, d.subject, d.body, d.language, d.mode, d.provider, d.angle, d.created_at, coalesce(p.display_name, '成员') as author
       from drafts d left join profiles p on p.id = d.author_id
       where d.workspace_id = $1 and d.lead_id = $2 order by d.created_at desc limit 12`,
      [workspaceId, id],
    ),
  ]);
  const card = cardFrom(row);
  const signals = asObjectArray(row.score_signals);
  return {
    ...card,
    email: asStr(row.email),
    phone: asStr(row.phone),
    country: asStr(row.country, "US"),
    description: asStr(row.description),
    scoreExplanation: asStr(row.score_explanation),
    scoreSignals: signals,
    personId: asStr(row.person_id),
    companyId: asStr(row.company_id),
    notes: notes.map(noteFrom),
    tasks: tasks.map((item) => taskFrom(item, card.personName)),
    activities: activities.map(activityFrom),
    drafts: drafts.map(draftFrom),
  };
}

export async function listTasks(workspaceId: string): Promise<TaskItem[]> {
  const rows = await sql<Record<string, unknown>>(
    `select t.id, t.title, to_char(t.due_on, 'YYYY-MM-DD') as due_on, t.status, t.assignee_id, t.lead_id, t.created_at,
            coalesce(p.display_name, '未分配') as assignee_name,
            coalesce(person.name, '') as lead_name
     from tasks t
     left join profiles p on p.id = t.assignee_id
     left join leads l on l.id = t.lead_id
     left join people person on person.id = l.person_id
     where t.workspace_id = $1
     order by case when t.status = 'open' then 0 else 1 end, t.due_on nulls last, t.created_at desc
     limit 200`,
    [workspaceId],
  );
  return rows.map((row) => taskFrom(row, asStr(row.lead_name)));
}

export async function recentActivities(workspaceId: string): Promise<ActivityItem[]> {
  const rows = await sql<Record<string, unknown>>(
    `select id, summary, kind, created_at from activities
     where workspace_id = $1 order by created_at desc limit 8`,
    [workspaceId],
  );
  return rows.map(activityFrom);
}

export async function addLead(actor: Actor, personId: string): Promise<{ id: string } | { error: string }> {
  if (!idOk(personId)) return { error: "找不到这个联系人。" };
  const found = await sql<Record<string, unknown>>(
    `select p.id, p.name, p.title, p.is_sample as person_sample, c.id as company_id, c.industry, c.state, c.country,
            c.unit_count, c.brand, c.keywords, c.description, c.is_sample as company_sample
     from people p join companies c on c.id = p.company_id
     where p.id = $1 and (p.workspace_id is null or p.workspace_id = $2)
       and (c.workspace_id is null or c.workspace_id = $2)`,
    [personId, actor.workspaceId],
  );
  const person = found[0];
  if (!person) return { error: "找不到这个联系人。" };
  const sample = asBool(person.person_sample) || asBool(person.company_sample);
  const provider = await getProvider(actor.workspaceId);
  const scored = await provider.scoreLead({
    industry: asStr(person.industry),
    state: asStr(person.state),
    country: asStr(person.country, "US"),
    unitCount: asInt(person.unit_count),
    title: asStr(person.title),
    brand: asStr(person.brand),
    keywords: asStr(person.keywords),
    description: asStr(person.description),
    sample,
    icp: actor.icp,
  });
  const id = randomUUID();
  try {
    await withTransaction(async (query) => {
      await query(
        `insert into leads (id, workspace_id, person_id, company_id, status, owner_id, source, score, score_explanation, score_mode, score_provider, score_signals)
         values ($1,$2,$3,$4,'new',$5,$6,$7,$8,$9,$10,$11::jsonb)`,
        [
          id,
          actor.workspaceId,
          personId,
          asStr(person.company_id),
          actor.id,
          sample ? "catalog" : "manual",
          scored.score,
          scored.explanation,
          scored.mode,
          scored.providerLabel,
          JSON.stringify(scored.signals),
        ],
      );
      await query(
        `insert into activities (id, workspace_id, lead_id, actor_id, kind, summary) values ($1,$2,$3,$4,'created',$5)`,
        [randomUUID(), actor.workspaceId, id, actor.id, `${actor.name} 将 ${asStr(person.name)} 加入线索库，状态为「新线索」。`],
      );
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "这位联系人已经在线索库里。" };
    throw error;
  }
  return { id };
}

export async function updateLead(
  actor: Actor,
  leadId: string,
  patch: { status?: string; ownerId?: string | null },
): Promise<{ error: string } | { ok: true }> {
  if (!idOk(leadId)) return { error: "找不到这条线索。" };
  const rows = await sql<Record<string, unknown>>(
    `select l.status, l.owner_id, p.name from leads l join people p on p.id = l.person_id
     where l.workspace_id = $1 and l.id = $2`,
    [actor.workspaceId, leadId],
  );
  const current = rows[0];
  if (!current) return { error: "找不到这条线索。" };
  const nextStatus = patch.status == null ? null : patch.status;
  if (nextStatus != null && !isStatus(nextStatus)) return { error: "未知的线索状态。" };
  let nextOwner = patch.ownerId;
  if (nextOwner) {
    if (!idOk(nextOwner)) return { error: "负责人不在这个团队里。" };
    const member = await sql(`select 1 from workspace_members where workspace_id = $1 and user_id = $2`, [
      actor.workspaceId,
      nextOwner,
    ]);
    if (!member.length) return { error: "负责人不在这个团队里。" };
  }
  await withTransaction(async (query) => {
    if (nextStatus && nextStatus !== asStr(current.status)) {
      await query(`update leads set status = $1, updated_at = now() where id = $2 and workspace_id = $3`, [
        nextStatus,
        leadId,
        actor.workspaceId,
      ]);
      await query(
        `insert into activities (id, workspace_id, lead_id, actor_id, kind, summary) values ($1,$2,$3,$4,'status',$5)`,
        [
          randomUUID(),
          actor.workspaceId,
          leadId,
          actor.id,
          `${actor.name} 把 ${asStr(current.name)} 的状态从「${statusLabel(asStr(current.status))}」改为「${statusLabel(nextStatus)}」。`,
        ],
      );
    }
    if (nextOwner !== undefined && nextOwner !== (current.owner_id == null ? null : asStr(current.owner_id))) {
      await query(`update leads set owner_id = $1, updated_at = now() where id = $2 and workspace_id = $3`, [
        nextOwner,
        leadId,
        actor.workspaceId,
      ]);
      const name = nextOwner
        ? asStr(
            (
              await query<Record<string, unknown>>(`select display_name from profiles where id = $1`, [nextOwner])
            )[0]?.display_name,
          )
        : "未分配";
      await query(
        `insert into activities (id, workspace_id, lead_id, actor_id, kind, summary) values ($1,$2,$3,$4,'owner',$5)`,
        [randomUUID(), actor.workspaceId, leadId, actor.id, `${actor.name} 把负责人改为 ${name || "未分配"}。`],
      );
    }
  });
  return { ok: true };
}

export async function removeLead(workspaceId: string, leadId: string): Promise<{ error: string } | { ok: true }> {
  if (!idOk(leadId)) return { error: "找不到这条线索。" };
  const rows = await sql(`delete from leads where workspace_id = $1 and id = $2 returning id`, [workspaceId, leadId]);
  if (!rows.length) return { error: "找不到这条线索。" };
  return { ok: true };
}

export async function addNote(actor: Actor, leadId: string, body: string): Promise<{ error: string } | { ok: true }> {
  const text = clampText(body, 4000);
  if (!text) return { error: "备注不能为空。" };
  if (!(await leadExists(actor.workspaceId, leadId))) return { error: "找不到这条线索。" };
  await withTransaction(async (query) => {
    await query(`insert into notes (id, workspace_id, lead_id, author_id, body) values ($1,$2,$3,$4,$5)`, [
      randomUUID(),
      actor.workspaceId,
      leadId,
      actor.id,
      text,
    ]);
    await query(`update leads set updated_at = now() where id = $1`, [leadId]);
    await query(
      `insert into activities (id, workspace_id, lead_id, actor_id, kind, summary) values ($1,$2,$3,$4,'note',$5)`,
      [randomUUID(), actor.workspaceId, leadId, actor.id, `${actor.name} 写了一条备注。`],
    );
  });
  return { ok: true };
}

export async function addTask(
  actor: Actor,
  leadId: string,
  title: string,
  dueOn: string | null,
  assigneeId: string | null,
): Promise<{ error: string } | { ok: true }> {
  const text = clampText(title, 200);
  if (!text) return { error: "请写跟进内容。" };
  if (!(await leadExists(actor.workspaceId, leadId))) return { error: "找不到这条线索。" };
  if (dueOn && !/^\d{4}-\d{2}-\d{2}$/.test(dueOn)) return { error: "到期日格式应为 YYYY-MM-DD。" };
  if (assigneeId) {
    if (!idOk(assigneeId)) return { error: "跟进人不在这个团队里。" };
    const member = await sql(`select 1 from workspace_members where workspace_id = $1 and user_id = $2`, [
      actor.workspaceId,
      assigneeId,
    ]);
    if (!member.length) return { error: "跟进人不在这个团队里。" };
  }
  await withTransaction(async (query) => {
    await query(
      `insert into tasks (id, workspace_id, lead_id, assignee_id, title, due_on, created_by) values ($1,$2,$3,$4,$5,$6::date,$7)`,
      [randomUUID(), actor.workspaceId, leadId, assigneeId, text, dueOn, actor.id],
    );
    await query(`update leads set updated_at = now() where id = $1`, [leadId]);
    await query(
      `insert into activities (id, workspace_id, lead_id, actor_id, kind, summary) values ($1,$2,$3,$4,'task',$5)`,
      [randomUUID(), actor.workspaceId, leadId, actor.id, `${actor.name} 创建跟进「${text}」。`],
    );
  });
  return { ok: true };
}

export async function setTaskStatus(actor: Actor, taskId: string, status: "open" | "done"): Promise<{ error: string } | { ok: true }> {
  if (!idOk(taskId)) return { error: "找不到这条跟进。" };
  const rows = await sql<Record<string, unknown>>(
    `select title, lead_id, status from tasks where workspace_id = $1 and id = $2`,
    [actor.workspaceId, taskId],
  );
  const task = rows[0];
  if (!task) return { error: "找不到这条跟进。" };
  if (asStr(task.status) === status) return { ok: true };
  await withTransaction(async (query) => {
    await query(
      `update tasks set status = $1, completed_at = case when $1 = 'done' then now() else null end where id = $2`,
      [status, taskId],
    );
    await query(
      `insert into activities (id, workspace_id, lead_id, actor_id, kind, summary) values ($1,$2,$3,$4,'task',$5)`,
      [
        randomUUID(),
        actor.workspaceId,
        task.lead_id == null ? null : asStr(task.lead_id),
        actor.id,
        `${actor.name} 把跟进「${asStr(task.title)}」标为${status === "done" ? "已完成" : "未完成"}。`,
      ],
    );
  });
  return { ok: true };
}

export async function rescore(actor: Actor, leadId: string) {
  const lead = await loadScoreTarget(actor.workspaceId, leadId);
  if (!lead) return { error: "找不到这条线索。" as const };
  const provider = await getProvider(actor.workspaceId);
  const scored = await provider.scoreLead({ ...lead.input, icp: actor.icp });
  await withTransaction(async (query) => {
    await query(
      `update leads set score = $1, score_explanation = $2, score_mode = $3, score_provider = $4, score_signals = $5::jsonb, updated_at = now()
       where id = $6 and workspace_id = $7`,
      [scored.score, scored.explanation, scored.mode, scored.providerLabel, JSON.stringify(scored.signals), leadId, actor.workspaceId],
    );
    await query(
      `insert into activities (id, workspace_id, lead_id, actor_id, kind, summary) values ($1,$2,$3,$4,'score',$5)`,
      [randomUUID(), actor.workspaceId, leadId, actor.id, `${actor.name} 重新评估了匹配度，得分 ${scored.score}。`],
    );
  });
  return { ok: true as const, mode: scored.mode, notice: scored.notice, score: scored.score };
}

export async function createDraft(actor: Actor, leadId: string, language: "zh" | "en", angle: string) {
  const lead = await loadScoreTarget(actor.workspaceId, leadId);
  if (!lead) return { error: "找不到这条线索。" as const };
  const provider = await getProvider(actor.workspaceId);
  const draft = await provider.draftOutreach({
    personName: lead.personName,
    title: lead.input.title,
    companyName: lead.companyName,
    brand: lead.input.brand,
    industry: lead.input.industry,
    city: lead.city,
    state: lead.input.state,
    unitCount: lead.input.unitCount,
    sample: lead.input.sample,
    offer: actor.offer,
    senderName: actor.name,
    language,
    angle: clampText(angle, 280),
  });
  await withTransaction(async (query) => {
    await query(
      `insert into drafts (id, workspace_id, lead_id, author_id, subject, body, language, mode, provider, angle)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        randomUUID(),
        actor.workspaceId,
        leadId,
        actor.id,
        draft.subject,
        draft.body,
        language,
        draft.mode,
        draft.providerLabel,
        draft.angle,
      ],
    );
    await query(`update leads set updated_at = now() where id = $1`, [leadId]);
    await query(
      `insert into activities (id, workspace_id, lead_id, actor_id, kind, summary) values ($1,$2,$3,$4,'draft',$5)`,
      [randomUUID(), actor.workspaceId, leadId, actor.id, `${actor.name} 生成了一封未发送的草稿。`],
    );
  });
  return { ok: true as const, mode: draft.mode, notice: draft.notice, subject: draft.subject };
}

export async function importCsv(actor: Actor, csv: string): Promise<{ created: number; skipped: number; errors: string[] }> {
  const table = parseCsv(csv);
  if (!table.length) return { created: 0, skipped: 0, errors: ["文件是空的。"] };
  const [header, ...body] = table;
  if (body.length > 500) return { created: 0, skipped: 0, errors: ["一次最多导入 500 行。"] };
  const columns = headerIndex(header ?? []);
  if (columns.company == null || columns.name == null) {
    return { created: 0, skipped: 0, errors: ["表头需要包含「公司」和「姓名」。"] };
  }
  const errors: string[] = [];
  let skipped = 0;
  const ready: ReadyRow[] = [];
  body.forEach((row, index) => {
    const line = index + 2;
    const company = cell(row, columns.company);
    const name = cell(row, columns.name);
    const email = cell(row, columns.email).toLowerCase();
    if (email === "sample.template@example.com" || company === "示例请删除") {
      skipped += 1;
      return;
    }
    if (!company || !name) {
      errors.push(`第 ${line} 行缺少公司或姓名。`);
      return;
    }
    if (email && (!email.includes("@") || /\s/.test(email))) {
      errors.push(`第 ${line} 行的邮箱格式不对。`);
      return;
    }
    const unitsText = cell(row, columns.units);
    let unitCount: number | null = null;
    if (unitsText) {
      const parsed = Number(unitsText);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100000) {
        errors.push(`第 ${line} 行的门店数不是有效数字。`);
        return;
      }
      unitCount = Math.trunc(parsed);
    }
    const stateRaw = cell(row, columns.state);
    const state = normalizeStateToken(stateRaw) ?? clampText(stateRaw, 40);
    ready.push({
      company: clampText(company, 120),
      name: clampText(name, 80),
      industry: clampText(cell(row, columns.industry), 40),
      city: clampText(cell(row, columns.city), 40),
      state,
      country: countryOf(cell(row, columns.country)),
      unitCount,
      brand: clampText(cell(row, columns.brand), 80),
      title: clampText(cell(row, columns.title), 80),
      email: clampText(email, 120),
      phone: clampText(cell(row, columns.phone), 40),
      keywords: clampText(cell(row, columns.keywords), 200),
    });
  });
  let created = 0;
  await withTransaction(async (query) => {
    for (const row of ready) {
      const duplicate = await query(
        `select p.id from people p join companies c on c.id = p.company_id
         where p.workspace_id = $1 and lower(c.name) = lower($2) and lower(p.name) = lower($3)`,
        [actor.workspaceId, row.company, row.name],
      );
      if (duplicate.length) {
        skipped += 1;
        continue;
      }
      const companyId = randomUUID();
      const personId = randomUUID();
      const leadId = randomUUID();
      const scored = scoreByRules({
        industry: row.industry,
        state: row.state,
        country: row.country,
        unitCount: row.unitCount,
        title: row.title,
        brand: row.brand,
        keywords: row.keywords,
        description: "",
        sample: false,
        icp: actor.icp,
      });
      await query(
        `insert into companies (id, workspace_id, name, industry, city, state, country, unit_count, brand, keywords, is_sample, source)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false,'csv')`,
        [companyId, actor.workspaceId, row.company, row.industry, row.city, row.state, row.country, row.unitCount, row.brand, row.keywords],
      );
      await query(
        `insert into people (id, workspace_id, company_id, name, title, email, phone, is_sample) values ($1,$2,$3,$4,$5,$6,$7,false)`,
        [personId, actor.workspaceId, companyId, row.name, row.title, row.email, row.phone],
      );
      await query(
        `insert into leads (id, workspace_id, person_id, company_id, status, owner_id, source, score, score_explanation, score_mode, score_signals)
         values ($1,$2,$3,$4,'new',$5,'csv',$6,$7,'fallback',$8::jsonb)`,
        [leadId, actor.workspaceId, personId, companyId, actor.id, scored.score, scored.explanation, JSON.stringify(scored.signals)],
      );
      await query(
        `insert into activities (id, workspace_id, lead_id, actor_id, kind, summary) values ($1,$2,$3,$4,'import',$5)`,
        [randomUUID(), actor.workspaceId, leadId, actor.id, `${actor.name} 从 CSV 导入了 ${row.name}。评分来自规则引擎。`],
      );
      created += 1;
    }
  });
  return { created, skipped, errors: errors.slice(0, 20) };
}

export async function exportCsv(workspaceId: string): Promise<string> {
  const rows = await sql<Record<string, unknown>>(
    `${LEAD_SELECT} where l.workspace_id = $1 order by l.updated_at desc`,
    [workspaceId],
  );
  return toCsv(
    ["数据说明", "姓名", "职位", "邮箱", "电话", "公司", "品牌", "行业", "城市", "州", "国家", "门店数", "状态", "负责人", "评分", "评分来源", "来源"],
    rows.map((row) => {
      const sample = asBool(row.person_sample) || asBool(row.company_sample);
      const mode = asStr(row.score_mode);
      return [
        sample ? "虚构示例，非真实联系人" : "团队导入或录入",
        asStr(row.person_name),
        asStr(row.title),
        asStr(row.email),
        asStr(row.phone),
        asStr(row.company_name),
        asStr(row.brand),
        asStr(row.industry),
        asStr(row.city),
        asStr(row.state),
        asStr(row.country),
        row.unit_count == null ? "" : String(row.unit_count),
        statusLabel(asStr(row.status)),
        asStr(row.owner_name),
        row.score == null ? "" : String(row.score),
        mode === "live" ? (asStr(row.score_provider) || "大模型") : mode === "fallback" ? "规则引擎" : "",
        sourceLabel(asStr(row.source)),
      ];
    }),
  );
}

export async function saveInsight(workspaceId: string, paragraphs: string[], mode: LlmMode, provider: string) {
  await sql(
    `update workspaces set insight_text = $1, insight_mode = $2, insight_provider = $3, insight_at = now() where id = $4`,
    [paragraphs.join("\n\n"), mode, provider, workspaceId],
  );
}

export async function updateWorkspace(workspaceId: string, patch: { name: string; offer: string; icp: unknown }) {
  await sql(`update workspaces set name = $1, offer = $2, icp = $3::jsonb where id = $4`, [
    patch.name,
    patch.offer,
    JSON.stringify(patch.icp),
    workspaceId,
  ]);
}

export async function changeMemberRole(actor: Actor, targetId: string, next: string) {
  if (!idOk(targetId)) return { error: "找不到这个成员。" };
  const members = await memberRows(sql, actor.workspaceId);
  const target = members.find((member) => member.id === targetId);
  if (!target) return { error: "找不到这个成员。" };
  if (next !== "admin" && next !== "member" && next !== "viewer" && next !== "owner") return { error: "未知角色。" };
  const message = roleChangeError(actor.role, target.role, next, actor.id === targetId);
  if (message) return { error: message };
  await sql(`update workspace_members set role = $1 where workspace_id = $2 and user_id = $3`, [
    next,
    actor.workspaceId,
    targetId,
  ]);
  await sql(
    `insert into activities (id, workspace_id, actor_id, kind, summary) values ($1,$2,$3,'role',$4)`,
    [randomUUID(), actor.workspaceId, actor.id, `${actor.name} 把 ${target.name} 的角色改为${next === "admin" ? "管理员" : next === "viewer" ? "查看者" : "成员"}。`],
  );
  return { ok: true as const };
}

async function leadExists(workspaceId: string, leadId: string) {
  if (!idOk(leadId)) return false;
  const rows = await sql(`select 1 from leads where workspace_id = $1 and id = $2`, [workspaceId, leadId]);
  return rows.length > 0;
}

async function loadScoreTarget(workspaceId: string, leadId: string) {
  if (!idOk(leadId)) return null;
  const rows = await sql<Record<string, unknown>>(
    `select p.name as person_name, p.title, p.is_sample as person_sample, c.name as company_name, c.industry, c.city, c.state,
            c.country, c.unit_count, c.brand, c.keywords, c.description, c.is_sample as company_sample
     from leads l join people p on p.id = l.person_id join companies c on c.id = l.company_id
     where l.workspace_id = $1 and l.id = $2`,
    [workspaceId, leadId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    personName: asStr(row.person_name),
    companyName: asStr(row.company_name),
    city: asStr(row.city),
    input: {
      industry: asStr(row.industry),
      state: asStr(row.state),
      country: asStr(row.country, "US"),
      unitCount: asInt(row.unit_count),
      title: asStr(row.title),
      brand: asStr(row.brand),
      keywords: asStr(row.keywords),
      description: asStr(row.description),
      sample: asBool(row.person_sample) || asBool(row.company_sample),
      icp: { name: "", summary: "", industries: [], states: [], titles: [], minUnits: null, keywords: [] },
    },
  };
}

function cardFrom(row: Record<string, unknown>): LeadCard {
  const status = asStr(row.status);
  const mode = asStr(row.score_mode);
  return {
    id: asStr(row.id),
    personName: asStr(row.person_name),
    title: asStr(row.title),
    companyName: asStr(row.company_name),
    industry: asStr(row.industry),
    city: asStr(row.city),
    state: asStr(row.state),
    unitCount: asInt(row.unit_count),
    brand: asStr(row.brand),
    sample: asBool(row.person_sample) || asBool(row.company_sample),
    status: isStatus(status) ? status : "new",
    ownerId: row.owner_id == null ? null : asStr(row.owner_id),
    ownerName: asStr(row.owner_name) || "未分配",
    source: asStr(row.source),
    score: asInt(row.score),
    scoreMode: mode === "live" || mode === "fallback" ? mode : null,
    scoreProvider: asStr(row.score_provider),
    updatedAt: shanghaiStamp(asStr(row.updated_at)),
  };
}

function noteFrom(row: Record<string, unknown>): NoteItem {
  return { id: asStr(row.id), body: asStr(row.body), author: asStr(row.author), when: shanghaiStamp(asStr(row.created_at)) };
}

function taskFrom(row: Record<string, unknown>, leadName: string): TaskItem {
  const dueOn = row.due_on == null ? null : asStr(row.due_on);
  const status = asStr(row.status) === "done" ? "done" : "open";
  return {
    id: asStr(row.id),
    title: asStr(row.title),
    dueOn,
    overdue: status === "open" && !!dueOn && dueOn < shanghaiToday(),
    status,
    assigneeId: row.assignee_id == null ? null : asStr(row.assignee_id),
    assigneeName: asStr(row.assignee_name),
    leadId: row.lead_id == null ? null : asStr(row.lead_id),
    leadName,
    when: shanghaiStamp(asStr(row.created_at)),
  };
}

function activityFrom(row: Record<string, unknown>): ActivityItem {
  return { id: asStr(row.id), summary: asStr(row.summary), when: shanghaiStamp(asStr(row.created_at)), kind: asStr(row.kind) };
}

function draftFrom(row: Record<string, unknown>): DraftItem {
  const mode = asStr(row.mode) === "live" ? "live" : "fallback";
  return {
    id: asStr(row.id),
    subject: asStr(row.subject),
    body: asStr(row.body),
    language: asStr(row.language),
    mode,
    provider: asStr(row.provider),
    angle: asStr(row.angle),
    author: asStr(row.author),
    when: shanghaiStamp(asStr(row.created_at)),
  };
}

function asObjectArray(value: unknown): string[] {
  const source = Array.isArray(value) ? value : typeof value === "string" ? parseMaybe(value) : [];
  return source.filter((item): item is string => typeof item === "string");
}

function parseMaybe(value: string): unknown[] {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function cell(row: string[], index: number | undefined): string {
  if (index == null) return "";
  return (row[index] ?? "").trim();
}

function countryOf(value: string): string {
  if (!value || value === "美国" || /^usa?$/i.test(value)) return "US";
  if (value === "中国" || /^cn$/i.test(value)) return "CN";
  if (/^[A-Za-z]{2}$/.test(value)) return value.toUpperCase();
  return clampText(value, 40) || "US";
}

type ReadyRow = {
  company: string;
  name: string;
  industry: string;
  city: string;
  state: string;
  country: string;
  unitCount: number | null;
  brand: string;
  title: string;
  email: string;
  phone: string;
  keywords: string;
};
