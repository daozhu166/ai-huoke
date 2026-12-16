import type { LeadStatus, Role } from "./labels";
import type { Filters } from "./filters";
import type { Icp } from "./icp";
import type { LlmMode, LlmVendor } from "./llm/types";

export type MemberRecord = {
  id: string;
  name: string;
  email: string;
  role: Role;
  sample: boolean;
};

export type WorkspaceView = {
  id: string;
  name: string;
  offer: string;
  icp: Icp;
  llmVendor: LlmVendor;
  llmBaseUrl: string;
  llmModel: string;
  llmKeySaved: boolean;
  llmKeyHint: string;
  role: Role;
  insightText: string | null;
  insightMode: LlmMode | null;
  insightAt: string | null;
};

export type SearchHit = {
  personId: string;
  personName: string;
  title: string;
  email: string;
  phone: string;
  sample: boolean;
  companyId: string;
  companyName: string;
  industry: string;
  city: string;
  state: string;
  country: string;
  unitCount: number | null;
  brand: string;
  description: string;
  ruleScore: number;
  leadId: string | null;
  leadStatus: LeadStatus | null;
};

export type SavedSearch = {
  id: string;
  name: string;
  criteriaText: string;
  filters: Filters;
  createdAt: string;
};

export type LeadCard = {
  id: string;
  personName: string;
  title: string;
  companyName: string;
  industry: string;
  city: string;
  state: string;
  unitCount: number | null;
  brand: string;
  sample: boolean;
  status: LeadStatus;
  ownerId: string | null;
  ownerName: string;
  source: string;
  score: number | null;
  scoreMode: LlmMode | null;
  updatedAt: string;
};

export type NoteItem = { id: string; body: string; author: string; when: string };
export type TaskItem = {
  id: string;
  title: string;
  dueOn: string | null;
  overdue: boolean;
  status: "open" | "done";
  assigneeId: string | null;
  assigneeName: string;
  leadId: string | null;
  leadName: string;
  when: string;
};
export type ActivityItem = { id: string; summary: string; when: string; kind: string };
export type DraftItem = {
  id: string;
  subject: string;
  body: string;
  language: string;
  mode: LlmMode;
  angle: string;
  author: string;
  when: string;
};

export type LeadDetail = LeadCard & {
  email: string;
  phone: string;
  country: string;
  description: string;
  scoreExplanation: string;
  scoreSignals: string[];
  personId: string;
  companyId: string;
  notes: NoteItem[];
  tasks: TaskItem[];
  activities: ActivityItem[];
  drafts: DraftItem[];
};

export type FunnelRow = { status: LeadStatus; label: string; count: number };
export type RateRow = { key: string; label: string; total: number; started: number; replied: number; meeting: number; won: number };
export type DayRow = { day: string; count: number };

export type Analytics = {
  total: number;
  sampleCount: number;
  funnel: FunnelRow[];
  rates: { started: number; replied: number; meeting: number; won: number };
  bySource: RateRow[];
  byOwner: RateRow[];
  days: DayRow[];
  highScoreNew: { id: string; personName: string; companyName: string; score: number }[];
};
