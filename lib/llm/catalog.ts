export const LLM_PROVIDERS = [
  { id: "xai", label: "xAI / Grok", protocol: "openai", defaultBase: "https://api.x.ai/v1", defaultModel: "grok-3" },
  { id: "openai", label: "OpenAI", protocol: "openai", defaultBase: "https://api.openai.com/v1", defaultModel: "gpt-4o-mini" },
  { id: "anthropic", label: "Anthropic Claude", protocol: "anthropic", defaultBase: "https://api.anthropic.com/v1", defaultModel: "claude-sonnet-4-5" },
  { id: "gemini", label: "Google Gemini", protocol: "gemini", defaultBase: "https://generativelanguage.googleapis.com/v1beta", defaultModel: "gemini-2.5-flash" },
  { id: "deepseek", label: "DeepSeek", protocol: "openai", defaultBase: "https://api.deepseek.com/v1", defaultModel: "deepseek-chat" },
  { id: "qwen", label: "通义千问 Qwen", protocol: "openai", defaultBase: "https://dashscope.aliyuncs.com/compatible-mode/v1", defaultModel: "qwen-plus" },
  { id: "moonshot", label: "Kimi / Moonshot", protocol: "openai", defaultBase: "https://api.moonshot.cn/v1", defaultModel: "moonshot-v1-8k" },
  { id: "zhipu", label: "智谱 GLM", protocol: "openai", defaultBase: "https://open.bigmodel.cn/api/paas/v4", defaultModel: "glm-4-flash" },
  { id: "custom", label: "自定义（OpenAI 兼容）", protocol: "openai", defaultBase: "", defaultModel: "" },
] as const;

export type LlmProviderId = (typeof LLM_PROVIDERS)[number]["id"];
export type LlmProtocol = (typeof LLM_PROVIDERS)[number]["protocol"];

export function isProvider(value: string): value is LlmProviderId {
  return LLM_PROVIDERS.some((item) => item.id === value);
}

export function providerOf(id: LlmProviderId) {
  const found = LLM_PROVIDERS.find((item) => item.id === id);
  if (!found) throw new Error("unknown provider");
  return found;
}

export function displayLabel(provider: LlmProviderId, model: string): string {
  const spec = providerOf(provider);
  const used = model.trim() || spec.defaultModel || "未命名模型";
  return `${spec.label} · ${used}`;
}

export function effectiveModel(provider: LlmProviderId, configured: string): string {
  const trimmed = configured.trim();
  if (trimmed) return trimmed;
  return providerOf(provider).defaultModel;
}

export function effectiveBase(provider: LlmProviderId, configured: string): string {
  const trimmed = configured.trim();
  if (trimmed) return trimmed.replace(/\/+$/, "");
  return providerOf(provider).defaultBase.replace(/\/+$/, "");
}
