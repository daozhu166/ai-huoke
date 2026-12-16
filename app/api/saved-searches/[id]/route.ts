import { idOk } from "@/lib/format";
import { actorOf, authorize, json, serverError } from "@/lib/http";
import { deleteSaved } from "@/lib/search";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authorize(request, "write");
    if (!auth.ok) return auth.response;
    const { id } = await context.params;
    if (!idOk(id)) return json({ error: "找不到这组条件。" }, 404);
    await deleteSaved(actorOf(auth.session).workspaceId, id);
    return json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
