import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { setTaskStatus } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authorize(request, "write");
    if (!auth.ok) return auth.response;
    const { id } = await context.params;
    const body = (await readJson(request)) as { status?: unknown };
    if (body.status !== "open" && body.status !== "done") return json({ error: "未知的跟进状态。" }, 400);
    const result = await setTaskStatus(actorOf(auth.session), id, body.status);
    if ("error" in result) return json(result, 404);
    return json(result);
  } catch (error) {
    return serverError(error);
  }
}
