# CampusFix AI

## Problem Statement

Campus maintenance problems are often reported informally, which makes it difficult for facilities teams to understand, prioritize, and track them.

## Proposed Solution

CampusFix AI gives students a simple form for reporting an issue. The backend classifies and summarizes each report, stores it in SQLite, and exposes it through a small dashboard where staff can search, filter by priority and status, inspect the full report, mark work resolved or reopened, and remove reports.

## Features

- Submit an issue title, description, and location.
- Automatically produce a category, priority, and short summary.
- Dashboard with live totals for total, high priority, open, and resolved reports.
- Search across title, description, location, and summary.
- Filter by priority (`All`, `High`, `Medium`, `Low`) and status (`All`, `Open`, `Resolved`).
- Detail view for every report with the full description, AI summary, and timestamps.
- Mark resolved, reopen, and delete reports.
- Toast feedback for every action and inline error handling.
- Responsive layout with loading skeletons and empty states.
- Start with fictional demo reports on a fresh database.
- Optional Gemini analysis with a deterministic local fallback classifier. **Gemini is not required for the application to work.**

## Technical Implementation

The React/Vite frontend calls a FastAPI backend over HTTP. The backend validates requests with Pydantic, uses Gemini only when a backend API key is configured, and otherwise classifies issues locally using keywords and simple urgency rules. Issues and their analysis are stored in a single SQLite table with WAL mode enabled. The API key stays on the backend.

In development, Vite proxies `/issues`, `/stats`, `/health`, and `/analyze` to the backend, so no CORS or environment setup is required locally. In production, `VITE_API_URL` points the frontend at the deployed backend.

On first startup, the backend inserts four fictional reports into an empty database. A small `app_meta` table records that seeding happened, so restarts and multiple workers cannot insert duplicates. Existing databases are migrated in place (for example, the `resolved_at` column is added automatically).

## Project Structure

```text
.
├── backend/
│   ├── tests/
│   │   ├── conftest.py
│   │   ├── test_analyzer.py
│   │   ├── test_api.py
│   │   └── test_database.py
│   ├── analyzer.py
│   ├── database.py
│   ├── main.py
│   ├── models.py
│   ├── requirements-dev.txt
│   ├── requirements.txt
│   └── schemas.py
├── frontend/
│   ├── public/
│   │   └── favicon.svg
│   ├── src/
│   │   ├── components/
│   │   │   ├── IssueCard.jsx
│   │   │   ├── IssueDetail.jsx
│   │   │   ├── PriorityBadge.jsx
│   │   │   ├── StatCard.jsx
│   │   │   └── ToastStack.jsx
│   │   ├── hooks/
│   │   │   └── useDebouncedValue.js
│   │   ├── utils/
│   │   │   └── format.js
│   │   ├── api.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── styles.css
│   ├── .env.example
│   ├── index.html
│   ├── package-lock.json
│   ├── package.json
│   ├── vercel.json
│   └── vite.config.js
├── .env.example
├── .gitignore
├── README.md
└── render.yaml
```

## Setup Instructions

Requirements: Python 3.10+ and Node.js 18+.

Copy the example environment files:

```powershell
copy .env.example .env
copy frontend\.env.example frontend\.env.local
```

The root `.env` is optional for local development. Leave `GEMINI_API_KEY` empty to use the local classifier.

### Backend

From the project root, create and activate a virtual environment, then install dependencies:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```

The first run creates `backend/campusfix.db` and inserts the fictional demo issues.

Gemini is optional. To enable it, set `GEMINI_API_KEY` in the backend process environment before starting Uvicorn. You can optionally set `GEMINI_MODEL`; it defaults to `gemini-2.0-flash`. Keep the key on the backend and never put it in frontend code. Without a key, the local classifier is used.

### Frontend

In a second terminal, from the project root:

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. The Vite dev server proxies API calls to `http://127.0.0.1:8000`, so the frontend and backend are connected automatically.

To point the frontend at a different backend, set `VITE_API_URL` (for example in `frontend/.env.local`) before starting Vite. In production this variable is required.

### Tests

```powershell
cd backend
pip install -r requirements-dev.txt
python -m pytest
```

The suite covers the classifier, database lifecycle (create, resolve, reopen, delete, filters, stats), and the full API flow.

## Usage

- **Report an issue**: submit a title, description, and location. The analyzer returns a category, priority, and summary, and the report is stored immediately.
- **Admin dashboard**: see totals, search reports, filter by priority and status, open a report for full details, and mark it resolved, reopened, or deleted.
- **API docs**: <http://localhost:8000/docs>.

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | API name, version, and links |
| `GET` | `/health` | Check that the API and database are running |
| `GET` | `/stats` | Totals for total, high, medium, low, open, resolved, high_open |
| `GET` | `/issues` | List issues, newest first. Supports `priority`, `status`, and `search` query params |
| `GET` | `/issues/{id}` | Fetch a single issue |
| `POST` | `/issues` | Analyze and save an issue |
| `PATCH` | `/issues/{id}/resolve` | Mark an issue resolved (sets `resolved_at`) |
| `PATCH` | `/issues/{id}/reopen` | Reopen a resolved issue |
| `DELETE` | `/issues/{id}` | Delete an issue |
| `POST` | `/analyze` | Analyze an issue without saving it |

`POST /issues` and `POST /analyze` accept JSON with `title`, `description`, and `location`. Analysis returns a category (`Electrical`, `Network`, `Cleanliness`, `Water`, `Furniture`, or `Other`), a priority (`High`, `Medium`, or `Low`), and a short summary.

## AI and Fallback Logic

When `GEMINI_API_KEY` is configured, the backend asks Gemini for a JSON classification and validates the response. If the key is absent, the request fails, or the response is invalid, a warning is logged and the local classifier is used.

The fallback classifies reports from keywords and assigns:

- **High** for safety hazards (fire, smoke, sparks, exposed wires, gas, trapped people, injuries), major leaks or flooding, power loss, and whole-lab/campus-wide network outages.
- **Low** for explicitly minor or cosmetic reports, and for reports that match no category.
- **Medium** for other recognized maintenance issues.

No AI service is needed for local development or core app functionality.

## Deploy to Vercel + Render

### 1) Deploy the backend on Render

- Import this repository into Render.
- Create a web service with root directory `backend` (or use the included `render.yaml`).
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT --workers 1`
- Health check path: `/health`

Add environment variables:

```text
GEMINI_API_KEY=your_key_if_you_have_one
GEMINI_MODEL=gemini-2.0-flash
CORS_ORIGINS=https://your-vercel-app.vercel.app,http://localhost:5173,http://127.0.0.1:5173
```

`CORS_ORIGINS` is a comma-separated allowlist. Requests from any `*.vercel.app` origin are also accepted so preview deployments work.

> **Persistence:** Render free instances have an ephemeral filesystem, so the SQLite file resets on every deploy or restart. To keep data, upgrade the instance type, attach a disk at `/var/data`, and set `DATABASE_PATH=/var/data/campusfix.db`. The `render.yaml` file contains a commented example. Keep the worker count at `1` while using SQLite.

### 2) Deploy the frontend on Vercel

- Import the `frontend` folder as the project root.
- Set the environment variable:

```text
VITE_API_URL=https://your-render-service.onrender.com
```

- Build command: `npm run build`
- Output directory: `dist`

### 3) Confirm the deployed flow

- Submit a new issue through the frontend.
- Confirm it appears in the dashboard, filters, and detail view.
- Keep the API key on the backend only; never expose it in the frontend.

## Technologies Used

- React 18, Vite, and plain CSS
- Python, FastAPI, and Pydantic
- SQLite (WAL mode)
- Optional Gemini API integration
- Pytest for backend tests

## Limitations

- The fallback uses keywords and simple rules; it is not a general-purpose AI model.
- The dashboard is a demo admin view and does not include authentication or role permissions.
- The application does not yet notify facilities staff or assign work to teams.
- SQLite is a single-file database; use a managed database for multi-instance deployments.

## Future Scope

- Add campus accounts and staff permissions.
- Support photos, comments, and assignment to facilities teams.
- Track resolution times and notify students about updates.
- Improve classifier evaluation with anonymized campus reports.
