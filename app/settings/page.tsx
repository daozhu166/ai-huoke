import { PageHeader } from "@/components/PageHeader";
import { SettingsPanel } from "@/components/SettingsPanel";
import { canAdmin } from "@/lib/labels";
import { listConnections } from "@/lib/llm/credentials";
import { loadSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await loadSession();
  if (session.kind !== "ready") return null;
  const admin = canAdmin(session.workspace.role);
  const connections = await listConnections(session.workspace.id);
  const visible = connections.map((item) => ({ ...item, hint: admin ? item.hint : "" }));
  const env = process.env.LLM_API_KEY?.trim() ?? "";
  const envHint = admin && env.length >= 8 ? env.slice(-4) : "";
  const envNote = connections.some((item) => item.active) || !env
    ? null
    : envHint
      ? `没有设为当前的连接时，会使用环境变量 LLM_API_KEY，末四位 ${envHint}。`
      : "没有设为当前的连接时，会使用环境里的模型密钥。";
  return (
    <>
      <PageHeader kicker="团队" title="谁一起用，找什么样的客户" lede="成员看到的是同一份线索、备注和草稿。模型连接由管理员在本页保存，密钥加密后只留在服务器上。" />
      <SettingsPanel
        workspace={session.workspace}
        members={session.members}
        viewerId={session.viewer.sub}
        canAdmin={admin}
        connections={visible}
        envNote={envNote}
      />
    </>
  );
}
