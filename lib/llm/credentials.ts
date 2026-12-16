import "server-only";
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { sql, withTransaction } from "../db";
import { asBool, asInt, asStr, idOk } from "../format";
import { displayLabel, effectiveBase, effectiveModel, isProvider, providerOf, type LlmProviderId } from "./catalog";
import { checkApiKey, checkBaseUrl, checkModel } from "./endpoint";

export type ConnectionView = {
  id: string;
  provider: LlmProviderId;
  model: string;
  baseUrl: string;
  hint: string;
  active: boolean;
};

export type ResolvedLlm = {
  source: "workspace" | "environment";
  provider: LlmProviderId;
  apiKey: string;
  baseUrl: string;
  model: string;
  label: string;
};

type Seal = { ciphertext: string; iv: string; tag: string };
type Draft = { provider: LlmProviderId; baseUrl: string; model: string };

const KEY_ID = "dek";
const MAX_CONNECTIONS = 12;

export async function listConnections(workspaceId: string): Promise<ConnectionView[]> {
  const rows = await sql<Record<string, unknown>>(
    `select id, provider, model, base_url, key_hint, is_active
     from llm_connections where workspace_id = $1
     order by is_active desc, created_at`,
    [workspaceId],
  );
  return rows.flatMap((row) => {
    const provider = asStr(row.provider);
    if (!isProvider(provider)) return [];
    const model = asStr(row.model) || providerOf(provider).defaultModel;
    return [{
      id: asStr(row.id),
      provider,
      model,
      baseUrl: asStr(row.base_url),
      hint: asStr(row.key_hint),
      active: asBool(row.is_active),
    }];
  });
}

export async function activeSummary(workspaceId: string): Promise<{ ready: boolean; label: string; source: "workspace" | "environment" | "none" }> {
  const rows = await sql<Record<string, unknown>>(
    `select provider, model from llm_connections where workspace_id = $1 and is_active limit 1`,
    [workspaceId],
  );
  const provider = asStr(rows[0]?.provider);
  if (rows[0] && isProvider(provider)) {
    const model = asStr(rows[0].model) || providerOf(provider).defaultModel;
    return { ready: true, label: displayLabel(provider, model), source: "workspace" };
  }
  const env = envResolved();
  if (env) return { ready: true, label: env.label, source: "environment" };
  return { ready: false, label: "规则引擎", source: "none" };
}

export async function resolveActive(workspaceId: string): Promise<ResolvedLlm | null> {
  const rows = await sql<Record<string, unknown>>(
    `select provider, model, base_url, key_ciphertext, key_iv, key_tag
     from llm_connections where workspace_id = $1 and is_active limit 1`,
    [workspaceId],
  );
  const row = rows[0];
  if (row) {
    const provider = asStr(row.provider);
    if (!isProvider(provider)) return null;
    try {
      const apiKey = await openSeal({
        ciphertext: asStr(row.key_ciphertext),
        iv: asStr(row.key_iv),
        tag: asStr(row.key_tag),
      });
      if (!apiKey) return null;
      const model = effectiveModel(provider, asStr(row.model));
      return {
        source: "workspace",
        provider,
        apiKey,
        baseUrl: effectiveBase(provider, asStr(row.base_url)),
        model,
        label: displayLabel(provider, model),
      };
    } catch {
      console.error("saved model key could not be read");
      return null;
    }
  }
  return envResolved();
}

export async function createConnection(
  workspaceId: string,
  input: { provider: string; baseUrl: string; model: string; apiKey: string; makeActive: boolean },
): Promise<{ id: string; hint: string }> {
  const draft = readDraft(input);
  if (!draft.ok) throw new CredentialError(draft.error);
  const key = checkApiKey(input.apiKey);
  if (!key.ok) throw new CredentialError(key.error);
  const seal = await sealKey(key.value);
  if (seal.ciphertext.includes(key.value)) throw new CredentialError("密钥没有保存。");
  const hint = key.value.slice(-4);
  const id = randomUUID();
  await withTransaction(async (query) => {
    const count = await query<Record<string, unknown>>(`select count(*)::int as n from llm_connections where workspace_id = $1`, [workspaceId]);
    const total = asInt(count[0]?.n) ?? 0;
    if (total >= MAX_CONNECTIONS) throw new CredentialError("最多保存 12 个模型连接。");
    const active = total === 0 || input.makeActive;
    if (active) await query(`update llm_connections set is_active = false, updated_at = now() where workspace_id = $1 and is_active`, [workspaceId]);
    await query(
      `insert into llm_connections (id, workspace_id, provider, model, base_url, key_ciphertext, key_iv, key_tag, key_hint, is_active)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [id, workspaceId, draft.provider, draft.model, draft.baseUrl, seal.ciphertext, seal.iv, seal.tag, hint, active],
    );
  });
  return { id, hint };
}

export async function updateConnection(
  workspaceId: string,
  input: { id: string; provider: string; baseUrl: string; model: string; apiKey: string },
): Promise<{ hint: string }> {
  if (!idOk(input.id)) throw new CredentialError("找不到这个模型连接。");
  const draft = readDraft(input);
  if (!draft.ok) throw new CredentialError(draft.error);
  const current = await loadSeal(workspaceId, input.id);
  if (!current) throw new CredentialError("找不到这个模型连接。");
  let seal = current.seal;
  let hint = current.hint;
  if (input.apiKey.trim()) {
    const key = checkApiKey(input.apiKey);
    if (!key.ok) throw new CredentialError(key.error);
    seal = await sealKey(key.value);
    if (seal.ciphertext.includes(key.value)) throw new CredentialError("密钥没有保存。");
    hint = key.value.slice(-4);
  }
  await sql(
    `update llm_connections
     set provider = $1, model = $2, base_url = $3, key_ciphertext = $4, key_iv = $5, key_tag = $6, key_hint = $7, updated_at = now()
     where id = $8 and workspace_id = $9`,
    [draft.provider, draft.model, draft.baseUrl, seal.ciphertext, seal.iv, seal.tag, hint, input.id, workspaceId],
  );
  return { hint };
}

export async function deleteConnection(workspaceId: string, id: string): Promise<void> {
  if (!idOk(id)) throw new CredentialError("找不到这个模型连接。");
  await withTransaction(async (query) => {
    const rows = await query<Record<string, unknown>>(
      `delete from llm_connections where id = $1 and workspace_id = $2 returning is_active`,
      [id, workspaceId],
    );
    if (!rows[0]) throw new CredentialError("找不到这个模型连接。");
    if (asBool(rows[0].is_active)) {
      await query(
        `update llm_connections set is_active = true, updated_at = now()
         where id = (
           select id from llm_connections where workspace_id = $1 order by updated_at desc limit 1
         )`,
        [workspaceId],
      );
    }
  });
}

export async function activateConnection(workspaceId: string, id: string): Promise<void> {
  if (!idOk(id)) throw new CredentialError("找不到这个模型连接。");
  await withTransaction(async (query) => {
    const found = await query<Record<string, unknown>>(
      `select id from llm_connections where id = $1 and workspace_id = $2`,
      [id, workspaceId],
    );
    if (!found[0]) throw new CredentialError("找不到这个模型连接。");
    await query(`update llm_connections set is_active = false, updated_at = now() where workspace_id = $1 and is_active and id <> $2`, [workspaceId, id]);
    await query(`update llm_connections set is_active = true, updated_at = now() where id = $1 and workspace_id = $2`, [id, workspaceId]);
  });
}

export async function connectionForTest(
  workspaceId: string,
  input: { id?: string; provider: string; baseUrl: string; model: string; apiKey: string },
): Promise<ResolvedLlm> {
  const draft = readDraft(input);
  if (!draft.ok) throw new CredentialError(draft.error);
  let apiKey = "";
  if (input.apiKey.trim()) {
    const key = checkApiKey(input.apiKey);
    if (!key.ok) throw new CredentialError(key.error);
    apiKey = key.value;
  } else if (input.id && idOk(input.id)) {
    const stored = await loadSeal(workspaceId, input.id);
    if (!stored) throw new CredentialError("找不到这个模型连接。");
    apiKey = await openSeal(stored.seal);
  }
  if (!apiKey) throw new CredentialError("还没有密钥可测试。");
  const model = effectiveModel(draft.provider, draft.model);
  const baseUrl = effectiveBase(draft.provider, draft.baseUrl);
  if (!baseUrl) throw new CredentialError("请填写接口地址。");
  return { source: "workspace", provider: draft.provider, apiKey, baseUrl, model, label: displayLabel(draft.provider, model) };
}

export class CredentialError extends Error {
  constructor(message: string) {
    super(message);
  }
}

function readDraft(input: { provider: string; baseUrl: string; model: string }): { ok: true } & Draft | { ok: false; error: string } {
  if (!isProvider(input.provider)) return { ok: false, error: "请选择模型服务商。" };
  const spec = providerOf(input.provider);
  const base = checkBaseUrl(input.baseUrl);
  if (!base.ok) return base;
  if (input.provider === "custom" && !base.value) return { ok: false, error: "自定义服务需要填写 https 接口地址。" };
  const model = checkModel(input.model);
  if (!model.ok) return model;
  const chosenModel = model.value || spec.defaultModel;
  if (!chosenModel) return { ok: false, error: "请填写模型名称。" };
  return { ok: true, provider: input.provider, baseUrl: base.value, model: chosenModel };
}

function envResolved(): ResolvedLlm | null {
  const apiKey = process.env.LLM_API_KEY?.trim() ?? "";
  if (!apiKey) return null;
  const base = process.env.LLM_BASE_URL?.trim() ?? "";
  const model = process.env.LLM_MODEL?.trim() || "grok-3";
  const checked = base ? checkBaseUrl(base) : { ok: true as const, value: "" };
  if (!checked.ok) return null;
  const provider: LlmProviderId = checked.value ? "custom" : "xai";
  return {
    source: "environment",
    provider,
    apiKey,
    baseUrl: checked.value || effectiveBase("xai", ""),
    model,
    label: `环境变量 · ${model}`,
  };
}

async function loadSeal(workspaceId: string, id: string): Promise<{ seal: Seal; hint: string } | null> {
  const rows = await sql<Record<string, unknown>>(
    `select key_ciphertext, key_iv, key_tag, key_hint from llm_connections where id = $1 and workspace_id = $2`,
    [id, workspaceId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    seal: { ciphertext: asStr(row.key_ciphertext), iv: asStr(row.key_iv), tag: asStr(row.key_tag) },
    hint: asStr(row.key_hint),
  };
}

async function sealKey(plain: string): Promise<Seal> {
  const key = await dataKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}

async function openSeal(seal: Seal): Promise<string> {
  const key = await dataKey();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(seal.iv, "base64"));
  decipher.setAuthTag(Buffer.from(seal.tag, "base64"));
  const plain = Buffer.concat([decipher.update(Buffer.from(seal.ciphertext, "base64")), decipher.final()]);
  return plain.toString("utf8");
}

async function dataKey(): Promise<Buffer> {
  const existing = await sql<Record<string, unknown>>(`select key_material from server_keys where id = $1`, [KEY_ID]);
  const found = asStr(existing[0]?.key_material);
  if (found) return Buffer.from(found, "base64");
  const created = randomBytes(32).toString("base64");
  await sql(`insert into server_keys (id, key_material) values ($1, $2) on conflict (id) do nothing`, [KEY_ID, created]);
  const again = await sql<Record<string, unknown>>(`select key_material from server_keys where id = $1`, [KEY_ID]);
  const material = asStr(again[0]?.key_material);
  if (!material) throw new CredentialError("密钥没有保存。");
  return Buffer.from(material, "base64");
}
