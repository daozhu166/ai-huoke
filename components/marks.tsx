import { sourceLabel, statusLabel } from "@/lib/labels";
import type { LlmMode } from "@/lib/llm/types";

export function OutputMark({ mode, label, notice }: { mode: LlmMode | null; label?: string | null; notice?: string | null }) {
  if (!mode) return null;
  const live = mode === "live";
  const name = label && label !== "规则引擎" ? label : "";
  return (
    <p className={live ? "mark live" : "mark fallback"}>
      <strong>{live ? "大模型输出" : "规则引擎输出"}</strong>
      <span>{live ? (name ? `由 ${name} 生成` : "来自已配置的模型") : "不是大模型生成"}</span>
      {notice ? <span>{notice}</span> : null}
    </p>
  );
}

export function SampleTag() {
  return <span className="badge sample">虚构示例</span>;
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge status status-${status}`}>{statusLabel(status)}</span>;
}

export function SourceBadge({ source }: { source: string }) {
  return <span className="badge">{sourceLabel(source)}</span>;
}

export function ScorePill({ score }: { score: number | null }) {
  const tone = score == null ? "" : score >= 75 ? "high" : score >= 45 ? "mid" : "low";
  return <span className={`score ${tone}`}>{score == null ? "—" : score}</span>;
}
