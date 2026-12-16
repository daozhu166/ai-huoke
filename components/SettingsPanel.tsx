"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { roleLabel } from "@/lib/labels";
import type { LlmVendor } from "@/lib/llm/types";
import type { MemberRecord, WorkspaceView } from "@/lib/records";
import { send } from "./client";
import { SampleTag } from "./marks";

type Connection = {
  source: "workspace" | "environment" | "none";
  hint: string;
  ready: boolean;
};

export function SettingsPanel({
  workspace,
  members,
  viewerId,
  canAdmin,
  connection,
}: {
  workspace: WorkspaceView;
  members: MemberRecord[];
  viewerId: string;
  canAdmin: boolean;
  connection: Connection;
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
  const [llm, setLlm] = useState({
    vendor: workspace.llmVendor,
    baseUrl: workspace.llmBaseUrl,
    model: workspace.llmModel,
    apiKey: "",
  });
  const [llmMessage, setLlmMessage] = useState<string | null>(null);
  const [llmError, setLlmError] = useState<string | null>(null);
  const [llmPending, setLlmPending] = useState(false);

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

  async function saveLlm() {
    setLlmError(null);
    setLlmMessage(null);
    setLlmPending(true);
    try {
      await send("/api/llm", "POST", llm);
      setLlm((current) => ({ ...current, apiKey: "" }));
      setLlmMessage("模型连接已保存。页面只保留密钥末四位。");
      router.refresh();
    } catch (caught) {
      setLlmError(caught instanceof Error ? caught.message : "没有保存");
    } finally {
      setLlmPending(false);
    }
  }

  async function testLlm() {
    setLlmError(null);
    setLlmMessage(null);
    setLlmPending(true);
    try {
      const result = await send<{ ok: boolean; message: string }>("/api/llm/test", "POST", llm);
      if (result.ok) setLlmMessage(result.message);
      else setLlmError(result.message);
    } catch (caught) {
      setLlmError(caught instanceof Error ? caught.message : "没有连上");
    } finally {
      setLlmPending(false);
    }
  }

  async function clearLlmKey() {
    setLlmError(null);
    setLlmMessage(null);
    setLlmPending(true);
    try {
      await send("/api/llm", "DELETE");
      setLlm((current) => ({ ...current, apiKey: "" }));
      setLlmMessage("已清除页面上保存的密钥。没有环境变量时，会改用规则引擎。");
      router.refresh();
    } catch (caught) {
      setLlmError(caught instanceof Error ? caught.message : "没有清除");
    } finally {
      setLlmPending(false);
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

  const vendorDefault = llm.vendor === "openai" ? "https://api.openai.com/v1" : "https://api.x.ai/v1";
  const modelDefault = llm.vendor === "openai" ? "gpt-4o-mini" : "grok-3";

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
    <section className="panel">
      <h2>模型连接</h2>
      <p>{connectionText(connection)}</p>
      {canAdmin ? (
        <>
          <p className="small muted">密钥在服务器上加密保存。保存之后，页面只显示末四位，不会再把完整密钥发回浏览器。</p>
          <div className="form-grid">
            <label className="field">服务商
              <select value={llm.vendor} onChange={(event) => setLlm({ ...llm, vendor: event.target.value as LlmVendor })} disabled={llmPending}>
                <option value="xai">xAI</option>
                <option value="openai">OpenAI</option>
              </select>
            </label>
            <label className="field">模型名称
              <input value={llm.model} onChange={(event) => setLlm({ ...llm, model: event.target.value })} placeholder={modelDefault} disabled={llmPending} autoComplete="off" />
            </label>
            <label className="field wide">接口地址，留空则用服务商默认地址
              <input value={llm.baseUrl} onChange={(event) => setLlm({ ...llm, baseUrl: event.target.value })} placeholder={vendorDefault} disabled={llmPending} autoComplete="off" />
            </label>
            <label className="field wide">API 密钥
              <input
                type="password"
                value={llm.apiKey}
                onChange={(event) => setLlm({ ...llm, apiKey: event.target.value })}
                placeholder={connection.source === "workspace" ? "已保存。留空则不更换密钥" : "粘贴密钥，只这一次发给服务器"}
                disabled={llmPending}
                autoComplete="new-password"
                spellCheck={false}
              />
            </label>
          </div>
          <div className="actions" style={{ marginTop: 12 }}>
            <button className="btn primary" type="button" onClick={saveLlm} disabled={llmPending}>保存密钥</button>
            <button className="btn" type="button" onClick={testLlm} disabled={llmPending}>测试连接</button>
            {connection.source === "workspace" ? <button className="btn danger" type="button" onClick={clearLlmKey} disabled={llmPending}>清除密钥</button> : null}
          </div>
          {llmMessage ? <p className="message">{llmMessage}</p> : null}
          {llmError ? <p className="error">{llmError}</p> : null}
        </>
      ) : <p className="small muted">只有管理员和所有者可以填写、测试或清除密钥。</p>}
    </section>
    </div>
  );
}

function connectionText(connection: Connection): string {
  if (connection.source === "workspace") {
    return connection.hint
      ? `当前使用本页保存的密钥，••••${connection.hint}。解析、评分、草稿和分析会先调用模型，失败时改用规则引擎并标明。`
      : "当前使用本页保存的密钥。解析、评分、草稿和分析会先调用模型，失败时改用规则引擎并标明。";
  }
  if (connection.source === "environment") {
    return connection.hint
      ? `本页还没有密钥。进程环境里的 LLM_API_KEY 会先被使用，末四位 ${connection.hint}。在这里保存后，以页面上的密钥为准。`
      : "本页还没有密钥。进程环境里的 LLM_API_KEY 会先被使用。在这里保存后，以页面上的密钥为准。";
  }
  return "还没有模型密钥。解析、评分、草稿和分析由规则引擎完成，页面会标明不是大模型。";
}
