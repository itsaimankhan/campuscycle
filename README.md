# CampusCycle — Bike Sharing Demand & RAG Console

Full-stack data science and operations console built on the Kaggle Bike Sharing Demand dataset. It combines leakage-free baseline ML modeling, a FAISS-grounded RAG assistant, a FastAPI backend, and a React + Vite + Recharts dashboard.

## Live Deployment

- **Frontend (Vercel):** [https://campuscycle-neon.vercel.app](https://campuscycle-neon.vercel.app)
- **Backend API (Railway):** [https://campuscycle-production-1c12139e.up.railway.app](https://campuscycle-production-1c12139e.up.railway.app)

Deployed as a split architecture (React/Vite on Vercel, FastAPI + FAISS RAG on Railway) to avoid credit-card-gated hosting during academic submission.

## Architecture

- **Backend:** FastAPI (`backend/app.py`) serving ML predictions, evaluation metrics, analytics summaries, and RAG answers
- **ML Model:** `linear_demand_model.joblib` (baseline Linear Regression trained without target leakage)
- **RAG Assistant:** FAISS vector store (`backend/artifacts/faiss_campuscycle/`) with HuggingFace `all-MiniLM-L6-v2` embeddings over curated Markdown docs in `knowledge_base/`
- **Frontend:** React + Vite + TypeScript + Recharts (`frontend/`) with KPI cards, demand/RMSE charts, a scenario simulator, and a grounded assistant panel

## Data & Leakage Rules

- **Dataset:** 10,886 hourly records (`2,085,476` total rentals; mean `191.57` rentals/hr)
- **Split:** `8,708` train rows / `2,178` test rows
- **Target Leakage Exclusion:** `casual` and `registered` sum directly to `count` on every row and are strictly excluded from demand-prediction features
- **Model Note:** Linear Regression (`R² = 0.2999`) improves over the Naive Mean Baseline (`R² = -0.1558`) while underfitting non-linear rush-hour and workingday interactions. The Lag-1 Reference (`R² = 0.6286`) uses observed test-set history and is not a live forecast.

## API Endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Service status (`model_loaded`, `metrics_loaded`, `rag_ready`) |
| `GET` | `/metrics` | Train/test split, leakage notes, and baseline model metrics |
| `GET` | `/analytics/summary` | Dataset totals, date bounds, and mean hourly rental profile |
| `POST` | `/predict` | Scenario demand estimate (`count` / hr) with model disclaimer |
| `POST` | `/ask` | Routed Q&A (`analytics_metrics` for numeric metrics, `rag_faiss` for knowledge-base questions with source citations) |

## Local Setup & Runbook

### 1. Start the Backend (Terminal 1)
```powershell
cd C:\campuscycle
.\.venv\Scripts\Activate.ps1
uvicorn backend.app:app --reload --port 8000 
```
### 2. Start the Frontend (Terminal 2)

```powershell
cd C:\campuscycle\frontend
npm install
npm run dev