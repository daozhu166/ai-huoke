"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Filters } from "@/lib/filters";
import type { LlmMode } from "@/lib/llm/types";
import type { SavedSearch, SearchHit } from "@/lib/records";
import { send } from "./client";
import { OutputMark, SampleTag, ScorePill, StatusBadge } from "./marks";

const INDUSTRIES = ["快餐", "咖啡", "披萨", "炸鸡", "三明治", "早餐", "休闲快餐", "墨西哥餐", "酒店", "餐饮设备", "独立餐厅"];
const STATES = ["CA", "TX", "FL", "NY", "IL", "GA", "AZ", "NV", "WA", "CO", "OH", "NC", "MN", "ID"];

const EMPTY: Filters = {
  industries: [],
  states: [],
  cities: [],
  minUnits: null,
  maxUnits: null,
  titles: [],
  keywords: [],
};

type Payload = {
  filters: Filters;
  summary: string | null;
  mode: LlmMode | null;
  providerLabel: string | null;
  notice: string | null;
  results: SearchHit[];
};

export function SearchStudio({
  initial,
  saved,
  canWrite,
}: {
  initial: SearchHit[];
  saved: SavedSearch[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [results, setResults] = useState(initial);
  const [summary, setSummary] = useState<string | null>(null);
  const [mode, setMode] = useState<LlmMode | null>(null);
  const [providerLabel, setProviderLabel] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run(kind: "text" | "filters") {
    setPending(true);
    setError(null);
    try {
      const payload = await send<Payload>("/api/search", "POST", kind === "text" ? { text } : { filters });
      setResults(payload.results);
      setFilters(payload.filters);
      setSummary(payload.summary);
      setMode(payload.mode);
      setProviderLabel(payload.providerLabel);
      setNotice(payload.notice);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "搜索没有完成");
    } finally {
      setPending(false);
    }
  }

  async function save() {
    setError(null);
    try {
      await send("/api/saved-searches", "POST", { name, criteriaText: text, filters });
      setName("");
      setMessage("已保存这组条件。");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "没有保存");
    }
  }

  async function applySaved(item: SavedSearch) {
    setText(item.criteriaText);
    setFilters(item.filters);
    setPending(true);
    setError(null);
    try {
      const payload = await send<Payload>("/api/search", "POST", { filters: item.filters });
      setResults(payload.results);
      setSummary(null);
      setMode(null);
      setProviderLabel(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "搜索没有完成");
    } finally {
      setPending(false);
    }
  }

  async function removeSaved(id: string) {
    await send(`/api/saved-searches/${id}`, "DELETE");
    router.refresh();
  }

  async function add(personId: string) {
    setError(null);
    try {
      const created = await send<{ id: string }>("/api/leads", "POST", { personId });
      setResults((current) => current.map((item) => (item.personId === personId ? { ...item, leadId: created.id, leadStatus: "new" } : item)));
      setMessage("已加入线索库，并写了一条规则或模型评分。");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "没有加入");
    }
  }

  function toggle(key: "industries" | "states", value: string) {
    setFilters((current) => {
      const list = current[key];
      const next = list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
      return { ...current, [key]: next };
    });
  }

  return (
    <div className="stack">
      <section className="panel composer">
        <label className="field">
          用一句话描述客户
          <textarea value={text} onChange={(event) => setText(event.target.value)} placeholder="例如：加州拥有 20 家以上门店的快餐加盟商老板" />
        </label>
        <div className="actions">
          <button className="btn primary" disabled={pending} onClick={() => run("text")}>解析并搜索</button>
          <button className="btn" disabled={pending} onClick={() => run("filters")}>按筛选搜索</button>
        </div>
      </section>

      {summary ? (
        <section className="panel">
          <OutputMark mode={mode} label={providerLabel} notice={notice} />
          <p>{summary}</p>
        </section>
      ) : null}

      <section className="panel">
        <h2>结构化条件</h2>
        <p className="small muted">行业</p>
        <div className="chips">
          {INDUSTRIES.map((item) => (
            <button key={item} className={filters.industries.includes(item) ? "chip on" : "chip"} onClick={() => toggle("industries", item)} type="button">{item}</button>
          ))}
        </div>
        <p className="small muted">州</p>
        <div className="chips">
          {STATES.map((item) => (
            <button key={item} className={filters.states.includes(item) ? "chip on" : "chip"} onClick={() => toggle("states", item)} type="button">{item}</button>
          ))}
        </div>
        <div className="form-grid" style={{ marginTop: 12 }}>
          <label className="field">最少门店
            <input value={filters.minUnits ?? ""} onChange={(event) => setFilters({ ...filters, minUnits: event.target.value === "" ? null : Number(event.target.value) })} type="number" min={0} />
          </label>
          <label className="field">最多门店
            <input value={filters.maxUnits ?? ""} onChange={(event) => setFilters({ ...filters, maxUnits: event.target.value === "" ? null : Number(event.target.value) })} type="number" min={0} />
          </label>
          <label className="field">职位，用顿号分隔
            <input value={filters.titles.join("、")} onChange={(event) => setFilters({ ...filters, titles: split(event.target.value) })} />
          </label>
          <label className="field">关键词，用顿号分隔
            <input value={filters.keywords.join("、")} onChange={(event) => setFilters({ ...filters, keywords: split(event.target.value) })} />
          </label>
        </div>
        {canWrite ? (
          <div className="actions" style={{ marginTop: 12 }}>
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="给这组条件起名" style={{ maxWidth: 240 }} />
            <button className="btn" type="button" onClick={save}>保存搜索</button>
          </div>
        ) : null}
      </section>

      {saved.length ? (
        <section className="panel">
          <h2>已保存的搜索</h2>
          <div className="chips">
            {saved.map((item) => (
              <span key={item.id} className="chip">
                <button className="btn tiny ghost" type="button" onClick={() => applySaved(item)}>{item.name}</button>
                {canWrite ? <button className="btn tiny" type="button" onClick={() => removeSaved(item.id)}>删除</button> : null}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {error ? <p className="error">{error}</p> : null}
      {message ? <p className="message">{message}</p> : null}

      <section className="panel">
        <h2>结果 · {results.length} 条</h2>
        <p className="small muted">检索范围是内置虚构示例库，以及本工作区导入的数据。规则匹配不是大模型评分。加入线索库后会另行写评分说明。</p>
        {results.length === 0 ? <p className="empty">没有符合条件的线索。可以放宽州或门店数。示例库覆盖加州、德州、佛州等地，不是每个城市都有。</p> : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>联系人</th><th>公司</th><th>地区</th><th>门店</th><th>规则匹配</th><th></th>
                </tr>
              </thead>
              <tbody>
                {results.map((item) => (
                  <tr key={item.personId}>
                    <td>
                      <strong>{item.personName}</strong>
                      <div className="small muted">{item.title}</div>
                      {item.sample ? <SampleTag /> : null}
                    </td>
                    <td>
                      {item.companyName}
                      <div className="small muted">{item.brand ? `${item.brand} · ` : ""}{item.industry}</div>
                    </td>
                    <td>{item.city} {item.state}</td>
                    <td>{item.unitCount ?? "—"}</td>
                    <td><ScorePill score={item.ruleScore} /></td>
                    <td>
                      {item.leadId ? <a href={`/leads/${item.leadId}`}>已在库 · <StatusBadge status={item.leadStatus || "new"} /></a> : canWrite ? <button className="btn tiny primary" type="button" onClick={() => add(item.personId)}>加入线索库</button> : <span className="small muted">只读</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function split(value: string) {
  return value.split(/[、,，]/).map((item) => item.trim()).filter(Boolean).slice(0, 12);
}
