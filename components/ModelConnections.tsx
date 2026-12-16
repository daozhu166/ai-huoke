"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LLM_PROVIDERS, providerOf, type LlmProviderId } from "@/lib/llm/catalog";
import { send } from "./client";

export type ConnectionItem = {
  id: string;
  provider: LlmProviderId;
  model: string;
  baseUrl: string;
  hint: string;
  active: boolean;
};

type Draft = {
  provider: LlmProviderId;
  model: string;
  baseUrl: string;
  apiKey: string;
  makeActive: boolean;
};

const EMPTY: Draft = { provider: "xai", model: "", baseUrl: "", apiKey: "", makeActive: true };

export function ModelConnections({
  connections,
  canAdmin,
  envNote,
}: {
  connections: ConnectionItem[];
  canAdmin: boolean;
  envNote: string | null;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const spec = providerOf(draft.provider);
  const active = connections.find((item) => item.active) ?? null;

  function reset() {
    setDraft(EMPTY);
    setEditing(null);
  }

  async function run(task: () => Promise<void>) {
    setError(null);
    setMessage(null);
    setPending(true);
    try {
      await task();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "没有完成");
    } finally {
      setPending(false);
    }
  }

  async function save() {
    await run(async () => {
      if (editing) {
        await send("/api/llm", "PATCH", { id: editing, ...draft });
        setMessage("已更新这个连接。页面只保留密钥末四位。");
      } else {
        await send("/api/llm", "POST", draft);
        setMessage("已添加模型连接。页面只保留密钥末四位。");
      }
      reset();
    });
  }

  async function test(item?: ConnectionItem) {
    await run(async () => {
      const body = item
        ? { id: item.id, provider: item.provider, model: item.model, baseUrl: item.baseUrl, apiKey: "" }
        : { id: editing ?? "", ...draft };
      const result = await send<{ ok: boolean; message: string }>("/api/llm/test", "POST", body);
      if (result.ok) setMessage(result.message);
      else setError(result.message);
    });
  }

  return (
    <section className="panel">
      <h2>模型连接</h2>
      <p>
        {active
          ? `当前使用 ${providerOf(active.provider).label} · ${active.model}。解析、评分、草稿和分析走这个模型，失败时改用规则引擎，并标明是哪一个生成的。`
          : "还没有设为当前的模型。解析、评分、草稿和分析由规则引擎完成，页面会标明不是大模型。"}
      </p>
      <p className="small muted">可以保存多个服务商。同一时间只有一个是当前模型。密钥加密后只存在服务器上，页面只显示末四位。</p>
      {envNote ? <p className="small muted">{envNote}</p> : null}
      {connections.length === 0 ? <p className="empty">还没有模型连接。</p> : connections.map((item) => (
        <div className="connection" key={item.id}>
          <div>
            <strong>{providerOf(item.provider).label}</strong> · {item.model} {item.active ? <span className="badge status-won">当前</span> : null}
            <div className="small muted">
              {item.baseUrl ? item.baseUrl : `默认地址 ${providerOf(item.provider).defaultBase || "未设置"}`}
              {canAdmin && item.hint ? ` · 密钥 ••••${item.hint}` : ""}
            </div>
          </div>
          {canAdmin ? (
            <div className="actions">
              {item.active ? null : <button className="btn tiny" type="button" disabled={pending} onClick={() => run(async () => { await send("/api/llm/activate", "POST", { id: item.id }); setMessage("已切换当前模型。"); })}>设为当前</button>}
              <button className="btn tiny" type="button" disabled={pending} onClick={() => test(item)}>测试</button>
              <button className="btn tiny" type="button" disabled={pending} onClick={() => { setEditing(item.id); setDraft({ provider: item.provider, model: item.model, baseUrl: item.baseUrl, apiKey: "", makeActive: item.active }); setError(null); setMessage(null); }}>编辑</button>
              <button className="btn tiny danger" type="button" disabled={pending} onClick={() => run(async () => { await send("/api/llm", "DELETE", { id: item.id }); if (editing === item.id) reset(); setMessage("已删除这个连接。"); })}>删除</button>
            </div>
          ) : null}
        </div>
      ))}
      {canAdmin ? (
        <>
          <h2 className="section-gap">{editing ? "编辑连接" : "添加连接"}</h2>
          <div className="form-grid">
            <label className="field">服务商
              <select value={draft.provider} disabled={pending} onChange={(event) => setDraft({ ...draft, provider: event.target.value as LlmProviderId, model: "", baseUrl: "" })}>
                {LLM_PROVIDERS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <label className="field">模型名称
              <input value={draft.model} disabled={pending} placeholder={spec.defaultModel || "必填"} autoComplete="off" onChange={(event) => setDraft({ ...draft, model: event.target.value })} />
            </label>
            <label className="field wide">接口地址{draft.provider === "custom" ? "，必填" : "，留空则用默认地址"}
              <input value={draft.baseUrl} disabled={pending} placeholder={spec.defaultBase || "https://example.com/v1"} autoComplete="off" onChange={(event) => setDraft({ ...draft, baseUrl: event.target.value })} />
            </label>
            <label className="field wide">API 密钥
              <input type="password" value={draft.apiKey} disabled={pending} autoComplete="new-password" spellCheck={false} placeholder={editing ? "已保存。留空则不更换密钥" : "只这一次发给服务器"} onChange={(event) => setDraft({ ...draft, apiKey: event.target.value })} />
            </label>
          </div>
          {editing ? null : (
            <label className="check">
              <input type="checkbox" checked={draft.makeActive} disabled={pending} onChange={(event) => setDraft({ ...draft, makeActive: event.target.checked })} />
              保存后设为当前模型
            </label>
          )}
          <div className="actions" style={{ marginTop: 12 }}>
            <button className="btn primary" type="button" disabled={pending} onClick={save}>{editing ? "保存修改" : "添加连接"}</button>
            <button className="btn" type="button" disabled={pending} onClick={() => test()}>测试连接</button>
            {editing ? <button className="btn" type="button" disabled={pending} onClick={reset}>取消编辑</button> : null}
          </div>
        </>
      ) : <p className="small muted">只有管理员和所有者可以添加、切换、测试或删除模型连接。</p>}
      {message ? <p className="message">{message}</p> : null}
      {error ? <p className="error">{error}</p> : null}
    </section>
  );
}
