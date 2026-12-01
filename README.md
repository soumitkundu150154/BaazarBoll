# BazaarBol

> **Plan together. Shop smarter. Cook happier.**

BazaarBol is a voice-first AI kitchen and grocery companion built for students, hostel residents, PG residents, roommates, and groups of friends who cook and split expenses together.

---

## Live Demo & Evaluation Guide (Judges & Reviewers)

- **Live Frontend (Vercel):** [https://baazar-boll-5m42.vercel.app/](https://baazar-boll-5m42.vercel.app/)
- **Live Backend API (Render):** [https://baazarboll-backend.onrender.com/api/v1/health](https://baazarboll-backend.onrender.com/api/v1/health) · [Swagger Docs](https://baazarboll-backend.onrender.com/docs)

> **Note for Reviewers:** The backend runs on Render's free tier. If it has gone to sleep, the first request may take **~20–30 seconds** to wake up and turn the top-right status pill to **`API: Connected`**.

### Step-by-Step Guide: Evaluating with WisperFlow (`Caps Lock`)

1. **Open the Live App:** Visit [https://baazar-boll-5m42.vercel.app/](https://baazar-boll-5m42.vercel.app/) and confirm the top header badge shows **`API: Connected`**.
2. **Activate the Voice Orb:** On the main greeting screen (*"Hey, hungry minds! What are we cooking together today?"*), click the pulsing **microphone orb** to enter **`Voice Input Ready`** mode. BazaarBol automatically focuses its accessible dictation target.
3. **Turn `Caps Lock` ON with WisperFlow & Speak:** With WisperFlow active on your machine, press **`Caps Lock`** to turn WisperFlow dictation ON and describe your meal in one natural sentence, for example:
   > *"We're five people in our hostel tonight, want chicken biryani, budget 700 rupees, already have basmati rice, onions, and oil."*
4. **Finish Dictation:** Press **`Caps Lock`** again to stop WisperFlow dictation (or click **Done Speaking** / wait briefly for auto-settle).
5. **Watch Automatic AI Planning:** BazaarBol captures your transcript, automatically extracts headcount, dish, budget, and pantry items, checks online recipe references, saves the session in SQLite, and transitions straight into the structured **AI Plan** view.
6. **Test the Full Meal Workflow:**
   - **Shopping List:** Check off items as purchased, adjust actual quantities/prices, and add custom groceries.
   - **Expenses & Settlement:** Add/auto-setup group members, log shared purchases, and review exact paise-accurate split-bill transfers.
   - **Overview Dashboard:** Filter, open, edit, resume, or update session statuses (`planning` → `shopping` → `cooking` → `completed`).

### No WisperFlow Installed?
- Inside the listening view, click **Use Browser Mic** (supported Chromium browsers), **OR** click **Prefer typing? Describe your meal.** on the greeting screen to run one-click example prompts through the exact same AI planning pipeline.

---

## Project Overview

BazaarBol helps shared kitchens run smoothly across five stages:

1. **Plan** meals based on the dish, number of people, budget, and available pantry ingredients.
2. **Shop** with scaled ingredient quantities and shared checklists.
3. **Track** grocery expenses and budgets in real time.
4. **Cook** using an interactive step-by-step cooking assistant.
5. **Summary** with final meal costs and exact per-person expense splits.

**Current Status:** End-to-End Voice-First Polish Complete — Includes the WisperFlow-ready voice greeting orb (`Caps Lock` dictation capture + auto-planning), Groq AI meal planning & dish recommendations, TheMealDB online lookup, interactive shopping list, actual INR expense tracking, exact paise-based group settlement, and persistent SQLite sessions.

---

## Architecture

- **Frontend (`frontend/`)**: React 18 + TypeScript + Vite SPA built with Tailwind CSS and Lucide icons. In production, static assets are served by Nginx on port `3000`, which also reverse-proxies `/api/` requests to the internal `backend` Docker service.
- **Backend (`backend/`)**: FastAPI REST service exposing versioned endpoints under `/api/v1`, structured into `api/`, `core/`, `db/`, `repositories/`, `schemas/`, and `services/`.
- **Database (`backend/app/db/`)**: SQLAlchemy 2.x with SQLite. Tables are created automatically during FastAPI startup (`lifespan`), and data is persisted across container restarts via the named `bazaarbol_data` Docker volume (`/app/data/bazaarbol.db`).
- **Zero-Key Startup**: Both services start with safe defaults and do not require a `.env` file or external API keys.

---

## Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide React
- **Backend**: Python 3.12, FastAPI, SQLAlchemy 2.x, Pydantic v2, Pydantic Settings, Uvicorn
- **Database**: SQLite
- **Deployment**: Docker, Docker Compose, Nginx

---

## Project Structure

```text
├── frontend/
│   ├── src/
│   │   ├── components/         # BrandMark, ConnectionBadge, Sidebar, WorkflowPipeline, SessionFormModal, SessionDetailModal
│   │   ├── constants/          # Workflow stage definitions & status options
│   │   ├── services/           # Live FastAPI client (health + sessions CRUD/stats/resume)
│   │   ├── types/              # TypeScript interfaces matching backend schemas
│   │   ├── App.tsx
│   │   ├── index.css
│   │   ├── main.tsx
│   │   └── vite-env.d.ts
│   ├── public/
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   ├── nginx.conf
│   └── Dockerfile
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── router.py
│   │   │   └── v1/
│   │   │       ├── health.py
│   │   │       └── sessions.py
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   └── exceptions.py
│   │   ├── db/
│   │   │   ├── database.py
│   │   │   └── models.py
│   │   ├── repositories/
│   │   │   └── session_repository.py
│   │   ├── schemas/
│   │   │   ├── health.py
│   │   │   └── session.py
│   │   ├── services/
│   │   │   ├── health_service.py
│   │   │   └── session_service.py
│   │   └── main.py
│   ├── tests/
│   │   ├── test_health.py
│   │   └── test_sessions.py
│   ├── pyproject.toml
│   ├── requirements.txt
│   └── Dockerfile
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

---

## Meal Session Data Model

Stored in the `meal_sessions` SQLite table (`backend/app/db/models.py`):

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `String(36)` (UUID) | Primary key, generated on backend |
| `title` | `String(200)` | Required, non-empty |
| `dish_name` | `String(200)` | Optional dish name |
| `meal_type` | `String(64)` | Optional (`breakfast`, `lunch`, `dinner`, `snack`, etc.) |
| `people_count` | `Integer` | Default `1`, validated `>= 1` |
| `budget` | `Float` | Optional, validated `>= 0` |
| `status` | `String(32)` | `planning` \| `shopping` \| `cooking` \| `completed` |
| `available_ingredients` | `JSON` | List of pantry items (`[]` default) |
| `recipe` | `JSON` (nullable) | Reserved & persisted for later milestones |
| `shopping_list` | `JSON` | List of items (`[]` default), persisted for later milestones |
| `expenses` | `JSON` | List of expenses (`[]` default), persisted for later milestones |
| `created_at` | `DateTime(tz)` | UTC creation timestamp |
| `updated_at` | `DateTime(tz)` | UTC timestamp updated automatically on edits |

---

## Database Persistence Configuration

- **Docker**: `docker-compose.yml` sets `DATABASE_URL=sqlite:////app/data/bazaarbol.db` and mounts the named volume `bazaarbol_data:/app/data` so sessions survive `docker compose down` / restarts.
- **Local Development**: When `DATABASE_URL` is unset, the backend defaults to `sqlite:///data/bazaarbol.db` inside `backend/` and creates the directory and SQLite tables automatically on startup.

---

## Quick Start with Docker

No `.env` file or API keys are required. From the repository root:

```bash
docker compose up --build
```

Once running:

- **Frontend Application**: http://localhost:3000
- **Backend Health Endpoint**: http://localhost:8000/api/v1/health
- **Backend Interactive API Docs**: http://localhost:8000/docs

To stop while preserving SQLite data:

```bash
docker compose down
```

---

## Local Development Instructions

### 1. Start the Backend (FastAPI + SQLite)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 2. Start the Frontend (Vite + React)

In a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

The Vite dev server runs at `http://localhost:5173` and proxies `/api/` requests to `http://127.0.0.1:8000`.

### 3. Run Tests & Production Build

Backend tests (uses isolated temporary SQLite databases via `tmp_path`):

```bash
cd backend
pytest -v
```

Frontend typecheck and production build:

```bash
cd frontend
npm run build
```

---

## API Endpoint Documentation

### Health

- **`GET /api/v1/health`** — Returns `{ "status": "healthy", "app": "BazaarBol", "version": "0.1.0" }`.

### AI Meal Planning (`/api/v1`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/ai/status` | Reports whether `GROQ_API_KEY` is configured on the backend (never leaks secrets) |
| `POST` | `/api/v1/sessions/quick-plan` | Extracts meal details from a pasted note, checks TheMealDB online, and saves a full AI plan |
| `POST` | `/api/v1/sessions/{session_id}/recommend` | Scenario B: Suggests 3–4 budget-fit, allergy-safe dishes from pantry & headcount |
| `POST` | `/api/v1/sessions/{session_id}/plan` | Scenario A/B: Checks online culinary data, classifies dish, optimizes budget, and saves plan |
| `GET` | `/api/v1/sessions/{session_id}/plan` | Retrieves persisted structured AI meal plan and classification for a session |

### Interactive Shopping List (`/api/v1/sessions/{session_id}/shopping-list`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/sessions/{session_id}/shopping-list` | Retrieve normalized shopping items (`?status=all\|pending\|purchased`) and progress summary |
| `POST` | `/api/v1/sessions/{session_id}/shopping-list/items` | Add a custom grocery item (`201 Created`) |
| `PATCH` | `/api/v1/sessions/{session_id}/shopping-list/items/{item_id}` | Edit item details or mark purchased with actual quantity and price |
| `DELETE` | `/api/v1/sessions/{session_id}/shopping-list/items/{item_id}` | Remove an item from the shopping list |

### Participants, Expenses & Settlement (`/api/v1/sessions/{session_id}`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/sessions/{session_id}/participants` | List participants in the session |
| `POST` | `/api/v1/sessions/{session_id}/participants` | Add a participant (case-insensitive duplicate protection) |
| `POST` | `/api/v1/sessions/{session_id}/participants/auto-setup` | Create initial `Member 1..N` participants when empty |
| `PATCH` | `/api/v1/sessions/{session_id}/participants/{participant_id}` | Rename a participant |
| `DELETE` | `/api/v1/sessions/{session_id}/participants/{participant_id}` | Remove a participant (blocked if they have recorded expenses) |
| `GET` | `/api/v1/sessions/{session_id}/expenses` | List recorded actual expenses |
| `POST` | `/api/v1/sessions/{session_id}/expenses` | Record an actual expense (`amount > 0`, validated payer & optional shopping item) |
| `PATCH` | `/api/v1/sessions/{session_id}/expenses/{expense_id}` | Update a recorded expense |
| `DELETE` | `/api/v1/sessions/{session_id}/expenses/{expense_id}` | Delete a recorded expense |
| `GET` | `/api/v1/sessions/{session_id}/expenses/summary` | Category totals, participant contributions, AI estimate vs actual diff, remaining budget |
| `GET` | `/api/v1/sessions/{session_id}/settlement` | Exact paise-based equal-split net balances and minimum practical transfer suggestions |

**Settlement Algorithm:** All INR amounts are converted to integer paise (`1 INR = 100 paise`) via `Decimal` (`ROUND_HALF_UP`). Remainder paise from uneven divisions are distributed deterministically so `sum(net_balances) == 0` always holds. Debtors and creditors are greedily matched from largest balance to produce minimal transfers with zero self-transfers.

### Meal Sessions (`/api/v1/sessions`)

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/v1/sessions` | Create a new meal session (`201 Created`) |
| `GET` | `/api/v1/sessions` | List saved sessions sorted newest first (`?status=`, `?limit=`, `?offset=`) |
| `GET` | `/api/v1/sessions/stats` | Aggregated statistics (`total_sessions`, `active_sessions`, `completed_sessions`, `total_budget`, `status_breakdown`) |
| `GET` | `/api/v1/sessions/{session_id}` | Get full session details (`404` if missing) |
| `PATCH` | `/api/v1/sessions/{session_id}` | Partial update of session details (`updated_at` refreshed automatically) |
| `PATCH` | `/api/v1/sessions/{session_id}/status` | Update workflow status (`planning`, `shopping`, `cooking`, `completed`) |
| `POST` | `/api/v1/sessions/{session_id}/resume` | Retrieve and resume an existing session without duplicating it |
| `DELETE` | `/api/v1/sessions/{session_id}` | Permanently delete a session (`404` if missing) |

#### Example Create Request

```bash
curl -X POST http://localhost:8000/api/v1/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Sunday Hostel Dinner",
    "dish_name": "Chicken Biryani",
    "meal_type": "dinner",
    "people_count": 4,
    "budget": 600,
    "available_ingredients": ["Rice", "Onion", "Chicken", "Oil"]
  }'
```

#### Example Status Update

```bash
curl -X PATCH http://localhost:8000/api/v1/sessions/<session_id>/status \
  -H "Content-Type: application/json" \
  -d '{"status": "shopping"}'
```

---

## Environment Variables

BazaarBol starts with built-in defaults without requiring a `.env` file. Copy `.env.example` to `.env` only if you want to override defaults:

| Variable | Default | Description |
| --- | --- | --- |
| `APP_NAME` | `BazaarBol` | Application name |
| `APP_VERSION` | `0.1.0` | API version string |
| `ENVIRONMENT` | `development` | Runtime environment label |
| `BACKEND_HOST` | `0.0.0.0` | Uvicorn bind host |
| `BACKEND_PORT` | `8000` | Backend listen port |
| `CORS_ORIGINS` | `http://localhost:3000,http://localhost:5173,...` | Comma-separated allowed origins |
| `CORS_ORIGIN_REGEX` | `https://[a-zA-Z0-9.-]+\.vercel\.app` | Regex matching hosted frontend origins (e.g. Vercel production & previews) |
| `DATABASE_URL` | `sqlite:///data/bazaarbol.db` (local) / `sqlite:////app/data/bazaarbol.db` (Docker) | SQLAlchemy database connection URL |
| `DATABASE_PATH` | `data/bazaarbol.db` | Fallback SQLite file path when `DATABASE_URL` is unset |
| `GROQ_API_KEY` | *(optional)* | Groq API key (server-side only; required only when invoking AI planning) |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Configurable Groq model supporting structured JSON output |
| `GROQ_API_BASE` | `https://api.groq.com/openai/v1` | Optional Groq OpenAI-compatible API base URL |
| `VITE_API_BASE_URL` | `/api/v1` | Frontend API base URL override |
