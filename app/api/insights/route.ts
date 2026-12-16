import { actorOf, authorize, json, serverError } from "@/lib/http";
import { getProvider } from "@/lib/llm";
import { saveInsight } from "@/lib/pipeline";
import { insightFacts, loadAnalytics } from "@/lib/stats";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await authorize(request, "write");
    if (!auth.ok) return auth.response;
    const actor = actorOf(auth.session);
    const facts = insightFacts(await loadAnalytics(actor.workspaceId));
    const result = await (await getProvider(actor.workspaceId)).analyze(facts);
    const paragraphs = result.notice ? [result.notice, ...result.paragraphs] : result.paragraphs;
    await saveInsight(actor.workspaceId, paragraphs, result.mode, result.providerLabel);
    return json({ paragraphs, mode: result.mode, providerLabel: result.providerLabel, notice: result.notice });
  } catch (error) {
    return serverError(error);
  }
}
