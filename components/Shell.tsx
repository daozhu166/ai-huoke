import type { ReactNode } from "react";
import { roleLabel } from "@/lib/labels";
import type { Session } from "@/lib/session";
import { Nav } from "./Nav";

export function Shell({ session, children }: { session: Extract<Session, { kind: "ready" }>; children: ReactNode }) {
  const { viewer, workspace } = session;
  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <span className="brand-mark">获</span>
          <span className="brand-text">
            <strong>AI获客</strong>
            <em>客户开发工作台</em>
          </span>
        </div>
        <Nav />
        <div className="side-foot">
          <strong>{workspace.name}</strong>
          <span>{viewer.name || "未命名成员"}</span>
          <span>{roleLabel(workspace.role)} · {session.llmReady ? `模型 ${session.llmVendorLabel}` : "规则引擎"}</span>
        </div>
      </aside>
      <div className="main">
        {viewer.simulated ? (
          <p className="banner">本地预览使用模拟身份（{viewer.name || "Dev Viewer"}，{viewer.email || "未提供邮箱"}），并非真实登录。</p>
        ) : null}
        {viewer.stage === "preview" ? <p className="banner">这是预览环境，写入的数据与正式环境分开。</p> : null}
        <p className="disclaimer">示例联系人的姓名、邮箱、电话和公司都是虚构的，只用于演示产品。本应用不会发送邮件。</p>
        {children}
      </div>
    </div>
  );
}

export function Gate({ session }: { session: Exclude<Session, { kind: "ready" }> }) {
  const title = session.kind === "key" ? "请使用成员账号" : session.kind === "error" ? "工作区暂时无法打开" : "需要登录";
  const body =
    session.kind === "key"
      ? "API 密钥不能进入这个工作台。请用已登录的团队成员打开。"
      : session.kind === "error"
        ? "请刷新再试。如果这是第一次打开，稍等片刻后重试。"
        : "AI获客使用 Grok Bot 的登录身份，不另设密码。当前请求没有可用的登录身份。";
  return (
    <main className="gate">
      <span className="brand-mark">获</span>
      <h1>{title}</h1>
      <p>{body}</p>
    </main>
  );
}
