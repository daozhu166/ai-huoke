import { PageHeader } from "@/components/PageHeader";
import { SettingsPanel } from "@/components/SettingsPanel";
import { canAdmin } from "@/lib/labels";
import { loadSession } from "@/lib/session";
import type { WorkspaceView } from "@/lib/records";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await loadSession();
  if (session.kind !== "ready") return null;
  const admin = canAdmin(session.workspace.role);
  return (
    <>
      <PageHeader kicker="团队" title="谁一起用，找什么样的客户" lede="成员看到的是同一份线索、备注和草稿。模型密钥由管理员在本页填写，加密后只留在服务器上。" />
      <SettingsPanel
        workspace={session.workspace}
        members={session.members}
        viewerId={session.viewer.sub}
        canAdmin={admin}
        connection={connectionOf(session.workspace, admin)}
      />
    </>
  );
}

function connectionOf(workspace: WorkspaceView, reveal: boolean) {
  if (workspace.llmKeySaved) {
    return { source: "workspace" as const, hint: reveal ? workspace.llmKeyHint : "", ready: true };
  }
  const env = process.env.LLM_API_KEY?.trim() ?? "";
  if (env) {
    return { source: "environment" as const, hint: reveal && env.length >= 8 ? env.slice(-4) : "", ready: true };
  }
  return { source: "none" as const, hint: "", ready: false };
}
