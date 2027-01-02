import json
from pathlib import Path
from typing import Any
import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from langchain_community.document_loaders import TextLoader
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.vectorstores import FAISS
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = PROJECT_ROOT / "backend" / "artifacts"
KB_DIR = PROJECT_ROOT / "knowledge_base"
MODEL_PATH = ARTIFACTS_DIR / "linear_demand_model.joblib"
METRICS_PATH = ARTIFACTS_DIR / "ml_metrics.json"
FAISS_DIR = ARTIFACTS_DIR / "faiss_campuscycle"
DATA_PATH = PROJECT_ROOT / "data" / "processed" / "train_cleaned.csv"

EMBED_MODEL = "sentence-transformers/all-MiniLM-L6-v2"

app = FastAPI(title="CampusCycle API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

model_bundle: dict[str, Any] | None = None
metrics_data: dict[str, Any] | None = None
vectorstore: FAISS | None = None
embeddings: HuggingFaceEmbeddings | None = None


class PredictRequest(BaseModel):
    datetime: str = Field(..., examples=["2012-09-15 17:00:00"])
    season: int = Field(..., ge=1, le=4)
    holiday: int = Field(..., ge=0, le=1)
    workingday: int = Field(..., ge=0, le=1)
    weather: int = Field(..., ge=1, le=4)
    temp: float
    humidity: float = Field(..., ge=0, le=100)
    windspeed: float = Field(..., ge=0)


class AskRequest(BaseModel):
    question: str = Field(..., min_length=3)
    k: int = Field(default=3, ge=1, le=6)


def _build_or_load_faiss() -> FAISS:
    global embeddings
    if embeddings is None:
        embeddings = HuggingFaceEmbeddings(model_name=EMBED_MODEL)

    if (FAISS_DIR / "index.faiss").exists():
        return FAISS.load_local(
            str(FAISS_DIR),
            embeddings,
            allow_dangerous_deserialization=True,
        )

    raw_docs = []
    for md_file in sorted(KB_DIR.glob("*.md")):
        docs = TextLoader(str(md_file), encoding="utf-8").load()
        for d in docs:
            d.metadata["source"] = md_file.name
        raw_docs.extend(docs)

    splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=80)
    chunks = splitter.split_documents(raw_docs)
    store = FAISS.from_documents(chunks, embeddings)
    FAISS_DIR.mkdir(parents=True, exist_ok=True)
    store.save_local(str(FAISS_DIR))
    return store


@app.on_event("startup")
def startup_event() -> None:
    global model_bundle, metrics_data, vectorstore
    if MODEL_PATH.exists():
        model_bundle = joblib.load(MODEL_PATH)
    if METRICS_PATH.exists():
        metrics_data = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    if KB_DIR.exists():
        vectorstore = _build_or_load_faiss()


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "model_loaded": model_bundle is not None,
        "metrics_loaded": metrics_data is not None,
        "rag_ready": vectorstore is not None,
    }


@app.get("/metrics")
def get_metrics() -> dict[str, Any]:
    if metrics_data is None:
        raise HTTPException(status_code=404, detail="ml_metrics.json not found")
    return metrics_data


@app.get("/analytics/summary")
def analytics_summary() -> dict[str, Any]:
    if not DATA_PATH.exists():
        raise HTTPException(status_code=404, detail="train_cleaned.csv not found")
    df = pd.read_csv(DATA_PATH)
    df["datetime"] = pd.to_datetime(df["datetime"])
    hourly = (
        df.groupby(df["datetime"].dt.hour)["count"]
        .mean()
        .round(1)
        .reset_index()
        .rename(columns={"datetime": "hour", "count": "mean_rentals"})
        .to_dict(orient="records")
    )
    return {
        "rows": int(len(df)),
        "total_rentals": int(df["count"].sum()),
        "mean_hourly_rentals": round(float(df["count"].mean()), 2),
        "date_min": str(df["datetime"].min()),
        "date_max": str(df["datetime"].max()),
        "hourly_profile": hourly,
    }


@app.get("/analytics/explore")
def explore(
    start: str = "",
    end: str = "",
    season: int | None = None,
    weather: int | None = None,
    workingday: int | None = None,
    search: str = "",
    sort_by: str = "datetime",
    desc: bool = False,
    page: int = 1,
) -> dict[str, Any]:
    df = pd.read_csv(DATA_PATH, parse_dates=["datetime"])
    day = df["datetime"].dt.strftime("%Y-%m-%d")
    if start:
        df = df[day >= start]
    if end:
        df = df[day.loc[df.index] <= end]
    for column, value in (("season", season), ("weather", weather), ("workingday", workingday)):
        if value is not None:
            df = df[df[column] == value]

    def means(key, name):
        out = df.groupby(key)["count"].mean().round(1).reset_index()
        out.columns = [name, "mean"]
        return out.to_dict(orient="records")

    kpis = None
    if len(df):
        kpis = {
            "total": int(df["count"].sum()),
            "average": round(float(df["count"].mean()), 1),
            "peak_hour": int(df.groupby(df["datetime"].dt.hour)["count"].mean().idxmax()),
            "from": str(df["datetime"].min().date()),
            "to": str(df["datetime"].max().date()),
        }

    heat = df.groupby([df["datetime"].dt.dayofweek.rename("day"), df["datetime"].dt.hour.rename("hour")])["count"]

    table = df[["datetime", "season_name", "weather_name", "workingday", "temp", "humidity", "windspeed", "count"]]
    table = table.rename(columns={"season_name": "season", "weather_name": "weather"})
    table = table.assign(datetime=table["datetime"].dt.strftime("%Y-%m-%d %H:%M"))
    if search:
        text = table["datetime"] + " " + table["season"] + " " + table["weather"]
        table = table[text.str.contains(search, case=False, regex=False)]
    if sort_by in table.columns:
        table = table.sort_values(sort_by, ascending=not desc, kind="stable")
    size = 15

    return {
        "kpis": kpis,
        "hourly": means(df["datetime"].dt.hour, "hour"),
        "monthly": means(df["datetime"].dt.month, "month"),
        "weather": means("weather_name", "label"),
        "daytype": means(df["workingday"].map({1: "Working", 0: "Weekend/holiday"}), "label"),
        "heatmap": heat.mean().round(1).reset_index(name="mean").to_dict(orient="records"),
        "rows": table.iloc[(max(page, 1) - 1) * size : max(page, 1) * size].to_dict(orient="records"),
        "matched": int(len(table)),
        "pages": -(-len(table) // size),
    }


@app.post("/predict")
def predict(req: PredictRequest) -> dict[str, Any]:
    if model_bundle is None:
        raise HTTPException(status_code=503, detail="Model artifact not loaded")

    dt = pd.to_datetime(req.datetime)
    row = pd.DataFrame(
        [
            {
                "year": dt.year,
                "month": dt.month,
                "hour": dt.hour,
                "hour_type": f"{dt.hour}_{req.workingday}",
                "day_of_week": dt.day_of_week,
                "is_weekend": int(dt.day_of_week in (5, 6)),
                "season": req.season,
                "weather": req.weather,
                "temp": req.temp,
                "humidity": req.humidity,
                "windspeed": req.windspeed,
                "holiday": req.holiday,
                "workingday": req.workingday,
            }
        ]
    )

    pipeline = model_bundle["pipeline"]
    features = model_bundle["numeric_features"] + model_bundle["categorical_features"]
    pred = float(np.clip(pipeline.predict(row[features])[0], 0, None))

    return {
        "predicted_count": round(pred, 2),
        "model": "Linear Regression (Baseline ML)",
        "disclaimer": "Model estimate based on historical data; not a live operational forecast.",
    }


@app.post("/ask")
def ask(req: AskRequest) -> dict[str, Any]:
    q_lower = req.question.lower()
    numeric_triggers = ("total", "how many", "average", "mean", "mae", "rmse", "r2", "r²")
    if any(t in q_lower for t in numeric_triggers) and metrics_data is not None:
        return {
            "route": "analytics_metrics",
            "answer": "Exact evaluation metrics are served from ml_metrics.json; use /analytics/summary for dataset totals.",
            "metrics": metrics_data.get("metrics", []),
            "sources": ["backend/artifacts/ml_metrics.json"],
            "disclaimer": "Verify exact counts via analytics endpoints rather than LLM prose.",
        }

    if vectorstore is None:
        raise HTTPException(status_code=503, detail="FAISS index not initialized")

    docs = vectorstore.similarity_search(req.question, k=req.k)
    sources = sorted({d.metadata.get("source", "unknown") for d in docs})
    excerpts = [
        {"source": d.metadata.get("source", "unknown"), "snippet": d.page_content.strip()}
        for d in docs
    ]

    return {
        "route": "rag_faiss",
        "answer": excerpts[0]["snippet"] if excerpts else "No matching context found.",
        "sources": sources,
        "excerpts": excerpts,
        "disclaimer": "Grounded in CampusCycle knowledge_base Markdown notes; predictions are estimates.",
    }