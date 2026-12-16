import { matchPlaces } from "./geo";
import { clampText } from "./format";

export type Filters = {
  industries: string[];
  states: string[];
  cities: string[];
  minUnits: number | null;
  maxUnits: number | null;
  titles: string[];
  keywords: string[];
};

export const EMPTY_FILTERS: Filters = {
  industries: [],
  states: [],
  cities: [],
  minUnits: null,
  maxUnits: null,
  titles: [],
  keywords: [],
};

type IndustryRule = { re: RegExp; industries: string[]; keywords?: string[] };

const INDUSTRY_RULES: IndustryRule[] = [
  { re: /餐饮设备|厨房设备|设备商|equipment/i, industries: ["餐饮设备"], keywords: ["设备"] },
  { re: /酒店|hotel/i, industries: ["酒店"] },
  { re: /独立餐厅|独立店|diner/i, industries: ["独立餐厅"] },
  { re: /汉堡|burger/i, industries: ["快餐"], keywords: ["汉堡"] },
  { re: /快餐|qsr|fast food/i, industries: ["快餐"] },
  { re: /咖啡|coffee/i, industries: ["咖啡"] },
  { re: /披萨|比萨|pizza/i, industries: ["披萨"] },
  { re: /炸鸡|鸡翅|chicken|wingstop|wings?\b/i, industries: ["炸鸡"] },
  { re: /三明治|sandwich|subs?\b/i, industries: ["三明治"] },
  { re: /早餐|breakfast/i, industries: ["早餐"] },
  { re: /墨西哥|taco|mexican/i, industries: ["墨西哥餐"] },
  { re: /休闲快餐|fast casual/i, industries: ["休闲快餐"] },
  { re: /餐饮|餐厅|restaurant/i, industries: ["餐饮"] },
];

const TITLE_RULES: { re: RegExp; titles: string[] }[] = [
  { re: /加盟商|franchisee/i, titles: ["Franchisee", "加盟商"] },
  { re: /老板|业主|\bowner\b/i, titles: ["Owner", "老板", "CEO", "President", "Franchisee"] },
  { re: /首席执行官|\bceo\b/i, titles: ["CEO"] },
  { re: /总裁|\bpresident\b/i, titles: ["President"] },
  { re: /多店运营商|多店|multi-?unit/i, titles: ["Multi-Unit"] },
  { re: /运营副总|vp operations|运营总监|\boperations\b/i, titles: ["Operations"] },
  { re: /发展总监|development/i, titles: ["Development"] },
  { re: /采购|purchasing/i, titles: ["Purchasing"] },
];

const BRANDS = [
  "Taco Bell",
  "McDonald's",
  "McDonalds",
  "Dunkin",
  "Pizza Hut",
  "Wingstop",
  "Wendy's",
  "Wendys",
  "Scooter's",
  "Jersey Mike",
  "Popeyes",
  "Burger King",
  "IHOP",
  "Chili's",
  "Chilis",
  "Qdoba",
  "Tropical Smoothie",
  "Arby's",
  "Arbys",
  "Firehouse",
  "Domino's",
  "Dominos",
];

export type ParseOutput = {
  filters: Filters;
  summary: string;
};

export function parseCriteriaFallback(text: string): ParseOutput {
  const source = clampText(text, 1000);
  const filters = emptyFilters();
  const specificIndustry = INDUSTRY_RULES.slice(0, -1).some((rule) => rule.re.test(source));
  for (const rule of INDUSTRY_RULES) {
    if (!rule.re.test(source)) continue;
    if (rule.industries[0] === "餐饮" && specificIndustry) continue;
    pushUnique(filters.industries, rule.industries);
    pushUnique(filters.keywords, rule.keywords ?? []);
  }
  for (const rule of TITLE_RULES) {
    if (rule.re.test(source)) pushUnique(filters.titles, rule.titles);
  }
  for (const brand of BRANDS) {
    if (source.toLowerCase().includes(brand.toLowerCase())) pushUnique(filters.keywords, [brand]);
  }
  const places = matchPlaces(source);
  pushUnique(filters.states, places.states);
  pushUnique(filters.cities, places.cities);
  applyUnitHints(source, filters);
  filters.keywords = filters.keywords.slice(0, 12);
  return { filters, summary: summarizeFilters(filters, "【规则引擎】") };
}

export function summarizeFilters(filters: Filters, prefix = ""): string {
  const parts: string[] = [];
  if (filters.industries.length) parts.push(`行业 ${filters.industries.join("、")}`);
  const places = [...filters.cities, ...filters.states];
  if (places.length) parts.push(`地区 ${places.join("、")}`);
  if (filters.minUnits != null || filters.maxUnits != null) {
    parts.push(`门店 ${filters.minUnits ?? "不限"}–${filters.maxUnits ?? "不限"}`);
  }
  if (filters.titles.length) parts.push(`职位 ${filters.titles.join("、")}`);
  if (filters.keywords.length) parts.push(`关键词 ${filters.keywords.join("、")}`);
  const body = parts.length ? `已解析为：${parts.join("；")}。` : "没有解析出明确条件，将显示全部可见线索。";
  return `${prefix}${body}`;
}

export function sanitizeFilters(value: unknown): Filters {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    industries: stringList(source.industries),
    states: stringList(source.states).map((item) => item.toUpperCase()).filter((item) => /^[A-Z]{2}$/.test(item)).slice(0, 12),
    cities: stringList(source.cities),
    minUnits: unitBound(source.minUnits),
    maxUnits: unitBound(source.maxUnits),
    titles: stringList(source.titles),
    keywords: stringList(source.keywords),
  };
}

export function filtersAreEmpty(filters: Filters): boolean {
  return (
    filters.industries.length === 0 &&
    filters.states.length === 0 &&
    filters.cities.length === 0 &&
    filters.titles.length === 0 &&
    filters.keywords.length === 0 &&
    filters.minUnits == null &&
    filters.maxUnits == null
  );
}

function applyUnitHints(text: string, filters: Filters) {
  const range = text.match(/(\d{1,6})\s*[-~到至]\s*(\d{1,6})\s*(?:家|个门店|units|stores|locations)/i);
  if (range) {
    filters.minUnits = Number(range[1]);
    filters.maxUnits = Number(range[2]);
    if (filters.minUnits > filters.maxUnits) {
      const swap = filters.minUnits;
      filters.minUnits = filters.maxUnits;
      filters.maxUnits = swap;
    }
    return;
  }
  const atLeast = text.match(/(\d{1,6})\s*家以上|(\d{1,6})\s*\+\s*(?:units|stores|locations)|(?:超过|至少|多于|不少于|more than|at least|over)\s*(\d{1,6})/i);
  if (atLeast) {
    filters.minUnits = Number(atLeast[1] || atLeast[2] || atLeast[3]);
    return;
  }
  const atMost = text.match(/(\d{1,6})\s*家以下|(?:少于|不超过|不到|under|fewer than|at most)\s*(\d{1,6})/i);
  if (atMost) {
    filters.maxUnits = Number(atMost[1] || atMost[2]);
    return;
  }
  if (/单店|独立店|one unit|single unit|single-unit/i.test(text)) {
    filters.maxUnits = 1;
    return;
  }
  if (/多店|multi-?unit|连锁/i.test(text)) filters.minUnits = 5;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 40) continue;
    seen.add(trimmed);
    if (seen.size >= 12) break;
  }
  return [...seen];
}

function unitBound(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 100000) return null;
  return Math.trunc(number);
}

function pushUnique(target: string[], values: string[]) {
  for (const value of values) {
    if (!target.includes(value)) target.push(value);
  }
}

function emptyFilters(): Filters {
  return {
    industries: [],
    states: [],
    cities: [],
    minUnits: null,
    maxUnits: null,
    titles: [],
    keywords: [],
  };
}
