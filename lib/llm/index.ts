import "server-only";
import { resolveLlm } from "./credentials";
import { fallbackProvider } from "./fallback";
import { createLiveProvider } from "./live";
import type { LlmProvider, LlmVendor } from "./types";

export type { LlmVendor };
export { isVendor } from "./types";

export function vendorLabel(vendor: LlmVendor): string {
  return vendor === "openai" ? "OpenAI" : "xAI";
}

export async function getProvider(workspaceId: string): Promise<LlmProvider> {
  const resolved = await resolveLlm(workspaceId);
  if (!resolved) return fallbackProvider;
  return createLiveProvider(resolved);
}
