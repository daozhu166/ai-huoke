import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { addLead } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await authorize(request, "write");
    if (!auth.ok) return auth.response;
    const body = (await readJson(request)) as { personId?: unknown };
    if (typeof body.personId !== "string") return json({ error: "缺少联系人。" }, 400);
    const result = await addLead(actorOf(auth.session), body.personId);
    if ("error" in result) return json(result, result.error.includes("已经") ? 409 : 404);
    return json(result);
  } catch (error) {
    return serverError(error);
  }
}
