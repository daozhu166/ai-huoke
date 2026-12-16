import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { addTask } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authorize(request, "write");
    if (!auth.ok) return auth.response;
    const { id } = await context.params;
    const body = (await readJson(request)) as { title?: unknown; dueOn?: unknown; assigneeId?: unknown };
    const dueOn = typeof body.dueOn === "string" && body.dueOn ? body.dueOn : null;
    const assigneeId = typeof body.assigneeId === "string" && body.assigneeId ? body.assigneeId : null;
    const result = await addTask(actorOf(auth.session), id, typeof body.title === "string" ? body.title : "", dueOn, assigneeId);
    if ("error" in result) return json(result, 400);
    return json(result);
  } catch (error) {
    return serverError(error);
  }
}
