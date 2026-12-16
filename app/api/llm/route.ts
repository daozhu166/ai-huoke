import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { createConnection, CredentialError, deleteConnection, updateConnection } from "@/lib/llm/credentials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await authorize(request, "admin");
    if (!auth.ok) return auth.response;
    const fields = await readFields(request);
    const saved = await createConnection(actorOf(auth.session).workspaceId, {
      provider: fields.provider,
      baseUrl: fields.baseUrl,
      model: fields.model,
      apiKey: fields.apiKey,
      makeActive: fields.makeActive,
    });
    return json({ ok: true, id: saved.id, hint: saved.hint });
  } catch (error) {
    if (error instanceof CredentialError) return json({ error: error.message }, 400);
    return serverError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await authorize(request, "admin");
    if (!auth.ok) return auth.response;
    const fields = await readFields(request);
    const saved = await updateConnection(actorOf(auth.session).workspaceId, fields);
    return json({ ok: true, hint: saved.hint });
  } catch (error) {
    if (error instanceof CredentialError) return json({ error: error.message }, 400);
    return serverError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await authorize(request, "admin");
    if (!auth.ok) return auth.response;
    const fields = await readFields(request);
    await deleteConnection(actorOf(auth.session).workspaceId, fields.id);
    return json({ ok: true });
  } catch (error) {
    if (error instanceof CredentialError) return json({ error: error.message }, 400);
    return serverError(error);
  }
}

async function readFields(request: Request) {
  const body = (await readJson(request)) as Record<string, unknown>;
  return {
    id: typeof body.id === "string" ? body.id : "",
    provider: typeof body.provider === "string" ? body.provider : "",
    baseUrl: typeof body.baseUrl === "string" ? body.baseUrl : "",
    model: typeof body.model === "string" ? body.model : "",
    apiKey: typeof body.apiKey === "string" ? body.apiKey : "",
    makeActive: body.makeActive !== false,
  };
}
