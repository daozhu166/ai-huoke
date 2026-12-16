import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { getIdentity } from "../cursor/identity.js";
import { vendorLabel } from "./llm";
import type { MemberRecord, WorkspaceView } from "./records";
import { toViewer, type Viewer } from "./viewer";
import { ensureWorkspace } from "./workspace";

export type Session =
  | {
      kind: "ready";
      viewer: Viewer;
      workspace: WorkspaceView;
      members: MemberRecord[];
      llmReady: boolean;
      llmVendorLabel: string;
    }
  | { kind: "anonymous"; reason: string }
  | { kind: "key" }
  | { kind: "error" };

export const loadSession = cache(async (): Promise<Session> => {
  try {
    const headerList = await headers();
    const identity = await getIdentity(headerList);
    if (!identity || typeof identity !== "object") return { kind: "anonymous", reason: "missing_header" };
    if ("verified" in identity && (identity as { verified?: boolean }).verified === false) {
      const reason = "reason" in identity && typeof (identity as { reason?: unknown }).reason === "string"
        ? (identity as { reason: string }).reason
        : "missing_header";
      return { kind: "anonymous", reason };
    }
    const viewer = toViewer(identity);
    if (!viewer) return { kind: "anonymous", reason: "invalid_claims" };
    if (viewer.kind !== "person") return { kind: "key" };
    const ready = await ensureWorkspace(viewer);
    return {
      kind: "ready",
      viewer,
      workspace: ready.workspace,
      members: ready.members,
      llmReady: ready.workspace.llmKeySaved || (process.env.LLM_API_KEY?.trim() ?? "") !== "",
      llmVendorLabel: vendorLabel(ready.workspace.llmVendor),
    };
  } catch (error) {
    if (process.env.NODE_ENV !== "production") console.error(error);
    else console.error("session failed");
    return { kind: "error" };
  }
});
