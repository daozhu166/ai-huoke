import { LeadBoard } from "@/components/LeadBoard";
import { PageHeader } from "@/components/PageHeader";
import { canWrite } from "@/lib/labels";
import { listLeads } from "@/lib/pipeline";
import { loadSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LeadsPage() {
  const session = await loadSession();
  if (session.kind !== "ready") return null;
  const leads = await listLeads(session.workspace.id);
  return (
    <>
      <PageHeader kicker="线索库" title="同一条管道" lede="新线索、已联系、已回复、约见、赢单、丢单。负责人、备注和跟进都记在这条线索上。" />
      <LeadBoard leads={leads} members={session.members} canWrite={canWrite(session.workspace.role)} />
    </>
  );
}
