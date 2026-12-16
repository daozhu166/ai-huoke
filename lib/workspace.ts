import "server-only";
import { randomUUID } from "node:crypto";
import { withTransaction, type Query } from "./db";
import { asBool, asObject, asStr, displayName, shanghaiToday } from "./format";
import { DEFAULT_ICP, DEFAULT_OFFER, normalizeIcp } from "./icp";
import { isVendor } from "./llm";
import type { LlmVendor } from "./llm/types";
import { isRole, statusLabel, type LeadStatus, type Role } from "./labels";
import type { MemberRecord, WorkspaceView } from "./records";
import { scoreByRules } from "./score";
import { scopeKey, type Viewer } from "./viewer";

export const SAMPLE_MEMBER_ID = "sample:lin-ke";

const DEMO: { personId: string; status: LeadStatus; owner: "self" | "sample"; daysAgo: number }[] = [
  { personId: "pe-jordan-hale", status: "contacted", owner: "self", daysAgo: 12 },
  { personId: "pe-elena-vasquez", status: "meeting", owner: "self", daysAgo: 9 },
  { personId: "pe-andre-williams", status: "replied", owner: "sample", daysAgo: 8 },
  { personId: "pe-megan-cho", status: "new", owner: "self", daysAgo: 2 },
  { personId: "pe-marcus-ellison", status: "won", owner: "self", daysAgo: 13 },
  { personId: "pe-hannah-brooks", status: "lost", owner: "sample", daysAgo: 11 },
  { personId: "pe-owen-briggs", status: "new", owner: "self", daysAgo: 1 },
  { personId: "pe-natalie-okonkwo", status: "contacted", owner: "sample", daysAgo: 6 },
  { personId: "pe-diego-morales", status: "meeting", owner: "self", daysAgo: 5 },
  { personId: "pe-claire-nguyen", status: "new", owner: "self", daysAgo: 0 },
  { personId: "pe-patrice-holm", status: "lost", owner: "self", daysAgo: 10 },
  { personId: "pe-eli-fraser", status: "new", owner: "sample", daysAgo: 3 },
  { personId: "pe-gavin-holt", status: "lost", owner: "self", daysAgo: 7 },
  { personId: "pe-peter-lang", status: "replied", owner: "self", daysAgo: 4 },
];

export async function ensureWorkspace(viewer: Viewer): Promise<{ workspace: WorkspaceView; members: MemberRecord[] }> {
  return withTransaction(async (query) => {
    await query(
      `insert into profiles (id, display_name, email, is_sample)
       values ($1, $2, $3, false)
       on conflict (id) do update set display_name = excluded.display_name, email = excluded.email, updated_at = now()`,
      [viewer.sub, displayName(viewer.name, viewer.email), viewer.email],
    );
    const key = scopeKey(viewer);
    await query(
      `insert into workspaces (id, name, cursor_team_key, offer, icp, llm_vendor)
       values ($1, $2, $3, $4, $5::jsonb, 'xai')
       on conflict (cursor_team_key) do nothing`,
      [randomUUID(), "AI获客 · 默认空间", key, DEFAULT_OFFER, JSON.stringify(DEFAULT_ICP)],
    );
    const locked = await query<Record<string, unknown>>(
      `select * from workspaces where cursor_team_key = $1 for update`,
      [key],
    );
    const row = locked[0];
    if (!row) throw new Error("workspace missing");
    const workspaceId = asStr(row.id);
    const existing = await query<{ user_id: string }>(
      `select user_id from workspace_members where workspace_id = $1`,
      [workspaceId],
    );
    if (!existing.some((member) => member.user_id === viewer.sub)) {
      await query(
        `insert into workspace_members (workspace_id, user_id, role) values ($1, $2, $3)`,
        [workspaceId, viewer.sub, existing.length === 0 ? "owner" : "member"],
      );
    }
    await query(
      `insert into profiles (id, display_name, email, is_sample)
       values ($1, '林可（示例同事）', 'sample.lin.ke@example.com', true)
       on conflict (id) do nothing`,
      [SAMPLE_MEMBER_ID],
    );
    await query(
      `insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'member')
       on conflict do nothing`,
      [workspaceId, SAMPLE_MEMBER_ID],
    );
    if (row.seeded_at == null) {
      const marked = await query<{ id: string }>(
        `update workspaces set seeded_at = now() where id = $1 and seeded_at is null returning id`,
        [workspaceId],
      );
      if (marked.length) await seedDemo(query, workspaceId, viewer.sub);
    }
    const members = await memberRows(query, workspaceId);
    const fresh = await query<Record<string, unknown>>(`select * from workspaces where id = $1`, [workspaceId]);
    const mine = members.find((member) => member.id === viewer.sub);
    return { workspace: mapWorkspace(fresh[0] ?? row, mine?.role ?? "member"), members };
  });
}

async function seedDemo(query: Query, workspaceId: string, userId: string) {
  const icp = normalizeIcp(DEFAULT_ICP);
  const leadByPerson = new Map<string, string>();
  for (const item of DEMO) {
    const found = await query<Record<string, unknown>>(
      `select p.name, p.title, p.is_sample as person_sample, c.id as company_id, c.industry, c.state, c.country,
              c.unit_count, c.brand, c.keywords, c.description, c.is_sample as company_sample
       from people p join companies c on c.id = p.company_id where p.id = $1`,
      [item.personId],
    );
    const person = found[0];
    if (!person) throw new Error(`missing sample person ${item.personId}`);
    const scored = scoreByRules({
      industry: asStr(person.industry),
      state: asStr(person.state),
      country: asStr(person.country, "US"),
      unitCount: person.unit_count == null ? null : Number(person.unit_count),
      title: asStr(person.title),
      brand: asStr(person.brand),
      keywords: asStr(person.keywords),
      description: asStr(person.description),
      sample: asBool(person.person_sample) || asBool(person.company_sample),
      icp,
    });
    const leadId = randomUUID();
    const when = ago(item.daysAgo, 9 + (item.daysAgo % 6));
    const ownerId = item.owner === "self" ? userId : SAMPLE_MEMBER_ID;
    await query(
      `insert into leads (id, workspace_id, person_id, company_id, status, owner_id, source, score, score_explanation, score_mode, score_signals, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,'catalog',$7,$8,'fallback',$9::jsonb,$10::timestamptz,$10::timestamptz)`,
      [
        leadId,
        workspaceId,
        item.personId,
        asStr(person.company_id),
        item.status,
        ownerId,
        scored.score,
        scored.explanation,
        JSON.stringify(scored.signals),
        when,
      ],
    );
    await query(
      `insert into activities (id, workspace_id, lead_id, actor_id, kind, summary, created_at)
       values ($1,$2,$3,$4,'seed',$5,$6::timestamptz)`,
      [
        randomUUID(),
        workspaceId,
        leadId,
        SAMPLE_MEMBER_ID,
        `示例记录：把 ${asStr(person.name)} 放入「${statusLabel(item.status)}」，用来演示漏斗。`,
        when,
      ],
    );
    leadByPerson.set(item.personId, leadId);
  }

  const notes = [
    ["pe-elena-vasquez", "示例备注：约见前先确认对方是否在看厨房设备。不要把示例电话当成真实号码。"],
    ["pe-marcus-ellison", "示例备注：这条赢单只为演示漏斗，不是真实成交。"],
    ["pe-hannah-brooks", "示例备注：演示丢单。剧情是对方今年没有新开门店计划。"],
  ] as const;
  for (const [personId, body] of notes) {
    const leadId = leadByPerson.get(personId);
    if (!leadId) continue;
    const when = ago(2, 15);
    await query(
      `insert into notes (id, workspace_id, lead_id, author_id, body, created_at) values ($1,$2,$3,$4,$5,$6::timestamptz)`,
      [randomUUID(), workspaceId, leadId, SAMPLE_MEMBER_ID, body, when],
    );
    await query(
      `insert into activities (id, workspace_id, lead_id, actor_id, kind, summary, created_at) values ($1,$2,$3,$4,'note',$5,$6::timestamptz)`,
      [randomUUID(), workspaceId, leadId, SAMPLE_MEMBER_ID, "示例记录：写了一条备注。", when],
    );
  }

  const tasks = [
    ["pe-jordan-hale", "self", 1, "open", "示例：看一遍给 Jordan Hale 的跟进草稿（应用不会发信）"],
    ["pe-elena-vasquez", "self", 2, "open", "示例：整理 Elena Vasquez 的约见提纲"],
    ["pe-andre-williams", "sample", -1, "open", "示例：查看 Andre Williams 的回复要点"],
    ["pe-marcus-ellison", "self", -3, "done", "示例：写下 Marcus Ellison 的赢单原因"],
  ] as const;
  for (const [personId, who, due, status, title] of tasks) {
    const leadId = leadByPerson.get(personId);
    if (!leadId) continue;
    const when = ago(Math.max(due, 0) === 0 ? 1 : 1, 11);
    const assignee = who === "self" ? userId : SAMPLE_MEMBER_ID;
    await query(
      `insert into tasks (id, workspace_id, lead_id, assignee_id, title, due_on, status, created_by, created_at, completed_at)
       values ($1,$2,$3,$4,$5,$6::date,$7,$8,$9::timestamptz,$10::timestamptz)`,
      [
        randomUUID(),
        workspaceId,
        leadId,
        assignee,
        title,
        shanghaiToday(due),
        status,
        SAMPLE_MEMBER_ID,
        when,
        status === "done" ? when : null,
      ],
    );
    await query(
      `insert into activities (id, workspace_id, lead_id, actor_id, kind, summary, created_at) values ($1,$2,$3,$4,'task',$5,$6::timestamptz)`,
      [randomUUID(), workspaceId, leadId, SAMPLE_MEMBER_ID, `示例记录：创建跟进「${title}」。`, when],
    );
  }

  await query(
    `insert into saved_searches (id, workspace_id, name, criteria_text, filters, created_by, created_at)
     values ($1,$2,$3,$4,$5::jsonb,$6,$7::timestamptz)`,
    [
      randomUUID(),
      workspaceId,
      "加州快餐，20 家以上",
      "加州拥有 20 家以上门店的快餐加盟商老板",
      JSON.stringify({
        industries: ["快餐"],
        states: ["CA"],
        cities: [],
        minUnits: 20,
        maxUnits: null,
        titles: ["Owner", "Franchisee", "老板", "加盟商"],
        keywords: [],
      }),
      userId,
      ago(1, 16),
    ],
  );
}

function ago(days: number, hour: number): string {
  const date = new Date(Date.now() - days * 86400000);
  date.setUTCHours(hour, 20, 0, 0);
  return date.toISOString();
}

export async function memberRows(query: Query, workspaceId: string): Promise<MemberRecord[]> {
  const rows = await query<Record<string, unknown>>(
    `select p.id, p.display_name, p.email, p.is_sample, m.role
     from workspace_members m join profiles p on p.id = m.user_id
     where m.workspace_id = $1
     order by case m.role when 'owner' then 0 when 'admin' then 1 when 'member' then 2 else 3 end, p.display_name`,
    [workspaceId],
  );
  return rows.map((row) => ({
    id: asStr(row.id),
    name: displayName(asStr(row.display_name), asStr(row.email)),
    email: asStr(row.email),
    role: (isRole(asStr(row.role)) ? asStr(row.role) : "member") as Role,
    sample: asBool(row.is_sample),
  }));
}

function mapWorkspace(row: Record<string, unknown>, role: Role): WorkspaceView {
  const vendor = asStr(row.llm_vendor);
  const mode = asStr(row.insight_mode);
  return {
    id: asStr(row.id),
    name: asStr(row.name),
    offer: asStr(row.offer),
    icp: normalizeIcp(asObject(row.icp)),
    llmVendor: (isVendor(vendor) ? vendor : "xai") as LlmVendor,
    llmBaseUrl: asStr(row.llm_base_url),
    llmModel: asStr(row.llm_model),
    llmKeySaved: asStr(row.llm_key_ciphertext) !== "",
    llmKeyHint: asStr(row.llm_key_hint),
    role,
    insightText: row.insight_text == null ? null : asStr(row.insight_text),
    insightMode: mode === "live" || mode === "fallback" ? mode : null,
    insightAt: row.insight_at == null ? null : new Date(asStr(row.insight_at)).toISOString(),
  };
}
