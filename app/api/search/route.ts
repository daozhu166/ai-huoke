import { sanitizeFilters } from "@/lib/filters";
import { clampText } from "@/lib/format";
import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { getProvider } from "@/lib/llm";
import { searchPeople } from "@/lib/search";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await authorize(request, "read");
    if (!auth.ok) return auth.response;
    const body = (await readJson(request)) as { text?: unknown; filters?: unknown };
    const actor = actorOf(auth.session);
    if (typeof body.text === "string" && body.text.trim()) {
      const parsed = await (await getProvider(actor.workspaceId)).parseCriteria(clampText(body.text, 1000));
      const filters = sanitizeFilters(parsed.filters);
      const results = await searchPeople(actor.workspaceId, filters, actor.icp);
      return json({
        filters,
        summary: parsed.summary,
        mode: parsed.mode,
        providerLabel: parsed.providerLabel,
        notice: parsed.notice,
        results,
      });
    }
    const filters = sanitizeFilters(body.filters);
    const results = await searchPeople(actor.workspaceId, filters, actor.icp);
    return json({ filters, summary: null, mode: null, providerLabel: null, notice: null, results });
  } catch (error) {
    return serverError(error);
  }
}
