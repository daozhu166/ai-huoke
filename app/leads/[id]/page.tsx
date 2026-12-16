import { notFound } from "next/navigation";
import { LeadDetailView } from "@/components/LeadDetail";
import { canAdmin, canWrite } from "@/lib/labels";
import { getLead } from "@/lib/pipeline";
import { loadSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await loadSession();
  if (session.kind !== "ready") return null;
  const { id } = await params;
  const lead = await getLead(session.workspace.id, id);
  if (!lead) notFound();
  return (
    <LeadDetailView
      lead={lead}
      members={session.members}
      canWrite={canWrite(session.workspace.role)}
      canAdmin={canAdmin(session.workspace.role)}
    />
  );
}
