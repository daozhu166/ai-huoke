"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { LlmMode } from "@/lib/llm/types";
import { send } from "./client";
import { OutputMark } from "./marks";

export function InsightCard({
  paragraphs,
  mode,
  label,
  at,
  canWrite,
}: {
  paragraphs: string[];
  mode: LlmMode;
  label: string;
  at: string | null;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setPending(true);
    setError(null);
    try {
      await send("/api/insights", "POST");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "没有生成");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="panel">
      <div className="actions">
        <h2>结果分析</h2>
        {canWrite ? <button className="btn tiny" type="button" disabled={pending} onClick={refresh}>按当前数字重新生成</button> : null}
      </div>
      <OutputMark mode={mode} label={label} />
      <ul>
        {paragraphs.map((item) => <li key={item}>{item}</li>)}
      </ul>
      <p className="small muted">{at ? `这版保存在 ${at}。数字变化后可重新生成。` : "这版按当前账本即时计算，还没有另外保存。"}</p>
      {error ? <p className="error">{error}</p> : null}
    </section>
  );
}
