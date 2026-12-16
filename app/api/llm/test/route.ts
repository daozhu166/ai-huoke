import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { resolveLlm } from "@/lib/llm/credentials";
import { checkApiKey, checkBaseUrl, checkModel, defaultBase, defaultModel } from "@/lib/llm/endpoint";
import { probeConnection } from "@/lib/llm/live";
import { isVendor } from "@/lib/llm/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await authorize(request, "admin");
    if (!auth.ok) return auth.response;
    const body = (await readJson(request)) as Record<string, unknown>;
    const actor = actorOf(auth.session);
    const vendor = typeof body.vendor === "string" && isVendor(body.vendor) ? body.vendor : actor.vendor;
    const base = checkBaseUrl(typeof body.baseUrl === "string" ? body.baseUrl : "");
    if (!base.ok) return json({ ok: false, message: base.error });
    const model = checkModel(typeof body.model === "string" ? body.model : "");
    if (!model.ok) return json({ ok: false, message: model.error });
    let apiKey = "";
    if (typeof body.apiKey === "string" && body.apiKey.trim()) {
      const checked = checkApiKey(body.apiKey);
      if (!checked.ok) return json({ ok: false, message: checked.error });
      apiKey = checked.value;
    } else {
      const resolved = await resolveLlm(actor.workspaceId);
      apiKey = resolved?.apiKey ?? "";
    }
    if (!apiKey) return json({ ok: false, message: "还没有密钥可测试。" });
    const result = await probeConnection({
      baseUrl: base.value || defaultBase(vendor),
      model: model.value || defaultModel(vendor),
      apiKey,
    });
    return json(result);
  } catch (error) {
    return serverError(error);
  }
}
