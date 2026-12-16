import { actorOf, authorize, serverError } from "@/lib/http";
import { exportCsv } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await authorize(request, "read");
    if (!auth.ok) return auth.response;
    const csv = await exportCsv(actorOf(auth.session).workspaceId);
    return new Response(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"ai-huoke-leads.csv\"",
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    return serverError(error);
  }
}
