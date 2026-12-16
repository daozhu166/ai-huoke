import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "./db";
import type { Filters } from "./filters";
import { sanitizeFilters } from "./filters";
import { asBool, asInt, asObject, asStr, likePattern, shanghaiStamp } from "./format";
import type { Icp } from "./icp";
import { isStatus } from "./labels";
import type { SavedSearch, SearchHit } from "./records";
import { scoreByRules } from "./score";

export async function searchPeople(workspaceId: string, filters: Filters, icp: Icp): Promise<SearchHit[]> {
  const params: unknown[] = [workspaceId];
  const where = ["(p.workspace_id is null or p.workspace_id = $1)", "(c.workspace_id is null or c.workspace_id = $1)"];
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  if (filters.industries.length) {
    where.push(`(${filters.industries.map((term) => `c.industry ilike ${add(likePattern(term))} escape '\\'`).join(" or ")})`);
  }
  if (filters.states.length) {
    where.push(`(${filters.states.map((code) => `upper(c.state) = ${add(code.toUpperCase())}`).join(" or ")})`);
  }
  if (filters.cities.length) {
    where.push(`(${filters.cities.map((city) => `c.city ilike ${add(likePattern(city))} escape '\\'`).join(" or ")})`);
  }
  if (filters.minUnits != null) where.push(`c.unit_count >= ${add(filters.minUnits)}`);
  if (filters.maxUnits != null) where.push(`c.unit_count <= ${add(filters.maxUnits)}`);
  if (filters.titles.length) {
    where.push(`(${filters.titles.map((title) => `p.title ilike ${add(likePattern(title))} escape '\\'`).join(" or ")})`);
  }
  if (filters.keywords.length) {
    const parts = filters.keywords.map((word) => {
      const token = add(likePattern(word));
      return `(c.name ilike ${token} escape '\\' or c.brand ilike ${token} escape '\\' or c.industry ilike ${token} escape '\\' or c.keywords ilike ${token} escape '\\' or c.description ilike ${token} escape '\\' or p.title ilike ${token} escape '\\' or p.name ilike ${token} escape '\\')`;
    });
    where.push(parts.join(" and "));
  }
  const rows = await sql<Record<string, unknown>>(
    `select p.id as person_id, p.name as person_name, p.title, p.email, p.phone, p.is_sample as person_sample,
            c.id as company_id, c.name as company_name, c.industry, c.city, c.state, c.country, c.unit_count,
            c.brand, c.description, c.keywords, c.is_sample as company_sample,
            l.id as lead_id, l.status as lead_status
     from people p
     join companies c on c.id = p.company_id
     left join leads l on l.person_id = p.id and l.workspace_id = $1
     where ${where.join(" and ")}
     limit 80`,
    params,
  );
  return rows
    .map((row) => {
      const sample = asBool(row.person_sample) || asBool(row.company_sample);
      const industry = asStr(row.industry);
      const state = asStr(row.state);
      const title = asStr(row.title);
      const brand = asStr(row.brand);
      const keywords = asStr(row.keywords);
      const description = asStr(row.description);
      const unitCount = asInt(row.unit_count);
      const scored = scoreByRules({
        industry,
        state,
        country: asStr(row.country, "US"),
        unitCount,
        title,
        brand,
        keywords,
        description,
        sample,
        icp,
      });
      const status = asStr(row.lead_status);
      return {
        personId: asStr(row.person_id),
        personName: asStr(row.person_name),
        title,
        email: asStr(row.email),
        phone: asStr(row.phone),
        sample,
        companyId: asStr(row.company_id),
        companyName: asStr(row.company_name),
        industry,
        city: asStr(row.city),
        state,
        country: asStr(row.country, "US"),
        unitCount,
        brand,
        description,
        ruleScore: scored.score,
        leadId: row.lead_id == null ? null : asStr(row.lead_id),
        leadStatus: isStatus(status) ? status : null,
      } satisfies SearchHit;
    })
    .sort((a, b) => b.ruleScore - a.ruleScore || (b.unitCount ?? -1) - (a.unitCount ?? -1));
}

export async function listSaved(workspaceId: string): Promise<SavedSearch[]> {
  const rows = await sql<Record<string, unknown>>(
    `select id, name, criteria_text, filters, created_at from saved_searches
     where workspace_id = $1 order by created_at desc limit 30`,
    [workspaceId],
  );
  return rows.map((row) => ({
    id: asStr(row.id),
    name: asStr(row.name),
    criteriaText: asStr(row.criteria_text),
    filters: sanitizeFilters(asObject(row.filters)),
    createdAt: shanghaiStamp(asStr(row.created_at)),
  }));
}

export async function createSaved(
  workspaceId: string,
  userId: string,
  name: string,
  criteriaText: string,
  filters: Filters,
): Promise<void> {
  await sql(
    `insert into saved_searches (id, workspace_id, name, criteria_text, filters, created_by)
     values ($1, $2, $3, $4, $5::jsonb, $6)`,
    [randomUUID(), workspaceId, name, criteriaText, JSON.stringify(filters), userId],
  );
}

export async function deleteSaved(workspaceId: string, id: string): Promise<void> {
  await sql(`delete from saved_searches where workspace_id = $1 and id = $2`, [workspaceId, id]);
}
