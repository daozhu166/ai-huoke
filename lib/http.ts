import "server-only";
import { canAdmin, canWrite } from "./labels";
import { displayName } from "./format";
import type { LlmVendor } from "./llm/types";
import type { Icp } from "./icp";
import type { Role } from "./labels";
import { loadSession, type Session } from "./session";

export type Actor = {
  id: string;
  name: string;
  workspaceId: string;
  role: Role;
  icp: Icp;
  offer: string;
  vendor: LlmVendor;
};

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "private, no-store" } });
}

export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > 1_500_000) throw new Error("too_large");
  if (!text.trim()) return {};
  return JSON.parse(text) as unknown;
}

export function rejectCrossSite(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  if (site == null) {
    const origin = request.headers.get("origin");
    if (origin && origin !== "null") return null;
  }
  return json({ error: "已拒绝跨站请求。" }, 403);
}

export async function authorize(request: Request, level: "read" | "write" | "admin") {
  if (request.method !== "GET" && request.method !== "HEAD") {
    const blocked = rejectCrossSite(request);
    if (blocked) return { ok: false as const, response: blocked };
  }
  const session = await loadSession();
  if (session.kind === "anonymous") return { ok: false as const, response: json({ error: "需要登录后才能继续。" }, 401) };
  if (session.kind === "key") {
    return { ok: false as const, response: json({ error: "请使用团队成员账号。API 密钥不能操作工作台。" }, 403) };
  }
  if (session.kind === "error") return { ok: false as const, response: json({ error: "工作区暂时无法打开。" }, 500) };
  if (level === "write" && !canWrite(session.workspace.role)) {
    return { ok: false as const, response: json({ error: "当前角色只能查看。" }, 403) };
  }
  if (level === "admin" && !canAdmin(session.workspace.role)) {
    return { ok: false as const, response: json({ error: "需要管理员或所有者权限。" }, 403) };
  }
  return { ok: true as const, session };
}

export function actorOf(session: Extract<Session, { kind: "ready" }>): Actor {
  return {
    id: session.viewer.sub,
    name: displayName(session.viewer.name, session.viewer.email),
    workspaceId: session.workspace.id,
    role: session.workspace.role,
    icp: session.workspace.icp,
    offer: session.workspace.offer,
    vendor: session.workspace.llmVendor,
  };
}

export function serverError(error: unknown) {
  if (process.env.NODE_ENV !== "production") console.error(error);
  else console.error("request failed");
  const tooLarge = error instanceof Error && error.message === "too_large";
  if (tooLarge) return json({ error: "内容太大。" }, 413);
  if (error instanceof SyntaxError) return json({ error: "请求格式不正确。" }, 400);
  return json({ error: "这次操作没有完成。" }, 500);
}
