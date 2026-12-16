"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STATUSES, statusLabel } from "@/lib/labels";
import type { LeadCard, MemberRecord } from "@/lib/records";
import { send } from "./client";
import { SampleTag, ScorePill, SourceBadge, StatusBadge } from "./marks";

export function LeadBoard({
  leads,
  members,
  canWrite,
}: {
  leads: LeadCard[];
  members: MemberRecord[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState<"board" | "table">("board");
  const [query, setQuery] = useState("");
  const [owner, setOwner] = useState("all");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return leads.filter((lead) => {
      if (owner !== "all" && lead.ownerId !== owner) return false;
      if (!needle) return true;
      return `${lead.personName} ${lead.companyName} ${lead.brand} ${lead.industry}`.toLowerCase().includes(needle);
    });
  }, [leads, owner, query]);

  async function move(id: string, status: string) {
    setError(null);
    try {
      await send(`/api/leads/${id}`, "PATCH", { status });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "没有改成");
    }
  }

  async function onFile(file: File) {
    setError(null);
    const csv = await file.text();
    try {
      const result = await send<{ created: number; skipped: number; errors: string[] }>("/api/import", "POST", { csv });
      const extra = result.errors.length ? ` ${result.errors.join(" ")}` : "";
      setMessage(`新增 ${result.created} 条，跳过 ${result.skipped} 条。导入评分来自规则引擎。${extra}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "导入没有完成");
    }
  }

  return (
    <div className="stack">
      <div className="panel">
        <div className="actions">
          <button className={view === "board" ? "btn primary" : "btn"} type="button" onClick={() => setView("board")}>看板</button>
          <button className={view === "table" ? "btn primary" : "btn"} type="button" onClick={() => setView("table")}>列表</button>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜姓名、公司、品牌" style={{ maxWidth: 240 }} />
          <select value={owner} onChange={(event) => setOwner(event.target.value)} style={{ maxWidth: 180 }}>
            <option value="all">全部负责人</option>
            {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select>
          <a className="btn" href="/api/export">导出 CSV</a>
          <a className="btn" href="/api/template">下载模板</a>
          {canWrite ? (
            <label className="btn">
              导入 CSV
              <input type="file" accept=".csv,text/csv" hidden onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void onFile(file);
                event.target.value = "";
              }} />
            </label>
          ) : null}
        </div>
        <p className="small muted">导入的邮箱和电话按文件原样保存，应用不核验是否真实，也不会发信。模板里的示例行会被跳过。</p>
        {message ? <p className="message">{message}</p> : null}
        {error ? <p className="error">{error}</p> : null}
      </div>

      {view === "board" ? (
        <div className="board">
          {STATUSES.map((status) => {
            const items = visible.filter((lead) => lead.status === status);
            return (
              <section key={status} className="column">
                <h2>{statusLabel(status)} <span className="muted">{items.length}</span></h2>
                {items.map((lead) => (
                  <article key={lead.id} className="card">
                    <div className="card-top">
                      <Link href={`/leads/${lead.id}`}><strong>{lead.personName}</strong></Link>
                      <ScorePill score={lead.score} />
                    </div>
                    <p>{lead.companyName}</p>
                    <p>{lead.city} {lead.state} · {lead.unitCount ?? "—"} 家</p>
                    <p>{lead.ownerName} {lead.sample ? <SampleTag /> : null}</p>
                    {canWrite ? (
                      <select value={lead.status} onChange={(event) => move(lead.id, event.target.value)}>
                        {STATUSES.map((item) => <option key={item} value={item}>{statusLabel(item)}</option>)}
                      </select>
                    ) : <StatusBadge status={lead.status} />}
                  </article>
                ))}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr><th>联系人</th><th>公司</th><th>状态</th><th>负责人</th><th>评分</th><th>来源</th><th>更新</th></tr>
            </thead>
            <tbody>
              {visible.map((lead) => (
                <tr key={lead.id}>
                  <td><Link href={`/leads/${lead.id}`}>{lead.personName}</Link><div className="small muted">{lead.title}</div>{lead.sample ? <SampleTag /> : null}</td>
                  <td>{lead.companyName}<div className="small muted">{lead.brand}</div></td>
                  <td>{canWrite ? (
                    <select value={lead.status} onChange={(event) => move(lead.id, event.target.value)}>
                      {STATUSES.map((item) => <option key={item} value={item}>{statusLabel(item)}</option>)}
                    </select>
                  ) : <StatusBadge status={lead.status} />}</td>
                  <td>{lead.ownerName}</td>
                  <td><ScorePill score={lead.score} /></td>
                  <td><SourceBadge source={lead.source} /></td>
                  <td className="small">{lead.updatedAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length === 0 ? <p className="empty">没有符合筛选的线索。</p> : null}
        </div>
      )}
    </div>
  );
}
