import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { sql } from "../db";
import { asStr } from "../format";
import { checkApiKey, checkBaseUrl, checkModel, defaultBase, defaultModel, resolveBase, resolveModel } from "./endpoint";
import { isVendor, type LlmVendor } from "./types";

export type LlmSource = "workspace" | "environment" | "none";

export type StoredLlm = {
  vendor: LlmVendor;
  baseUrl: string;
  model: string;
  saved: boolean;
  hint: string;
};

export type ResolvedLlm = {
  source: Exclude<LlmSource, "none">;
  vendor: LlmVendor;
  apiKey: string;
  baseUrl: string;
  model: string;
};

type Seal = { ciphertext: string; iv: string; tag: string };

const KEY_ID = "dek";

export async function readStoredLlm(workspaceId: string): Promise<StoredLlm> {
  const rows = await sql<Record<string, unknown>>(
    `select llm_vendor, llm_base_url, llm_model, llm_key_hint, llm_key_ciphertext
     from workspaces where id = $1`,
    [workspaceId],
  );
  const row = rows[0];
  const vendorRaw = asStr(row?.llm_vendor);
  return {
    vendor: isVendor(vendorRaw) ? vendorRaw : "xai",
    baseUrl: asStr(row?.llm_base_url),
    model: asStr(row?.llm_model),
    saved: asStr(row?.llm_key_ciphertext) !== "",
    hint: asStr(row?.llm_key_hint),
  };
}

export async function resolveLlm(workspaceId: string): Promise<ResolvedLlm | null> {
  const rows = await sql<Record<string, unknown>>(
    `select llm_vendor, llm_base_url, llm_model, llm_key_ciphertext, llm_key_iv, llm_key_tag
     from workspaces where id = $1`,
    [workspaceId],
  );
  const row = rows[0];
  const vendorRaw = asStr(row?.llm_vendor);
  const vendor: LlmVendor = isVendor(vendorRaw) ? vendorRaw : "xai";
  const ciphertext = asStr(row?.llm_key_ciphertext);
  if (ciphertext) {
    try {
      const apiKey = await openSeal({
        ciphertext,
        iv: asStr(row?.llm_key_iv),
        tag: asStr(row?.llm_key_tag),
      });
      if (apiKey) {
        return {
          source: "workspace",
          vendor,
          apiKey,
          baseUrl: resolveBase(vendor, asStr(row?.llm_base_url)),
          model: resolveModel(vendor, asStr(row?.llm_model)),
        };
      }
    } catch {
      console.error("saved model key could not be read");
      return null;
    }
  }
  const envKey = process.env.LLM_API_KEY?.trim() ?? "";
  if (!envKey) return null;
  const envBase = process.env.LLM_BASE_URL?.trim() ?? "";
  const envModel = process.env.LLM_MODEL?.trim() ?? "";
  return {
    source: "environment",
    vendor,
    apiKey: envKey,
    baseUrl: envBase || defaultBase(vendor),
    model: envModel || defaultModel(vendor),
  };
}

export async function saveLlm(
  workspaceId: string,
  input: { vendor: LlmVendor; baseUrl: string; model: string; apiKey: string },
): Promise<{ hint: string }> {
  const base = checkBaseUrl(input.baseUrl);
  if (!base.ok) throw new CredentialError(base.error);
  const model = checkModel(input.model);
  if (!model.ok) throw new CredentialError(model.error);
  const stored = await readStoredLlm(workspaceId);
  let seal: Seal | null = null;
  let hint = stored.hint;
  if (input.apiKey.trim()) {
    const key = checkApiKey(input.apiKey);
    if (!key.ok) throw new CredentialError(key.error);
    seal = await sealKey(key.value);
    if (seal.ciphertext.includes(key.value)) throw new CredentialError("密钥没有保存。");
    hint = key.value.slice(-4);
  } else if (!stored.saved) {
    throw new CredentialError("请填写 API 密钥。");
  }
  if (seal) {
    await sql(
      `update workspaces
       set llm_vendor = $1, llm_base_url = $2, llm_model = $3,
           llm_key_ciphertext = $4, llm_key_iv = $5, llm_key_tag = $6, llm_key_hint = $7
       where id = $8`,
      [input.vendor, base.value, model.value, seal.ciphertext, seal.iv, seal.tag, hint, workspaceId],
    );
  } else {
    await sql(
      `update workspaces set llm_vendor = $1, llm_base_url = $2, llm_model = $3 where id = $4`,
      [input.vendor, base.value, model.value, workspaceId],
    );
  }
  return { hint };
}

export async function clearLlm(workspaceId: string): Promise<void> {
  await sql(
    `update workspaces
     set llm_key_ciphertext = '', llm_key_iv = '', llm_key_tag = '', llm_key_hint = ''
     where id = $1`,
    [workspaceId],
  );
}

export class CredentialError extends Error {
  constructor(message: string) {
    super(message);
  }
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
  await sql(
    `insert into server_keys (id, key_material) values ($1, $2) on conflict (id) do nothing`,
    [KEY_ID, created],
  );
  const again = await sql<Record<string, unknown>>(`select key_material from server_keys where id = $1`, [KEY_ID]);
  const material = asStr(again[0]?.key_material);
  if (!material) throw new CredentialError("密钥没有保存。");
  return Buffer.from(material, "base64");
}
