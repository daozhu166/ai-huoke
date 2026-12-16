import { clampText } from "@/lib/format";
import { icpFromForm } from "@/lib/icp";
import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { updateWorkspace } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    const auth = await authorize(request, "admin");
    if (!auth.ok) return auth.response;
    const body = (await readJson(request)) as Record<string, unknown>;
    const built = icpFromForm({
      name: typeof body.icpName === "string" ? body.icpName : "",
      summary: typeof body.summary === "string" ? body.summary : "",
      industries: typeof body.industries === "string" ? body.industries : "",
      states: typeof body.states === "string" ? body.states : "",
      titles: typeof body.titles === "string" ? body.titles : "",
      minUnits: typeof body.minUnits === "string" ? body.minUnits : "",
      keywords: typeof body.keywords === "string" ? body.keywords : "",
    });
    if (built.error) return json({ error: built.error }, 400);
    const name = clampText(typeof body.name === "string" ? body.name : "", 40) || "AI获客 · 默认空间";
    const offer = clampText(typeof body.offer === "string" ? body.offer : "", 400);
    await updateWorkspace(actorOf(auth.session).workspaceId, { name, offer, icp: built.icp });
    return json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
