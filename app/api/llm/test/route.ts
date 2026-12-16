import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { connectionForTest, CredentialError } from "@/lib/llm/credentials";
import { probeConnection } from "@/lib/llm/live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await authorize(request, "admin");
    if (!auth.ok) return auth.response;
    const body = (await readJson(request)) as Record<string, unknown>;
    const prepared = await connectionForTest(actorOf(auth.session).workspaceId, {
      id: typeof body.id === "string" ? body.id : "",
      provider: typeof body.provider === "string" ? body.provider : "",
      baseUrl: typeof body.baseUrl === "string" ? body.baseUrl : "",
      model: typeof body.model === "string" ? body.model : "",
      apiKey: typeof body.apiKey === "string" ? body.apiKey : "",
    });
    return json(await probeConnection(prepared));
  } catch (error) {
    if (error instanceof CredentialError) return json({ ok: false, message: error.message });
    return serverError(error);
  }
}
