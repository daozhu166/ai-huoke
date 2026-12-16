import { actorOf, authorize, json, serverError } from "@/lib/http";
import { rescore } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authorize(request, "write");
    if (!auth.ok) return auth.response;
    const { id } = await context.params;
    const result = await rescore(actorOf(auth.session), id);
    if ("error" in result) return json(result, 404);
    return json(result);
  } catch (error) {
    return serverError(error);
  }
}
