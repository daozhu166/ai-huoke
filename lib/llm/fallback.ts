import { DEFAULT_OFFER, DEFAULT_OFFER_EN } from "../icp";
import { parseCriteriaFallback } from "../filters";
import { personFirstName } from "../format";
import { sourceLabel } from "../labels";
import { scoreByRules } from "../score";
import type { DraftInput, InsightInput, LlmProvider, Marked } from "./types";

const LABEL = "规则引擎";

function marked<T extends object>(value: T, notice: string | null = null): Marked<T> {
  return { ...value, mode: "fallback", providerLabel: LABEL, notice };
}

export const fallbackProvider: LlmProvider = {
  id: "rules",
  label: LABEL,
  mode: "fallback",
  async parseCriteria(text) {
    const parsed = parseCriteriaFallback(text);
    return marked(parsed);
  },
  async scoreLead(input) {
    return marked(scoreByRules(input));
  },
  async draftOutreach(input) {
    return marked(writeDraft(input));
  },
  async analyze(input) {
    return marked({ paragraphs: writeInsight(input) });
  },
};

export function fallbackNotice(reason: "rejected" | "busy" | "failed"): string {
  if (reason === "rejected") return "模型密钥被拒绝，已改用规则引擎。";
  if (reason === "busy") return "模型繁忙，已改用规则引擎。";
  return "模型调用失败，已改用规则引擎。";
}

export function withFallback<T extends object>(value: T, notice: string): Marked<T> {
  return marked(value, notice);
}

function writeDraft(input: DraftInput) {
  const first = personFirstName(input.personName);
  const place = [input.city, input.state].filter(Boolean).join(", ") || "the US";
  const units = input.unitCount == null ? "multiple locations" : `${input.unitCount} locations`;
  const brand = input.brand || input.industry || "restaurant";
  const extra = input.angle.trim();
  const pitch = pitchFor(input.offer, input.language);
  if (input.language === "zh") {
    const subject = `${input.companyName} 在 ${input.state || "美国"} 的门店`;
    const body = [
      `${input.personName}，你好：`,
      "",
      `写这封信是因为工作区里的记录显示，${input.companyName} 在 ${place} 经营 ${brand}，规模大约是 ${input.unitCount == null ? "多店" : `${input.unitCount} 家`}。`,
      pitch,
      extra ? `这次想具体了解：${extra}。` : "",
      "如果方便，想约 20 分钟看看这件事是否相关。",
      "",
      input.senderName || "获客同事",
    ].filter((line) => line !== "").join("\n");
    return {
      subject,
      body,
      angle: angleLine(input),
    };
  }
  const subject = `${brand} locations in ${input.state || "the US"}`;
  const body = [
    `Hi ${first},`,
    "",
    `I am writing because our working notes list ${input.companyName} as a ${brand} operator with ${units}, based in ${place}.`,
    pitch,
    extra ? `One specific point: ${extra}.` : "",
    "Would a 20-minute call be a reasonable way to see if this is relevant?",
    "",
    input.senderName || "A colleague",
  ].filter((line) => line !== "").join("\n");
  return { subject, body, angle: angleLine(input) };
}

function pitchFor(offer: string, language: DraftInput["language"]): string {
  const trimmed = offer.trim();
  if (language === "en" && (trimmed === "" || trimmed === DEFAULT_OFFER)) return DEFAULT_OFFER_EN;
  return trimmed || (language === "en" ? DEFAULT_OFFER_EN : DEFAULT_OFFER);
}

function angleLine(input: DraftInput): string {
  const base = input.sample
    ? "规则草稿：只使用了示例记录上的职位、品牌、城市和门店数。示例人物不是真人。"
    : "规则草稿：只使用了线索上已有的职位、品牌、城市和门店数，没有编造营收、新闻或联系方式。";
  return base;
}

function writeInsight(input: InsightInput): string[] {
  const paragraphs: string[] = [];
  paragraphs.push(
    input.sampleCount
      ? `当前 ${input.total} 条线索里有 ${input.sampleCount} 条虚构示例。示例上的转化只能用来熟悉产品，不能当成市场结论。`
      : `当前共 ${input.total} 条线索，没有混入虚构示例。`,
  );
  if (!input.total) {
    paragraphs.push("线索库还是空的。可以先搜索示例库，或导入自己的 CSV。");
  } else {
    const fullest = [...input.funnel].sort((a, b) => b.count - a.count)[0];
    if (fullest && fullest.count) {
      paragraphs.push(`存量最多的状态是「${fullest.label}」，有 ${fullest.count} 条。`);
    }
    const owner = [...input.byOwner].filter((item) => item.total > 0).sort((a, b) => b.won / b.total - a.won / a.total)[0];
    if (owner) {
      const rate = Math.round((owner.won / owner.total) * 100);
      paragraphs.push(`${owner.name} 名下 ${owner.total} 条线索，其中赢单 ${owner.won} 条（占该负责人线索的 ${rate}%）。`);
    }
    const source = [...input.bySource].sort((a, b) => b.total - a.total)[0];
    if (source) paragraphs.push(`数量最多的来源是「${sourceLabel(source.source)}」，共 ${source.total} 条，其中赢单 ${source.won} 条。`);
    if (input.highScoreNew) {
      paragraphs.push(`有 ${input.highScoreNew} 条规则评分不低于 70、且仍是新线索，适合先写草稿。`);
    }
  }
  paragraphs.push("本段由规则引擎根据当前账本数字写成，不是大模型的判断。");
  return paragraphs;
}
