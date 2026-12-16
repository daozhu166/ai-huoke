import "server-only";
import { resolveActive } from "./credentials";
import { fallbackProvider } from "./fallback";
import { createLiveProvider } from "./live";
import type { LlmProvider } from "./types";

export async function getProvider(workspaceId: string): Promise<LlmProvider> {
  const resolved = await resolveActive(workspaceId);
  if (!resolved) return fallbackProvider;
  return createLiveProvider(resolved);
}
