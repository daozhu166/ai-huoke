import "server-only";
import { lookup } from "node:dns/promises";
import type { LlmVendor } from "./types";

export function defaultBase(vendor: LlmVendor): string {
  return vendor === "openai" ? "https://api.openai.com/v1" : "https://api.x.ai/v1";
}

export function defaultModel(vendor: LlmVendor): string {
  return vendor === "openai" ? "gpt-4o-mini" : "grok-3";
}

export function resolveBase(vendor: LlmVendor, configured: string): string {
  const trimmed = configured.trim();
  return trimmed || defaultBase(vendor);
}

export function resolveModel(vendor: LlmVendor, configured: string): string {
  const trimmed = configured.trim();
  return trimmed || defaultModel(vendor);
}

export function checkBaseUrl(input: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (!trimmed) return { ok: true, value: "" };
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: "接口地址格式不正确。" };
  }
  if (url.protocol !== "https:") return { ok: false, error: "接口地址需要使用 https。" };
  if (url.username || url.password) return { ok: false, error: "接口地址不能带账号或密码。" };
  if (url.search || url.hash) return { ok: false, error: "接口地址不需要查询参数。" };
  if (url.port && url.port !== "443") return { ok: false, error: "接口地址请使用 443 端口。" };
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || isBlockedHost(host)) return { ok: false, error: "接口地址不能指向内网或本机。" };
  const path = url.pathname.replace(/\/+$/, "");
  return { ok: true, value: `https://${host}${path}` };
}

export function checkModel(input: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (!trimmed) return { ok: true, value: "" };
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(trimmed)) return { ok: false, error: "模型名称只能包含字母、数字、点、下划线和连字符。" };
  return { ok: true, value: trimmed };
}

export function checkApiKey(input: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (trimmed.length < 8 || trimmed.length > 500) return { ok: false, error: "密钥长度需要在 8 到 500 个字符之间。" };
  if (/\s/.test(trimmed)) return { ok: false, error: "密钥不能包含空格或换行。" };
  return { ok: true, value: trimmed };
}

export async function assertPublicEndpoint(baseUrl: string): Promise<void> {
  const parsed = new URL(baseUrl);
  if (parsed.protocol !== "https:" || isBlockedHost(parsed.hostname)) {
    throw new EndpointError("接口地址不能指向内网或本机。");
  }
  let address = "";
  try {
    const found = await lookup(parsed.hostname, { verbatim: true });
    address = found.address;
  } catch {
    throw new EndpointError("找不到这个接口地址。");
  }
  if (isBlockedIp(address)) throw new EndpointError("接口地址不能指向内网或本机。");
}

export class EndpointError extends Error {
  constructor(message: string) {
    super(message);
  }
}

function isBlockedHost(host: string): boolean {
  const name = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (name === "localhost" || name.endsWith(".localhost") || name.endsWith(".local") || name.endsWith(".internal")) return true;
  if (isIp(name)) return isBlockedIp(name);
  return false;
}

function isIp(value: string): boolean {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) return true;
  return value.includes(":");
}

function isBlockedIp(value: string): boolean {
  const ipv4 = value.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const parts = ipv4.slice(1).map(Number);
    if (parts.some((part) => part > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  const ipv6 = value.toLowerCase();
  if (ipv6 === "::1" || ipv6 === "::") return true;
  if (ipv6.startsWith("fc") || ipv6.startsWith("fd") || ipv6.startsWith("fe80")) return true;
  return false;
}
