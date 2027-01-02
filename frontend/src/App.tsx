import { useEffect, useState, type FormEvent } from "react";
import Explore from "./Explore";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

interface HealthResponse {
  status: string;
  model_loaded: boolean;
  metrics_loaded: boolean;
  rag_ready: boolean;
}

interface MetricRow {
  model: string;
  mae: number;
  rmse: number;
  r2: number;
}

interface MetricsResponse {
  split: string;
  train_rows: number;
  test_rows: number;
  excluded_leakage_columns: string[];
  dropped_collinear_columns: string[];
  underfitting_note: string;
  metrics: MetricRow[];
}

interface HourlyPoint {
  hour: number;
  mean_rentals: number;
}

interface AnalyticsSummary {
  rows: number;
  total_rentals: number;
  mean_hourly_rentals: number;
  date_min: string;
  date_max: string;
  hourly_profile: HourlyPoint[];
}

interface PredictResponse {
  predicted_count: number;
  model: string;
  disclaimer: string;
}

interface AskResponse {
  route: string;
  answer: string;
  sources: string[];
  disclaimer: string;
  metrics?: MetricRow[];
}

type PeriodFilter = "all" | "night" | "morning" | "midday" | "evening";

const cardStyle = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: 12,
  padding: 20,
  boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
};

const labelStyle = {
  display: "flex",
  flexDirection: "column" as const,
  gap: 4,
  fontSize: 12,
  fontWeight: 600,
  color: "#475569",
};

function getPeriodLabel(hour: number) {
  if (hour <= 5) return "Night (0–5)";
  if (hour <= 10) return "Morning Rush (6–10)";
  if (hour <= 15) return "Midday (11–15)";
  if (hour <= 20) return "Evening Rush (16–20)";
  return "Late Evening (21–23)";
}

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [error, setError] = useState<string>("");

  // Dashboard filter state
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("all");

  // Predict form state
  const [datetime, setDatetime] = useState("2012-09-15 17:00:00");
  const [season, setSeason] = useState(3);
  const [holiday, setHoliday] = useState(0);
  const [workingday, setWorkingday] = useState(0);
  const [weather, setWeather] = useState(1);
  const [temp, setTemp] = useState(26);
  const [humidity, setHumidity] = useState(55);
  const [windspeed, setWindspeed] = useState(12);
  const [prediction, setPrediction] = useState<PredictResponse | null>(null);
  const [predicting, setPredicting] = useState(false);

  // RAG assistant state
  const [question, setQuestion] = useState(
    "Why are casual and registered excluded when predicting count?"
  );
  const [askResult, setAskResult] = useState<AskResponse | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    async function loadInitial() {
      try {
        const [hRes, mRes, sRes] = await Promise.all([
          fetch(`${API_BASE}/health`),
          fetch(`${API_BASE}/metrics`),
          fetch(`${API_BASE}/analytics/summary`),
        ]);
        if (hRes.ok) setHealth(await hRes.json());
        if (mRes.ok) setMetrics(await mRes.json());
        if (sRes.ok) setSummary(await sRes.json());
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to reach FastAPI backend.");
      }
    }
    loadInitial();
  }, []);

  async function handlePredict(e: FormEvent) {
    e.preventDefault();
    setPredicting(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datetime,
          season: Number(season),
          holiday: Number(holiday),
          workingday: Number(workingday),
          weather: Number(weather),
          temp: Number(temp),
          humidity: Number(humidity),
          windspeed: Number(windspeed),
        }),
      });
      if (!res.ok) throw new Error(`Predict failed (${res.status})`);
      setPrediction(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prediction failed.");
    } finally {
      setPredicting(false);
    }
  }

  async function handleAsk(e: FormEvent) {
    e.preventDefault();
    setAsking(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, k: 3 }),
      });
      if (!res.ok) throw new Error(`Ask failed (${res.status})`);
      setAskResult(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assistant request failed.");
    } finally {
      setAsking(false);
    }
  }

  const allReady = health?.status === "ok" && health?.model_loaded && health?.rag_ready;

  const filteredHourly = (summary?.hourly_profile ?? []).filter((pt) => {
    if (periodFilter === "night") return pt.hour >= 0 && pt.hour <= 5;
    if (periodFilter === "morning") return pt.hour >= 6 && pt.hour <= 10;
    if (periodFilter === "midday") return pt.hour >= 11 && pt.hour <= 15;
    if (periodFilter === "evening") return pt.hour >= 16 && pt.hour <= 20;
    return true;
  });

  const filteredAvg =
    filteredHourly.length > 0
      ? (
          filteredHourly.reduce((acc, cur) => acc + cur.mean_rentals, 0) /
          filteredHourly.length
        ).toFixed(2)
      : "—";

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px 48px" }}>
      {/* Header */}
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 16,
          flexWrap: "wrap",
          paddingBottom: 20,
          borderBottom: "1px solid #e2e8f0",
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em", color: "#0f172a" }}>
            CampusCycle Demand &amp; RAG Console
          </h1>
          <p style={{ margin: "6px 0 0", fontSize: 14, color: "#64748b" }}>
            Leakage-free baseline ML &amp; FAISS-grounded operations assistant
          </p>
        </div>

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            fontSize: 12,
            fontWeight: 500,
            padding: "8px 14px",
            borderRadius: 999,
            background: allReady ? "#ecfdf5" : "#f1f5f9",
            color: allReady ? "#065f46" : "#475569",
            border: `1px solid ${allReady ? "#a7f3d0" : "#e2e8f0"}`,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: allReady ? "#10b981" : "#94a3b8",
            }}
          />
          <span>{allReady ? "System Online" : "Connecting..."}</span>
        </div>
      </header>

      {error && (
        <div
          style={{
            marginTop: 16,
            padding: "12px 16px",
            background: "#fef2f2",
            color: "#991b1b",
            border: "1px solid #fecaca",
            borderRadius: 8,
            fontSize: 14,
          }}
        >
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
          marginTop: 24,
        }}
      >
        <div style={cardStyle}>
          <div style={{ fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em", color: "#64748b" }}>
            Dataset Rows
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6, color: "#0f172a" }}>
            {summary ? summary.rows.toLocaleString() : "—"}
          </div>
        </div>

        <div style={cardStyle}>
          <div style={{ fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em", color: "#64748b" }}>
            Total Rentals
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6, color: "#0f172a" }}>
            {summary ? summary.total_rentals.toLocaleString() : "—"}
          </div>
        </div>

        <div style={cardStyle}>
          <div style={{ fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em", color: "#64748b" }}>
            Mean Hourly Rentals
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6, color: "#0f172a" }}>
            {summary ? summary.mean_hourly_rentals : "—"}
          </div>
        </div>

        <div style={cardStyle}>
          <div style={{ fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em", color: "#64748b" }}>
            Train / Test Split
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 8, color: "#0f172a" }}>
            {metrics ? `${metrics.train_rows.toLocaleString()} / ${metrics.test_rows.toLocaleString()}` : "—"}
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <section
        style={{
          ...cardStyle,
          marginTop: 20,
          padding: "14px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <label htmlFor="period-filter" style={{ fontSize: 13, fontWeight: 600, color: "#334155" }}>
            Time Window Filter:
          </label>
          <select
            id="period-filter"
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value as PeriodFilter)}
            style={{
              padding: "6px 12px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: 13,
              background: "#ffffff",
              color: "#0f172a",
            }}
          >
            <option value="all">All Hours (0–23)</option>
            <option value="night">Night (0–5)</option>
            <option value="morning">Morning Rush (6–10)</option>
            <option value="midday">Midday (11–15)</option>
            <option value="evening">Evening Rush (16–20)</option>
          </select>
        </div>
        <div style={{ fontSize: 13, color: "#64748b" }}>
          Showing <strong style={{ color: "#0f172a" }}>{filteredHourly.length}</strong> hours · Filtered Avg:{" "}
          <strong style={{ color: "#0f172a" }}>{filteredAvg}</strong> rentals/hr
        </div>
      </section>

      {/* Charts */}
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(460px, 1fr))",
          gap: 16,
          marginTop: 20,
        }}
      >
        <div style={cardStyle}>
          <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 16px", color: "#0f172a" }}>
            Mean Hourly Rentals
          </h2>
          <div style={{ width: "100%", height: 260 }}>
            <ResponsiveContainer>
              <LineChart data={filteredHourly} margin={{ top: 4, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="hour" tick={{ fontSize: 12, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 12, fill: "#64748b" }} />
                <Tooltip />
                <Line type="monotone" dataKey="mean_rentals" stroke="#2563eb" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div style={cardStyle}>
          <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 16px", color: "#0f172a" }}>
            Test RMSE by Model
          </h2>
          <div style={{ width: "100%", height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={metrics?.metrics ?? []} margin={{ top: 4, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="model" interval={0} tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 12, fill: "#64748b" }} />
                <Tooltip />
                <Bar dataKey="rmse" fill="#0f766e" radius={[6, 6, 0, 0]} maxBarSize={72} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {metrics?.underfitting_note && (
            <p style={{ fontSize: 12, color: "#64748b", margin: "12px 0 0", lineHeight: 1.5 }}>
              {metrics.underfitting_note}
            </p>
          )}
        </div>
      </section>

      {/* Hourly Demand Data Table */}
      <section style={{ ...cardStyle, marginTop: 20 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 12px", color: "#0f172a" }}>
          Hourly Demand Breakdown Table
        </h2>
        <div style={{ overflowX: "auto", maxHeight: 260, overflowY: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid #e2e8f0", color: "#475569" }}>
                <th style={{ padding: "8px 12px" }}>Hour</th>
                <th style={{ padding: "8px 12px" }}>Period</th>
                <th style={{ padding: "8px 12px" }}>Mean Rentals / hr</th>
              </tr>
            </thead>
            <tbody>
              {filteredHourly.map((pt) => (
                <tr key={pt.hour} style={{ borderBottom: "1px solid #f1f5f9", color: "#0f172a" }}>
                  <td style={{ padding: "8px 12px", fontWeight: 600 }}>{String(pt.hour).padStart(2, "0")}:00</td>
                  <td style={{ padding: "8px 12px", color: "#64748b" }}>{getPeriodLabel(pt.hour)}</td>
                  <td style={{ padding: "8px 12px" }}>{pt.mean_rentals.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
<Explore api={API_BASE} />
      {/* Simulator + RAG Assistant */}
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(460px, 1fr))",
          gap: 16,
          marginTop: 20,
        }}
      >
        <form onSubmit={handlePredict} style={cardStyle}>
          <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 16px", color: "#0f172a" }}>
            Scenario Demand Simulator <span style={{ fontSize: 12, fontWeight: 400, color: "#94a3b8" }}>/predict</span>
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <label style={labelStyle}>
              Datetime
              <input value={datetime} onChange={(e) => setDatetime(e.target.value)} />
            </label>
            <label style={labelStyle}>
              Season (1–4)
              <input type="number" min={1} max={4} value={season} onChange={(e) => setSeason(Number(e.target.value))} />
            </label>
            <label style={labelStyle}>
              Workingday (0/1)
              <input type="number" min={0} max={1} value={workingday} onChange={(e) => setWorkingday(Number(e.target.value))} />
            </label>
            <label style={labelStyle}>
              Holiday (0/1)
              <input type="number" min={0} max={1} value={holiday} onChange={(e) => setHoliday(Number(e.target.value))} />
            </label>
            <label style={labelStyle}>
              Weather (1–4)
              <input type="number" min={1} max={4} value={weather} onChange={(e) => setWeather(Number(e.target.value))} />
            </label>
            <label style={labelStyle}>
              Temp (°C)
              <input type="number" step="0.1" value={temp} onChange={(e) => setTemp(Number(e.target.value))} />
            </label>
            <label style={labelStyle}>
              Humidity (%)
              <input type="number" value={humidity} onChange={(e) => setHumidity(Number(e.target.value))} />
            </label>
            <label style={labelStyle}>
              Windspeed
              <input type="number" step="0.1" value={windspeed} onChange={(e) => setWindspeed(Number(e.target.value))} />
            </label>
          </div>
          <button type="submit" disabled={predicting} style={{ marginTop: 16 }}>
            {predicting ? "Predicting..." : "Predict Demand"}
          </button>
          {prediction && (
            <div style={{ marginTop: 14, padding: 14, background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 8 }}>
              <div style={{ fontSize: 15, color: "#14532d" }}>
                <strong>Estimated rentals:</strong> {prediction.predicted_count} / hr
              </div>
              <div style={{ fontSize: 12, color: "#3f6212", marginTop: 4 }}>{prediction.disclaimer}</div>
            </div>
          )}
        </form>

        <form onSubmit={handleAsk} style={cardStyle}>
          <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 16px", color: "#0f172a" }}>
            Grounded RAG Assistant <span style={{ fontSize: 12, fontWeight: 400, color: "#94a3b8" }}>/ask</span>
          </h2>
          <label style={labelStyle}>
            Ask about metrics, leakage rules, or bike operations
            <textarea
              rows={4}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </label>
          <button type="submit" disabled={asking} style={{ marginTop: 12 }}>
            {asking ? "Retrieving..." : "Ask CampusCycle"}
          </button>
          {askResult && (
            <div style={{ marginTop: 14, padding: 14, background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8 }}>
              <div style={{ fontSize: 12, color: "#475569" }}>
                Route: <strong>{askResult.route}</strong> · Sources:{" "}
                <strong>{askResult.sources.join(", ") || "none"}</strong>
              </div>
              <p style={{ margin: "8px 0", fontSize: 14, color: "#0f172a", lineHeight: 1.55 }}>
                {askResult.answer.replace(/\*\*/g, "").replace(/`/g, "").replace(/^-\s*/, "")}
              </p>
              <div style={{ fontSize: 12, color: "#64748b" }}>{askResult.disclaimer}</div>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}