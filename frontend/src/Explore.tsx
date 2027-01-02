import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Row = Record<string, string | number>;
interface Data {
  kpis: { total: number; average: number; peak_hour: number; from: string; to: string } | null;
  hourly: Row[]; monthly: Row[]; weather: Row[]; daytype: Row[]; heatmap: { day: number; hour: number; mean: number }[];
  rows: Row[]; matched: number; pages: number;
}

const card = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 16 };
const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 16, marginTop: 16 };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const COLUMNS = ["datetime", "season", "weather", "workingday", "temp", "humidity", "windspeed", "count"];
const EMPTY = { start: "", end: "", season: "", weather: "", workingday: "" };

function Chart({ title, data, x, line }: { title: string; data: Row[]; x: string; line?: boolean }) {
  return (
    <div style={card}>
      <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>{title}</h3>
      <ResponsiveContainer width="100%" height={230}>
        {line ? (
          <LineChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey={x} /><YAxis /><Tooltip />
            <Line dataKey="mean" stroke="#2563eb" dot={false} /></LineChart>
        ) : (
          <BarChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey={x} /><YAxis /><Tooltip />
            <Bar dataKey="mean" fill="#0f766e" /></BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

export default function Explore({ api }: { api: string }) {
  const [filters, setFilters] = useState(EMPTY);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState({ by: "datetime", desc: false });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams({ search, sort_by: sort.by, desc: String(sort.desc), page: String(page) });
    Object.entries(filters).forEach(([k, v]) => v !== "" && params.set(k, v));
    const controller = new AbortController();
    fetch(`${api}/analytics/explore?${params}`, { signal: controller.signal })
      .then((r) => { if (!r.ok) throw new Error(`Request failed (${r.status})`); return r.json(); })
      .then((d) => { setData(d); setError(""); })
      .catch((e) => { if (e.name !== "AbortError") setError(e.message); });
    return () => controller.abort();
  }, [api, filters, search, sort, page]);

  const set = (key: string, value: string) => { setFilters({ ...filters, [key]: value }); setPage(1); };
  const select = (key: keyof typeof EMPTY, label: string, options: [string, string][]) => (
    <label>{label}{" "}
      <select value={filters[key]} onChange={(e) => set(key, e.target.value)}>
        <option value="">All</option>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
  const max = Math.max(1, ...(data?.heatmap.map((c) => c.mean) ?? []));
  const k = data?.kpis;

  return (
    <section style={{ marginTop: 32 }}>
      <h2>Explore Data</h2>
      <div style={{ ...card, display: "flex", flexWrap: "wrap", gap: 12 }}>
        <label>From <input type="date" value={filters.start} onChange={(e) => set("start", e.target.value)} /></label>
        <label>To <input type="date" value={filters.end} onChange={(e) => set("end", e.target.value)} /></label>
        {select("season", "Season", [["1", "Spring"], ["2", "Summer"], ["3", "Fall"], ["4", "Winter"]])}
        {select("weather", "Weather", [["1", "Clear"], ["2", "Mist"], ["3", "Light rain/snow"], ["4", "Heavy rain"]])}
        {select("workingday", "Day type", [["1", "Working day"], ["0", "Weekend/holiday"]])}
        <button onClick={() => { setFilters(EMPTY); setSearch(""); setPage(1); }}>Reset</button>
      </div>
      {error && <p style={{ color: "#991b1b" }}>{error}</p>}
      {!data && !error && <p>Loading…</p>}
      {data && !k && <p>No records match these filters.</p>}
      {data && k && (
        <>
          <div style={grid}>
            {[["Total rentals", k.total.toLocaleString()], ["Average per hour", k.average],
              ["Peak hour", `${k.peak_hour}:00`], ["Date coverage", `${k.from} to ${k.to}`]].map(([label, value]) => (
              <div key={label} style={card}><div>{label}</div><strong style={{ fontSize: 22 }}>{value}</strong></div>
            ))}
          </div>
          <div style={grid}>
            <Chart title="Average rentals by hour" data={data.hourly} x="hour" line />
            <Chart title="Average hourly rentals by month" data={data.monthly} x="month" line />
            <Chart title="Weather impact" data={data.weather} x="label" />
            <Chart title="Working day vs weekend/holiday" data={data.daytype} x="label" />
          </div>
          <div style={{ ...card, marginTop: 16, overflowX: "auto" }}>
            <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Demand heatmap (day × hour)</h3>
            <div style={{ display: "grid", gridTemplateColumns: "40px repeat(24, minmax(18px, 1fr))", gap: 2, fontSize: 11 }}>
              <span />{Array.from({ length: 24 }, (_, h) => <span key={h}>{h}</span>)}
              {DAYS.map((day, d) => [
                <span key={day}>{day}</span>,
                ...Array.from({ length: 24 }, (_, h) => {
                  const mean = data.heatmap.find((c) => c.day === d && c.hour === h)?.mean ?? 0;
                  return <span key={`${d}-${h}`} title={`${day} ${h}:00 - ${mean}`}
                    style={{ height: 18, background: `rgba(15,118,110,${mean / max})`, border: "1px solid #e2e8f0" }} />;
                }),
              ])}
            </div>
          </div>
          <div style={{ ...card, marginTop: 16, overflowX: "auto" }}>
            <input placeholder="Search, e.g. 2012-07 or Fall" value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            <table style={{ width: "100%", marginTop: 8, borderCollapse: "collapse" }}>
              <thead><tr>{COLUMNS.map((c) => (
                <th key={c} style={{ cursor: "pointer", textAlign: "left" }}
                  onClick={() => { setSort({ by: c, desc: sort.by === c && !sort.desc }); setPage(1); }}>
                  {c}{sort.by === c ? (sort.desc ? " ▼" : " ▲") : ""}
                </th>))}</tr></thead>
              <tbody>{data.rows.map((row) => (
                <tr key={String(row.datetime)}>{COLUMNS.map((c) => <td key={c} style={{ borderTop: "1px solid #e2e8f0" }}>{row[c]}</td>)}</tr>
              ))}</tbody>
            </table>
            <p>
              <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              {" "}Page {page} of {data.pages || 1} ({data.matched.toLocaleString()} records){" "}
              <button disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
            </p>
          </div>
        </>
      )}
    </section>
  );
}
