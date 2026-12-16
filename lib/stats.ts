import "server-only";
import { sql } from "./db";
import { asInt, asStr, shanghaiToday } from "./format";
import { STATUSES, sourceLabel, statusLabel, type LeadStatus } from "./labels";
import type { Analytics, DayRow, FunnelRow, RateRow } from "./records";

export async function loadAnalytics(workspaceId: string): Promise<Analytics> {
  const totals = await sql<Record<string, unknown>>(
    `select count(*)::int as total,
            count(*) filter (where p.is_sample or c.is_sample)::int as sample_count
     from leads l
     join people p on p.id = l.person_id
     join companies c on c.id = l.company_id
     where l.workspace_id = $1`,
    [workspaceId],
  );
  const statusRows = await sql<Record<string, unknown>>(
    `select status, count(*)::int as n from leads where workspace_id = $1 group by status`,
    [workspaceId],
  );
  const counts = new Map<string, number>();
  for (const row of statusRows) counts.set(asStr(row.status), asInt(row.n) ?? 0);
  const funnel: FunnelRow[] = STATUSES.map((status) => ({
    status,
    label: statusLabel(status),
    count: counts.get(status) ?? 0,
  }));
  const total = asInt(totals[0]?.total) ?? 0;
  const progressed = (statuses: LeadStatus[]) => statuses.reduce((sum, status) => sum + (counts.get(status) ?? 0), 0);
  const bySource = await rateRows(
    `select source as key, count(*)::int as total,
            count(*) filter (where status <> 'new')::int as started,
            count(*) filter (where status in ('replied','meeting','won'))::int as replied,
            count(*) filter (where status in ('meeting','won'))::int as meeting,
            count(*) filter (where status = 'won')::int as won
     from leads where workspace_id = $1 group by source order by total desc`,
    workspaceId,
    (key) => sourceLabel(key),
  );
  const byOwner = await rateRows(
    `select coalesce(p.display_name, '未分配') as key, count(*)::int as total,
            count(*) filter (where l.status <> 'new')::int as started,
            count(*) filter (where l.status in ('replied','meeting','won'))::int as replied,
            count(*) filter (where l.status in ('meeting','won'))::int as meeting,
            count(*) filter (where l.status = 'won')::int as won
     from leads l left join profiles p on p.id = l.owner_id
     where l.workspace_id = $1
     group by p.display_name
     order by total desc`,
    workspaceId,
    (key) => key,
  );
  const dayRows = await sql<Record<string, unknown>>(
    `select to_char((created_at at time zone 'Asia/Shanghai')::date, 'YYYY-MM-DD') as day, count(*)::int as n
     from activities
     where workspace_id = $1 and created_at >= now() - interval '14 days'
     group by 1`,
    [workspaceId],
  );
  const dayMap = new Map(dayRows.map((row) => [asStr(row.day), asInt(row.n) ?? 0]));
  const days: DayRow[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const day = shanghaiToday(-offset);
    days.push({ day: day.slice(5), count: dayMap.get(day) ?? 0 });
  }
  const highRows = await sql<Record<string, unknown>>(
    `select l.id, p.name as person_name, c.name as company_name, l.score
     from leads l
     join people p on p.id = l.person_id
     join companies c on c.id = l.company_id
     where l.workspace_id = $1 and l.status = 'new' and l.score >= 70
     order by l.score desc limit 5`,
    [workspaceId],
  );
  return {
    total,
    sampleCount: asInt(totals[0]?.sample_count) ?? 0,
    funnel,
    rates: {
      started: percent(progressed(["contacted", "replied", "meeting", "won", "lost"]), total),
      replied: percent(progressed(["replied", "meeting", "won"]), total),
      meeting: percent(progressed(["meeting", "won"]), total),
      won: percent(counts.get("won") ?? 0, total),
    },
    bySource,
    byOwner,
    days,
    highScoreNew: highRows.map((row) => ({
      id: asStr(row.id),
      personName: asStr(row.person_name),
      companyName: asStr(row.company_name),
      score: asInt(row.score) ?? 0,
    })),
  };
}

async function rateRows(text: string, workspaceId: string, labelFor: (key: string) => string): Promise<RateRow[]> {
  const rows = await sql<Record<string, unknown>>(text, [workspaceId]);
  return rows.map((row) => {
    const key = asStr(row.key);
    return {
      key,
      label: labelFor(key),
      total: asInt(row.total) ?? 0,
      started: asInt(row.started) ?? 0,
      replied: asInt(row.replied) ?? 0,
      meeting: asInt(row.meeting) ?? 0,
      won: asInt(row.won) ?? 0,
    };
  });
}

function percent(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

export function insightFacts(analytics: Analytics) {
  return {
    total: analytics.total,
    sampleCount: analytics.sampleCount,
    funnel: analytics.funnel.map((row) => ({ status: row.status, label: row.label, count: row.count })),
    byOwner: analytics.byOwner.map((row) => ({ name: row.label, total: row.total, won: row.won })),
    bySource: analytics.bySource.map((row) => ({ source: row.key, total: row.total, won: row.won })),
    highScoreNew: analytics.highScoreNew.length,
  };
}
