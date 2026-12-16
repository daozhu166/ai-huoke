import type { Icp } from "./icp";

export type ScoreInput = {
  industry: string;
  state: string;
  country: string;
  unitCount: number | null;
  title: string;
  brand: string;
  keywords: string;
  description: string;
  sample: boolean;
  icp: Icp;
};

export type RubricScore = {
  score: number;
  signals: string[];
  explanation: string;
};

const BLOCKED = ["设备", "酒店", "软件", "制造", "贸易", "供应"];

export function scoreByRules(input: ScoreInput): RubricScore {
  const signals: string[] = [];
  let score = 0;
  const industry = input.industry || "";
  const blocked = BLOCKED.some((word) => industry.includes(word));
  const blob = `${industry} ${input.keywords} ${input.brand} ${input.title} ${input.description}`.toLowerCase();

  if (blocked) {
    signals.push(`行业「${industry || "未填"}」不像餐饮运营商（-28）`);
    score -= 28;
  } else if (industryHits(industry, input.icp.industries)) {
    signals.push(`行业「${industry}」与画像相符（+22）`);
    score += 22;
  } else if (/餐|咖啡|汉堡|披萨|鸡/.test(industry)) {
    signals.push(`行业「${industry}」接近餐饮，但没有命中画像里的行业词（+8）`);
    score += 8;
  } else if (industry) {
    signals.push(`行业「${industry}」与当前画像不明显相符（+0）`);
  }

  const titleScore = titlePoints(input.title, input.icp.titles);
  score += titleScore.points;
  if (titleScore.line) signals.push(titleScore.line);

  if (!blocked && input.icp.minUnits != null && input.unitCount != null && input.unitCount >= input.icp.minUnits) {
    signals.push(`门店数 ${input.unitCount}，达到画像下限 ${input.icp.minUnits}（+22）`);
    score += 22;
  } else if (!blocked && input.icp.minUnits != null && input.unitCount != null) {
    signals.push(`门店数 ${input.unitCount}，低于画像下限 ${input.icp.minUnits}（+0）`);
  } else if (!blocked && input.unitCount != null && input.unitCount >= 5) {
    signals.push(`门店数 ${input.unitCount}，属于多店规模（+14）`);
    score += 14;
  } else if (input.unitCount === 1) {
    signals.push("只有 1 家门店（+0）");
  }

  const wantedStates = input.icp.states.map((item) => item.toUpperCase());
  if (wantedStates.length) {
    if (wantedStates.includes(input.state.toUpperCase())) {
      signals.push(`所在州 ${input.state} 在画像地区内（+20）`);
      score += 20;
    } else if (input.state) {
      signals.push(`所在州 ${input.state} 不在画像地区内（+0）`);
    }
  } else if ((input.country || "US").toUpperCase() === "US") {
    signals.push("位于美国，画像没有限定州（+8）");
    score += 8;
  }

  const keys = blocked
    ? []
    : input.icp.keywords.map((item) => item.toLowerCase()).filter((item) => item && blob.includes(item));
  if (keys.length) {
    const bonus = Math.min(12, keys.length * 4);
    signals.push(`命中关键词 ${keys.slice(0, 3).join("、")}（+${bonus}）`);
    score += bonus;
  }

  if (input.brand && !blocked) {
    signals.push(`记录里写明经营品牌 ${input.brand}（+6）`);
    score += 6;
  }

  score = Math.max(0, Math.min(100, score));
  const lines = [
    "规则评估（不是大模型）：",
    ...signals.map((line) => `- ${line}`),
    `合计 ${score} 分。`,
    input.sample
      ? "这是虚构示例上的匹配度，不是对真人的判断，也没有补全联系方式。"
      : "分数只根据线索上已有的字段和当前画像计算，没有查询外部数据库，也没有编造邮箱或电话。",
  ];
  return { score, signals, explanation: lines.join("\n") };
}

function industryHits(industry: string, wanted: string[]): boolean {
  if (!industry || !wanted.length) return false;
  const lower = industry.toLowerCase();
  return wanted.some((item) => {
    const token = item.trim().toLowerCase();
    return token.length > 0 && lower.includes(token);
  });
}

function titlePoints(title: string, wanted: string[]): { points: number; line: string } {
  const lower = title.toLowerCase();
  const decision = /owner|franchisee|ceo|president|founder|老板|业主|加盟/.test(lower);
  const operator = /operator|director|vp|vice|运营|总监|development|采购|purchasing/.test(lower);
  const wantedHit = wanted.some((item) => item.trim() && lower.includes(item.trim().toLowerCase()));
  if (decision || wantedHit) {
    return { points: 24, line: `职位「${title || "未填"}」像决策人或命中画像职位（+24）` };
  }
  if (operator) return { points: 14, line: `职位「${title}」更偏运营或职能（+14）` };
  if (title) return { points: 0, line: `职位「${title}」与决策人画像不明显相符（+0）` };
  return { points: 0, line: "" };
}
