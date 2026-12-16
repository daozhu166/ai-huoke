import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { addNote } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authorize(request, "write");
    if (!auth.ok) return auth.response;
    const { id } = await context.params;
    const body = (await readJson(request)) as { body?: unknown };
    const result = await addNote(actorOf(auth.session), id, typeof body.body === "string" ? body.body : "");
    if ("error" in result) return json(result, 400);
    return json(result);
  } catch (error) {
    return serverError(error);
  }
}
