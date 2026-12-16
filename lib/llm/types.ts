import type { Filters, ParseOutput } from "../filters";
import type { RubricScore, ScoreInput } from "../score";

export type LlmMode = "live" | "fallback";
export type LlmVendor = "xai" | "openai";

export function isVendor(value: string): value is LlmVendor {
  return value === "xai" || value === "openai";
}

export type Marked<T> = T & {
  mode: LlmMode;
  providerLabel: string;
  notice: string | null;
};

export type DraftInput = {
  personName: string;
  title: string;
  companyName: string;
  brand: string;
  industry: string;
  city: string;
  state: string;
  unitCount: number | null;
  sample: boolean;
  offer: string;
  senderName: string;
  language: "zh" | "en";
  angle: string;
};

export type DraftOutput = {
  subject: string;
  body: string;
  angle: string;
};

export type InsightInput = {
  total: number;
  sampleCount: number;
  funnel: { status: string; label: string; count: number }[];
  byOwner: { name: string; total: number; won: number }[];
  bySource: { source: string; total: number; won: number }[];
  highScoreNew: number;
};

export type InsightOutput = {
  paragraphs: string[];
};

export interface LlmProvider {
  readonly id: string;
  readonly label: string;
  readonly mode: LlmMode;
  parseCriteria(text: string): Promise<Marked<ParseOutput>>;
  scoreLead(input: ScoreInput): Promise<Marked<RubricScore>>;
  draftOutreach(input: DraftInput): Promise<Marked<DraftOutput>>;
  analyze(input: InsightInput): Promise<Marked<InsightOutput>>;
}

export type { Filters };
