import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { clearLlm, CredentialError, saveLlm } from "@/lib/llm/credentials";
import { isVendor } from "@/lib/llm/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await authorize(request, "admin");
    if (!auth.ok) return auth.response;
    const body = (await readJson(request)) as Record<string, unknown>;
    const vendor = typeof body.vendor === "string" && isVendor(body.vendor) ? body.vendor : null;
    if (!vendor) return json({ error: "请选择模型服务商。" }, 400);
    const saved = await saveLlm(actorOf(auth.session).workspaceId, {
      vendor,
      baseUrl: typeof body.baseUrl === "string" ? body.baseUrl : "",
      model: typeof body.model === "string" ? body.model : "",
      apiKey: typeof body.apiKey === "string" ? body.apiKey : "",
    });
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
    await clearLlm(actorOf(auth.session).workspaceId);
    return json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
