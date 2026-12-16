import Link from "next/link";
import { InsightCard } from "@/components/InsightCard";
import { PageHeader } from "@/components/PageHeader";
import { fallbackProvider } from "@/lib/llm/fallback";
import { shanghaiStamp } from "@/lib/format";
import { canWrite } from "@/lib/labels";
import { listTasks, recentActivities } from "@/lib/pipeline";
import { loadSession } from "@/lib/session";
import { insightFacts, loadAnalytics } from "@/lib/stats";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await loadSession();
  if (session.kind !== "ready") return null;
  const analytics = await loadAnalytics(session.workspace.id);
  const openTasks = (await listTasks(session.workspace.id)).filter((task) => task.status === "open");
  const tasks = openTasks.slice(0, 6);
  const activities = await recentActivities(session.workspace.id);
  const stored = session.workspace.insightText;
  const storedMode = session.workspace.insightMode;
  const fresh = stored && storedMode ? null : await fallbackProvider.analyze(insightFacts(analytics));
  const paragraphs = stored && storedMode ? stored.split(/\n\n/).filter(Boolean) : fresh?.paragraphs ?? [];
  const mode = stored && storedMode ? storedMode : "fallback";
  const meeting = analytics.funnel.find((item) => item.status === "meeting")?.count ?? 0;
  const won = analytics.funnel.find((item) => item.status === "won")?.count ?? 0;
  const max = Math.max(1, ...analytics.funnel.map((item) => item.count));

  return (
    <>
      <PageHeader
        kicker={session.workspace.icp.name}
        title={`你好，${session.viewer.name || "同事"}`}
        lede="从一句话找到客户，放进同一条管道里跟进。当前画像可以在「团队」里改成任何行业。"
      />
      <section className="metrics">
        <article className="metric"><div className="metric-value">{analytics.total}</div><div className="metric-label">线索</div></article>
        <article className="metric"><div className="metric-value">{openTasks.length}</div><div className="metric-label">未完成跟进</div></article>
        <article className="metric"><div className="metric-value">{meeting}</div><div className="metric-label">约见</div></article>
        <article className="metric"><div className="metric-value">{won}</div><div className="metric-label">赢单</div></article>
      </section>
      <div className="split">
        <section className="panel">
          <h2>漏斗存量</h2>
          {analytics.funnel.map((item) => (
            <div className="funnel-row" key={item.status}>
              <span>{item.label}</span>
              <div className="funnel-track"><div className="funnel-fill" style={{ width: `${(item.count / max) * 100}%` }} /></div>
              <strong>{item.count}</strong>
            </div>
          ))}
          <p className="small muted">这是当前状态的存量，不是同一批线索的历史转化。</p>
        </section>
        <InsightCard
          paragraphs={paragraphs}
          mode={mode}
          label={stored && storedMode ? session.workspace.insightProvider : "规则引擎"}
          at={stored && storedMode && session.workspace.insightAt ? shanghaiStamp(session.workspace.insightAt) : null}
          canWrite={canWrite(session.workspace.role)}
        />
      </div>
      <div className="split" style={{ marginTop: 12 }}>
        <section className="panel">
          <h2>待办</h2>
          {tasks.length === 0 ? <p className="empty">没有未完成的跟进。</p> : tasks.map((task) => (
            <article key={task.id} className={task.overdue ? "task overdue" : "task"}>
              <strong>{task.title}</strong>
              <p className="small">{task.assigneeName} · {task.dueOn || "无到期日"} {task.leadId ? <Link href={`/leads/${task.leadId}`}> · {task.leadName}</Link> : null}</p>
            </article>
          ))}
          <p><Link href="/tasks">全部跟进</Link></p>
        </section>
        <section className="panel">
          <h2>最近动态</h2>
          <ul className="timeline">
            {activities.map((item) => <li key={item.id}><span className="small muted">{item.when}</span><div>{item.summary}</div></li>)}
          </ul>
          {analytics.highScoreNew.length ? (
            <>
              <h2 className="section-gap">高分新线索</h2>
              {analytics.highScoreNew.map((item) => (
                <p key={item.id}><Link href={`/leads/${item.id}`}>{item.personName}</Link> · {item.companyName} · {item.score}</p>
              ))}
            </>
          ) : null}
        </section>
      </div>
    </>
  );
}
