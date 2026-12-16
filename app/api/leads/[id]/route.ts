import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { removeLead, updateLead } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authorize(request, "write");
    if (!auth.ok) return auth.response;
    const { id } = await context.params;
    const body = (await readJson(request)) as { status?: unknown; ownerId?: unknown };
    const patch: { status?: string; ownerId?: string | null } = {};
    if (typeof body.status === "string") patch.status = body.status;
    if (body.ownerId === null || body.ownerId === "") patch.ownerId = null;
    else if (typeof body.ownerId === "string") patch.ownerId = body.ownerId;
    const result = await updateLead(actorOf(auth.session), id, patch);
    if ("error" in result) return json(result, 400);
    return json(result);
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authorize(request, "admin");
    if (!auth.ok) return auth.response;
    const { id } = await context.params;
    const result = await removeLead(actorOf(auth.session).workspaceId, id);
    if ("error" in result) return json(result, 404);
    return json(result);
  } catch (error) {
    return serverError(error);
  }
}
