"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { roleLabel } from "@/lib/labels";
import type { MemberRecord, WorkspaceView } from "@/lib/records";
import { send } from "./client";
import { ModelConnections, type ConnectionItem } from "./ModelConnections";
import { SampleTag } from "./marks";

export function SettingsPanel({
  workspace,
  members,
  viewerId,
  canAdmin,
  connections,
  envNote,
}: {
  workspace: WorkspaceView;
  members: MemberRecord[];
  viewerId: string;
  canAdmin: boolean;
  connections: ConnectionItem[];
  envNote: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: workspace.name,
    offer: workspace.offer,
    icpName: workspace.icp.name,
    summary: workspace.icp.summary,
    industries: workspace.icp.industries.join("、"),
    states: workspace.icp.states.join("、"),
    titles: workspace.icp.titles.join("、"),
    minUnits: workspace.icp.minUnits == null ? "" : String(workspace.icp.minUnits),
    keywords: workspace.icp.keywords.join("、"),
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function save() {
    setError(null);
    try {
      await send("/api/workspace", "PATCH", form);
      setMessage("团队设置已保存。之后的评分会用新画像。");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "没有保存");
    }
  }

  async function changeRole(userId: string, role: string) {
    setError(null);
    try {
      await send("/api/members", "PATCH", { userId, role });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "没有改角色");
    }
  }

  return (
    <div className="stack">
    <div className="split">
      <section className="panel">
        <h2>工作区与画像</h2>
        <p className="small muted">默认画像是美国餐饮连锁加盟商。改成任何行业后，搜索仍可用，评分会按新画像计算。</p>
        <div className="form-grid">
          <label className="field wide">工作区名称<input value={form.name} onChange={(event) => set("name", event.target.value)} disabled={!canAdmin} /></label>
          <label className="field wide">你在帮客户做什么，会写进草稿
            <textarea value={form.offer} onChange={(event) => set("offer", event.target.value)} disabled={!canAdmin} />
          </label>
          <label className="field">画像名称<input value={form.icpName} onChange={(event) => set("icpName", event.target.value)} disabled={!canAdmin} /></label>
          <label className="field">最少门店数<input value={form.minUnits} onChange={(event) => set("minUnits", event.target.value)} disabled={!canAdmin} /></label>
          <label className="field wide">画像说明<textarea value={form.summary} onChange={(event) => set("summary", event.target.value)} disabled={!canAdmin} /></label>
          <label className="field">行业，顿号分隔<input value={form.industries} onChange={(event) => set("industries", event.target.value)} disabled={!canAdmin} /></label>
          <label className="field">州，可留空表示全美<input value={form.states} onChange={(event) => set("states", event.target.value)} disabled={!canAdmin} /></label>
          <label className="field">职位关键词<input value={form.titles} onChange={(event) => set("titles", event.target.value)} disabled={!canAdmin} /></label>
          <label className="field">关键词<input value={form.keywords} onChange={(event) => set("keywords", event.target.value)} disabled={!canAdmin} /></label>
        </div>
        {canAdmin ? <button className="btn primary" type="button" onClick={save} style={{ marginTop: 12 }}>保存</button> : <p className="small muted">只有管理员和所有者可以改画像。</p>}
        {message ? <p className="message">{message}</p> : null}
        {error ? <p className="error">{error}</p> : null}
      </section>
      <section className="panel">
        <h2>成员</h2>
        <p className="small muted">发布为团队应用时，同一 Grok Bot 团队的成员会进入这个工作区。第一位打开的人是所有者。所有者角色不能在这里转让。</p>
        {members.map((member) => (
          <div key={member.id} className="member">
            <div>
              <strong>{member.name}</strong> {member.sample ? <SampleTag /> : null}
              <div className="small muted">{member.email} · {roleLabel(member.role)}</div>
            </div>
            {canAdmin && member.role !== "owner" && member.id !== viewerId ? (
              <select value={member.role} onChange={(event) => changeRole(member.id, event.target.value)}>
                <option value="admin">管理员</option>
                <option value="member">成员</option>
                <option value="viewer">查看者</option>
              </select>
            ) : null}
          </div>
        ))}
      </section>
    </div>
    <ModelConnections connections={connections} canAdmin={canAdmin} envNote={envNote} />
    </div>
  );
}
