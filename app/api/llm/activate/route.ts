import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { activateConnection, CredentialError } from "@/lib/llm/credentials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await authorize(request, "admin");
    if (!auth.ok) return auth.response;
    const body = (await readJson(request)) as { id?: unknown };
    const id = typeof body.id === "string" ? body.id : "";
    await activateConnection(actorOf(auth.session).workspaceId, id);
    return json({ ok: true });
  } catch (error) {
    if (error instanceof CredentialError) return json({ error: error.message }, 400);
    return serverError(error);
  }
}
