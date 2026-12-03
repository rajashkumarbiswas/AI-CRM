# AI-Powered CRM System

A multi-tenant CRM that combines customer, lead, deal, task and communication management with
explainable AI lead scoring, a natural-language sales assistant, workflow automation, live
notifications and reports.

Course project: CSE-3200 Advanced Programming Laboratory, North Western University.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js (App Router), JavaScript, Tailwind CSS v4, recharts, @dnd-kit |
| Backend | Python, Django, Django REST Framework |
| Database | MongoDB (Atlas) through MongoEngine |
| Real-time | Server-Sent Events (SSE) |
| AI | Built-in rule engine, optional LLM (Gemini, Anthropic or OpenAI) |

## Features

- **Customers:** profiles, multiple contacts, tags, status segments, notes, duplicate detection, CSV import/export
- **Leads:** stages (New to Converted/Lost), source and owner, duplicate detection, lead-to-customer conversion, CSV import/export
- **Deals:** multiple pipelines, drag-and-drop Kanban, value, probability, products, discount and tax, stage history
- **Tasks and calendar:** follow-ups, calls, meetings, deadlines, reminders, assignment, monthly calendar
- **Communications:** email, call, SMS, WhatsApp, chat, notes and meetings in one customer timeline
- **AI:** explainable lead scoring (High/Medium/Low), sales assistant chat, follow-up recommendations, sentiment and intent analysis, summaries, email drafts
- **Automation:** trigger-based and scheduled rules (for example: lead score above 80 then assign, create task, notify manager)
- **Notifications:** live bell and toasts over SSE, plus a full list
- **Audit log:** login history, record changes, deletions, permission changes, exports
- **Dashboard and reports:** key metrics, charts, eight reports with CSV, Excel and PDF export
- **RBAC:** 8 default roles, 9 modules, 8 actions (View, Create, Edit, Delete, Export, Assign, Approve, Manage), editable matrix
- **Multi-tenant:** every record belongs to a company, and every query is filtered by the signed-in user's company
- **Security:** JWT, password hashing, rate limiting, input validation, formula-injection-safe exports

## Project layout

```
backend/    Django project (config/), accounts app (auth, roles), crm app (all modules)
frontend/   Next.js app (app/, components/, lib/)
```

## Run it locally (Windows, PowerShell)

Requirements: Python 3.12+, Node.js 20+, and a MongoDB Atlas database.

### 1. Backend

```powershell
cd backend
python -m venv venv
venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Copy `backend/.env.example` to `backend/.env` and fill in the values (see "Environment variables").

```powershell
python manage.py runserver
```

Health check: http://127.0.0.1:8000/api/health/ should show `"mongodb":"connected"`.

### 2. Frontend

Create `frontend/.env.local`:

```
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api
```

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:3000 (not 127.0.0.1, because CORS allows only localhost:3000) and press
"Create a workspace" to register your company. The first user becomes the Super Admin.

## Environment variables (`backend/.env`)

| Name | Purpose |
|---|---|
| MongoDB connection | Atlas connection string (see `.env.example` for the exact name) |
| `JWT_SECRET` | 64 hex characters. Generate: `python -c "import secrets; print(secrets.token_hex(32))"` |
| `JWT_EXPIRES_HOURS` | Token lifetime, for example `12` |
| `AI_PROVIDER` | Optional: `gemini`, `anthropic` or `openai` |
| `AI_API_KEY` | Optional: key of that provider |
| `AI_MODEL` | Optional: model name from the provider's docs |

Never commit `.env` or `.env.local`. Without the `AI_*` values the app runs in rules mode:
scoring, analysis, drafts and the assistant all work with built-in logic. With them, the assistant,
summaries and email drafts use the language model, and fall back to rules if a call fails.

## Tests

```powershell
cd backend
venv\Scripts\Activate.ps1
python manage.py test crm
```

The tests run on an in-memory fake MongoDB (mongomock). They never touch Atlas.

## API overview

All endpoints are under `/api/` and need `Authorization: Bearer <token>` except register, login and health.

| Area | Endpoints |
|---|---|
| Auth | `POST auth/register/`, `POST auth/login/`, `GET auth/me/` |
| Customers | `customers/`, `customers/<id>/`, `customers/<id>/timeline/`, `customers/import/`, `customers/export/` |
| Leads | `leads/`, `leads/<id>/`, `leads/<id>/convert/`, `leads/import/`, `leads/export/` |
| Deals | `pipelines/`, `deals/`, `deals/<id>/`, `deals/<id>/move/` |
| Work | `tasks/`, `tasks/<id>/complete/`, `communications/`, `activities/`, `team/` |
| AI | `ai/status/`, `ai/score-leads/`, `ai/leads/<id>/explain/`, `ai/recommendations/`, `ai/assistant/`, `ai/customers/<id>/analysis/`, `ai/draft/` |
| System | `notifications/` (+ `stream/`, `mark-read/`), `audit-logs/`, `automation/rules/`, `automation/runs/`, `automation/run/` |
| Admin | `users/`, `roles/`, `reports/`, `reports/<name>/?file=csv|xlsx|pdf`, `dashboard/` |

## Known limitations

- Automation has no email or SMS sending. It creates in-app notifications and tasks only.
- Scheduled automation runs lazily (every 10 minutes while someone is signed in, or with "Run now"). A production setup should use a real scheduler.
- Email, WhatsApp, SMS and calendar integrations are not connected. Communications are logged by hand.
- PDF reports do not render Bengali text. Use CSV or Excel.
- The SSE stream holds one connection per open browser tab.