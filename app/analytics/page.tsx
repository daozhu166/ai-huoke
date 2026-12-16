import Link from "next/link";
import { InsightCard } from "@/components/InsightCard";
import { PageHeader } from "@/components/PageHeader";
import { shanghaiStamp } from "@/lib/format";
import { canWrite } from "@/lib/labels";
import { fallbackProvider } from "@/lib/llm/fallback";
import { loadSession } from "@/lib/session";
import { insightFacts, loadAnalytics } from "@/lib/stats";
import type { RateRow } from "@/lib/records";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const session = await loadSession();
  if (session.kind !== "ready") return null;
  const analytics = await loadAnalytics(session.workspace.id);
  const stored = session.workspace.insightText;
  const storedMode = session.workspace.insightMode;
  const fresh = stored && storedMode ? null : await fallbackProvider.analyze(insightFacts(analytics));
  const paragraphs = stored && storedMode ? stored.split(/\n\n/).filter(Boolean) : fresh?.paragraphs ?? [];
  const mode = stored && storedMode ? storedMode : "fallback";
  const max = Math.max(1, ...analytics.days.map((day) => day.count), ...analytics.funnel.map((item) => item.count));

  return (
    <>
      <PageHeader
        kicker="分析"
        title="看漏斗，不编故事"
        lede="转化率是各状态占全部线索的比例，不是同一批人的队列转化。示例数据上的比例不能当成市场结论。"
      />
      <section className="metrics">
        <article className="metric"><div className="metric-value">{analytics.rates.started}%</div><div className="metric-label">已离开新线索</div></article>
        <article className="metric"><div className="metric-value">{analytics.rates.replied}%</div><div className="metric-label">已回复及之后</div></article>
        <article className="metric"><div className="metric-value">{analytics.rates.meeting}%</div><div className="metric-label">约见及赢单</div></article>
        <article className="metric"><div className="metric-value">{analytics.rates.won}%</div><div className="metric-label">赢单占全部</div></article>
      </section>
      <div className="split">
        <section className="panel">
          <h2>状态存量</h2>
          {analytics.funnel.map((item) => (
            <div className="funnel-row" key={item.status}>
              <span>{item.label}</span>
              <div className="funnel-track"><div className="funnel-fill" style={{ width: `${(item.count / Math.max(1, ...analytics.funnel.map((row) => row.count))) * 100}%` }} /></div>
              <strong>{item.count}</strong>
            </div>
          ))}
        </section>
        <section className="panel">
          <h2>近 14 天动态</h2>
          <div className="bars">
            {analytics.days.map((day) => <div key={day.day} className="bar" style={{ height: `${Math.max(4, (day.count / max) * 100)}%` }} title={`${day.day} ${day.count}`} />)}
          </div>
          <div className="bar-labels">
            {analytics.days.map((day) => <span key={day.day}>{day.day}</span>)}
          </div>
        </section>
      </div>
      <div className="split" style={{ marginTop: 12 }}>
        <RateTable title="按来源" rows={analytics.bySource} />
        <RateTable title="按负责人" rows={analytics.byOwner} />
      </div>
      <div style={{ marginTop: 12 }}>
        <InsightCard
          paragraphs={paragraphs}
          mode={mode}
          label={stored && storedMode ? session.workspace.insightProvider : "规则引擎"}
          at={stored && storedMode && session.workspace.insightAt ? shanghaiStamp(session.workspace.insightAt) : null}
          canWrite={canWrite(session.workspace.role)}
        />
      </div>
      {analytics.highScoreNew.length ? (
        <section className="panel" style={{ marginTop: 12 }}>
          <h2>评分不低于 70 的新线索</h2>
          {analytics.highScoreNew.map((item) => <p key={item.id}><Link href={`/leads/${item.id}`}>{item.personName}</Link> · {item.companyName} · {item.score}</p>)}
        </section>
      ) : null}
    </>
  );
}

function RateTable({ title, rows }: { title: string; rows: RateRow[] }) {
  return (
    <section className="panel table-wrap">
      <h2>{title}</h2>
      <table>
        <thead>
          <tr><th></th><th>全部</th><th>已跟进</th><th>已回复+</th><th>约见+</th><th>赢单</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td>{row.label}</td>
              <td>{row.total}</td>
              <td>{row.started}</td>
              <td>{row.replied}</td>
              <td>{row.meeting}</td>
              <td>{row.won}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
