import { normalizeStateList } from "./geo";
import { clampText, splitList } from "./format";

export type Icp = {
  name: string;
  summary: string;
  industries: string[];
  states: string[];
  titles: string[];
  minUnits: number | null;
  keywords: string[];
};

export const DEFAULT_OFFER =
  "为中国餐饮连锁品牌、厨房自动化设备厂商和供应商对接美国多店运营商，安排首次交流。";

export const DEFAULT_OFFER_EN =
  "We introduce Chinese restaurant brands, kitchen automation, and suppliers to multi-unit operators in the United States.";

export const DEFAULT_ICP: Icp = {
  name: "美国餐饮连锁加盟商",
  summary: "美国餐饮连锁品牌的多店加盟商、加盟公司负责人与连锁业主。画像可以改成任何行业。",
  industries: ["快餐", "餐饮", "咖啡", "休闲快餐"],
  states: [],
  titles: ["Owner", "Franchisee", "CEO", "President", "Multi-Unit", "老板", "加盟商"],
  minUnits: 5,
  keywords: ["franchise", "multi-unit", "加盟"],
};

export function normalizeIcp(value: unknown): Icp {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const minRaw = source.minUnits;
  let minUnits: number | null = DEFAULT_ICP.minUnits;
  if (minRaw == null || minRaw === "") minUnits = null;
  else {
    const parsed = typeof minRaw === "number" ? minRaw : Number(minRaw);
    minUnits = Number.isFinite(parsed) ? Math.max(0, Math.min(100000, Math.trunc(parsed))) : null;
  }
  const industries = arrayOf(source.industries, DEFAULT_ICP.industries);
  const titles = arrayOf(source.titles, DEFAULT_ICP.titles);
  const keywords = arrayOf(source.keywords, DEFAULT_ICP.keywords);
  const stateTokens = arrayOf(source.states, []);
  const states = normalizeStateList(stateTokens);
  return {
    name: clampText(typeof source.name === "string" ? source.name : DEFAULT_ICP.name, 40) || DEFAULT_ICP.name,
    summary: clampText(typeof source.summary === "string" ? source.summary : DEFAULT_ICP.summary, 300),
    industries,
    states: states.states,
    titles,
    minUnits,
    keywords,
  };
}

export function icpFromForm(input: {
  name?: string;
  summary?: string;
  industries?: string;
  states?: string;
  titles?: string;
  minUnits?: string;
  keywords?: string;
}): { icp: Icp; error: string | null } {
  const stateCheck = normalizeStateList(splitList(input.states ?? "", 20));
  if (stateCheck.unknown.length) {
    return { icp: DEFAULT_ICP, error: `无法识别这些地区：${stateCheck.unknown.join("、")}。可以填州名、二字码，或留空表示全美。` };
  }
  const minText = (input.minUnits ?? "").trim();
  let minUnits: number | null = null;
  if (minText) {
    const parsed = Number(minText);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100000) {
      return { icp: DEFAULT_ICP, error: "最少门店数需要是 0 到 100000 之间的数字，或留空。" };
    }
    minUnits = Math.trunc(parsed);
  }
  return {
    error: null,
    icp: {
      name: clampText(input.name ?? "", 40) || DEFAULT_ICP.name,
      summary: clampText(input.summary ?? "", 300),
      industries: splitList(input.industries ?? ""),
      states: stateCheck.states,
      titles: splitList(input.titles ?? ""),
      minUnits,
      keywords: splitList(input.keywords ?? ""),
    },
  };
}

function arrayOf(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  const items = value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean);
  return items.length ? items.slice(0, 12) : fallback;
}
