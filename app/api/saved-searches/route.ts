import { sanitizeFilters } from "@/lib/filters";
import { clampText } from "@/lib/format";
import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { createSaved } from "@/lib/search";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await authorize(request, "write");
    if (!auth.ok) return auth.response;
    const body = (await readJson(request)) as { name?: unknown; criteriaText?: unknown; filters?: unknown };
    const name = clampText(typeof body.name === "string" ? body.name : "", 40);
    if (!name) return json({ error: "请给这组条件起个名字。" }, 400);
    const actor = actorOf(auth.session);
    await createSaved(
      actor.workspaceId,
      actor.id,
      name,
      clampText(typeof body.criteriaText === "string" ? body.criteriaText : "", 1000),
      sanitizeFilters(body.filters),
    );
    return json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
