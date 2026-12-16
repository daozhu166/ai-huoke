"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STATUSES, statusLabel } from "@/lib/labels";
import type { LeadDetail as LeadRecord, MemberRecord } from "@/lib/records";
import { send } from "./client";
import { OutputMark, SampleTag, ScorePill, SourceBadge } from "./marks";

export function LeadDetailView({
  lead,
  members,
  canWrite,
  canAdmin,
}: {
  lead: LeadRecord;
  members: MemberRecord[];
  canWrite: boolean;
  canAdmin: boolean;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [task, setTask] = useState("");
  const [due, setDue] = useState("");
  const [assignee, setAssignee] = useState(members[0]?.id ?? "");
  const [language, setLanguage] = useState<"en" | "zh">(lead.drafts[0]?.language === "zh" ? "zh" : "en");
  const [angle, setAngle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function run(action: () => Promise<void>) {
    setPending(true);
    setError(null);
    try {
      await action();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "操作没有完成");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="stack">
      <p><Link href="/leads">返回线索</Link></p>
      <header className="page-head">
        <div>
          <p className="kicker">{lead.companyName}</p>
          <h1>{lead.personName}</h1>
          <p className="lede">{lead.title} · {lead.brand || lead.industry} · {lead.city} {lead.state} · {lead.unitCount ?? "—"} 家门店</p>
          <p>{lead.sample ? <SampleTag /> : null} <SourceBadge source={lead.source} /></p>
        </div>
        <div className="actions">
          <span className="score-block">
            <ScorePill score={lead.score} />
            {lead.scoreMode === "live" ? <span className="small muted">{lead.scoreProvider || "大模型"}</span> : lead.scoreMode === "fallback" ? <span className="small muted">规则引擎</span> : null}
          </span>
          {canWrite ? (
            <>
              <select value={lead.status} onChange={(event) => run(() => send(`/api/leads/${lead.id}`, "PATCH", { status: event.target.value }))}>
                {STATUSES.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}
              </select>
              <select value={lead.ownerId ?? ""} onChange={(event) => run(() => send(`/api/leads/${lead.id}`, "PATCH", { ownerId: event.target.value }))}>
                <option value="">未分配</option>
                {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
              </select>
            </>
          ) : null}
        </div>
      </header>
      {lead.sample ? <p className="warn">这是虚构示例。下面的姓名、邮箱、电话和公司都不是真人，不能当作可联系的客户。</p> : null}
      {error ? <p className="error">{error}</p> : null}

      <div className="detail">
        <div className="stack">
          <section className="panel">
            <h2>联系字段</h2>
            <p>邮箱 {lead.email || "未提供"}</p>
            <p>电话 {lead.phone || "未提供"}</p>
            <p className="small muted">{lead.description}</p>
          </section>
          <section className="panel">
            <div className="actions">
              <h2>匹配说明</h2>
              {canWrite ? <button className="btn tiny" disabled={pending} type="button" onClick={() => run(() => send(`/api/leads/${lead.id}/score`, "POST"))}>重新评估</button> : null}
            </div>
            <OutputMark mode={lead.scoreMode} label={lead.scoreProvider} />
            <pre className="draft">{lead.scoreExplanation || "还没有评估。"}</pre>
          </section>
          <section className="panel">
            <h2>开发信草稿</h2>
            <p className="small muted">草稿只保存在工作区里。应用没有发信功能，也不会打开邮箱。</p>
            {canWrite ? (
              <div className="form-grid">
                <label className="field">语言
                  <select value={language} onChange={(event) => setLanguage(event.target.value === "zh" ? "zh" : "en")}>
                    <option value="en">英文，给美国运营商</option>
                    <option value="zh">中文</option>
                  </select>
                </label>
                <label className="field wide">希望提到的一点，可选
                  <input value={angle} onChange={(event) => setAngle(event.target.value)} placeholder="例如：厨房自动化是否在今年的开店计划里" />
                </label>
                <button className="btn primary" disabled={pending} type="button" onClick={() => run(async () => { await send(`/api/leads/${lead.id}/drafts`, "POST", { language, angle }); setAngle(""); })}>生成草稿</button>
              </div>
            ) : null}
            {lead.drafts.length === 0 ? <p className="empty">还没有草稿。</p> : lead.drafts.map((draft) => (
              <article key={draft.id}>
                <OutputMark mode={draft.mode} label={draft.provider} />
                <p><strong>{draft.subject}</strong> · {draft.language === "zh" ? "中文" : "英文"} · {draft.when}</p>
                <p className="small muted">{draft.angle}</p>
                <pre className="draft">{draft.body}</pre>
                <button className="btn tiny" type="button" onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${draft.body}`);
                  } catch {
                    setError("浏览器没有允许复制，请直接选中草稿。");
                  }
                }}>复制草稿</button>
              </article>
            ))}
          </section>
        </div>
        <div className="stack">
          <section className="panel">
            <h2>备注</h2>
            {canWrite ? (
              <div className="stack">
                <textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="只写团队内部能核对的信息" />
                <button className="btn" disabled={pending} type="button" onClick={() => run(async () => { await send(`/api/leads/${lead.id}/notes`, "POST", { body: note }); setNote(""); })}>写备注</button>
              </div>
            ) : null}
            {lead.notes.map((item) => (
              <article key={item.id} className="note">
                <strong>{item.author}</strong> <span className="small muted">{item.when}</span>
                <p>{item.body}</p>
              </article>
            ))}
          </section>
          <section className="panel">
            <h2>跟进</h2>
            {canWrite ? (
              <div className="stack">
                <input value={task} onChange={(event) => setTask(event.target.value)} placeholder="下一步做什么" />
                <input type="date" value={due} onChange={(event) => setDue(event.target.value)} />
                <select value={assignee} onChange={(event) => setAssignee(event.target.value)}>
                  {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                </select>
                <button className="btn" disabled={pending} type="button" onClick={() => run(async () => { await send(`/api/leads/${lead.id}/tasks`, "POST", { title: task, dueOn: due, assigneeId: assignee }); setTask(""); })}>添加跟进</button>
              </div>
            ) : null}
            {lead.tasks.map((item) => (
              <article key={item.id} className={item.status === "done" ? "task done" : item.overdue ? "task overdue" : "task"}>
                <strong>{item.title}</strong>
                <p className="small due">{item.assigneeName} · {item.dueOn || "无到期日"} {item.overdue ? "· 已逾期" : ""}</p>
                {canWrite ? <button className="btn tiny" type="button" onClick={() => run(() => send(`/api/tasks/${item.id}`, "PATCH", { status: item.status === "done" ? "open" : "done" }))}>{item.status === "done" ? "标为未完成" : "完成"}</button> : null}
              </article>
            ))}
          </section>
          <section className="panel">
            <h2>动态</h2>
            <ul className="timeline">
              {lead.activities.map((item) => <li key={item.id}><span className="small muted">{item.when}</span><div>{item.summary}</div></li>)}
            </ul>
          </section>
          {canAdmin ? (
            <section className="panel">
              {confirmDelete ? (
                <button className="btn danger" type="button" disabled={pending} onClick={async () => {
                  setPending(true);
                  setError(null);
                  try {
                    await send(`/api/leads/${lead.id}`, "DELETE");
                    router.push("/leads");
                  } catch (caught) {
                    setError(caught instanceof Error ? caught.message : "没有移出");
                    setPending(false);
                  }
                }}>确认移出线索库</button>
              ) : (
                <button className="btn danger" type="button" onClick={() => setConfirmDelete(true)}>移出线索库</button>
              )}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
