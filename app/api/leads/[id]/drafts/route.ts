import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { createDraft } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authorize(request, "write");
    if (!auth.ok) return auth.response;
    const { id } = await context.params;
    const body = (await readJson(request)) as { language?: unknown; angle?: unknown };
    const language = body.language === "zh" ? "zh" : "en";
    const result = await createDraft(actorOf(auth.session), id, language, typeof body.angle === "string" ? body.angle : "");
    if ("error" in result) return json(result, 404);
    return json(result);
  } catch (error) {
    return serverError(error);
  }
}
