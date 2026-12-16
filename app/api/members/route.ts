import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { changeMemberRole } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    const auth = await authorize(request, "admin");
    if (!auth.ok) return auth.response;
    const body = (await readJson(request)) as { userId?: unknown; role?: unknown };
    if (typeof body.userId !== "string" || typeof body.role !== "string") return json({ error: "缺少成员或角色。" }, 400);
    const result = await changeMemberRole(actorOf(auth.session), body.userId, body.role);
    if ("error" in result) return json(result, 400);
    return json(result);
  } catch (error) {
    return serverError(error);
  }
}
