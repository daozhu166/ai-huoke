import { actorOf, authorize, json, readJson, serverError } from "@/lib/http";
import { importCsv } from "@/lib/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await authorize(request, "write");
    if (!auth.ok) return auth.response;
    const body = (await readJson(request)) as { csv?: unknown };
    if (typeof body.csv !== "string") return json({ error: "请上传 CSV 文件。" }, 400);
    const result = await importCsv(actorOf(auth.session), body.csv);
    return json(result);
  } catch (error) {
    return serverError(error);
  }
}
