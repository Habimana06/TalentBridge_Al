# TalentBridge AI

**Intelligent learning, certification, and hiring opportunities** in one multi-role platform. This README is structured so you can paste sections into thesis reports, Wiki pages, or diagram tools (e.g. Mermaid-supporting editors).

---

## 1. Purpose and scope

| Aspect | Description |
|--------|-------------|
| **Problem** | Learners need structured tracks; instructors need AI-assisted content; employers need jobs and candidate tooling; admins need oversight. |
| **Solution** | A single web app with **JWT + role-based access**, **REST API**, **MySQL persistence**, and a **central AI service** (with optional external providers). |
| **Out of scope (typical)** | Native mobile apps, SSO enterprise IdP integration (unless you add it), payroll/ATS deep integrations unless extended. |

**Primary roles:** `learner`, `instructor`, `employer`, `admin`. Legacy text may still mention `mentor`; the backend treats `mentor` like `instructor` where applicable.

---

## 2. System context (who talks to whom)

High-level actors and dependencies. Copy into documentation generators that support **Mermaid**.

```mermaid
flowchart LR
  subgraph users [People]
    L[Learner]
    I[Instructor]
    E[Employer]
    A[Admin]
  end

  subgraph platform [TalentBridge Platform]
    FE[Web UI - React Vite]
    API[REST API - Express]
    DB[(MySQL)]
  end

  subgraph external [External services]
    AI[LLM APIs - Groq OpenAI Gemini etc]
    MAIL[SMTP - optional]
  end

  L --> FE
  I --> FE
  E --> FE
  A --> FE
  FE -->|HTTPS JSON /api| API
  API --> DB
  API --> AI
  API --> MAIL
```

---

## 3. Containers (deployment view)

Docker Compose wires three containers: **frontend**, **backend**, **db**. Persistent MySQL data uses a named volume.

```mermaid
flowchart TB
  Browser[Browser on host]

  subgraph docker [Docker host]
    FE[talentbridge_frontend :5173]
    BE[talentbridge_backend :5000]
    DB[(talentbridge_db MySQL 8)]

    FE -->|"VITE dev server"| Browser
    Browser -->|"API calls"| BE
    BE -->|"mysql2"| DB
  end
```

---

## 4. Backend layering (logical architecture)

Requests flow through **routes → middleware (auth / roles / AI logging) → controllers → services (e.g. AI) → MySQL**.

```mermaid
flowchart TB
  R[Routes /api/...]
  MW_Auth[authenticate JWT]
  MW_Role[authorize role]
  MW_AI[aiLogger - optional usage row]
  C[Controllers]
  S[Services - aiService SMTP helpers]
  P[(mysql2 pool)]

  R --> MW_Auth
  MW_Auth --> MW_Role
  MW_Role --> MW_AI
  MW_AI --> C
  C --> S
  C --> P
  S --> P
```

**Important files**

| Layer | Location |
|-------|----------|
| HTTP app | `backend/src/app.js` (CORS, JSON, `/health`, `/api` mount) |
| Route map | `backend/src/routes/index.js` |
| DB pool + schema bootstrap | `backend/src/config/db.js` (`ensureSchema` on startup) |
| AI orchestration | `backend/src/services/aiService.js` |
| JWT validation | `backend/src/middlewares/authMiddleware.js` |
| Role checks | `backend/src/middlewares/roleMiddleware.js` |
| AI usage rows | `backend/src/middlewares/aiLoggerMiddleware.js` → `ai_usage_logs` |

---

## 5. Frontend structure (for UI documentation)

| Area | Role |
|------|------|
| `frontend/src/App.jsx` | Router + protected routes by role |
| `frontend/src/context/AuthContext.jsx` | Session in `localStorage` |
| `frontend/src/services/api.js` | Axios base URL + `Authorization: Bearer` |
| `frontend/src/pages/*` | Role dashboards, AI flows, admin |
| Env | `frontend/.env` → `VITE_API_BASE_URL` (e.g. `http://localhost:5000/api`) |

---

## 6. Typical request sequences

### 6.1 Login and JWT

```mermaid
sequenceDiagram
  participant U as Browser
  participant FE as Frontend
  participant API as Backend
  participant DB as MySQL

  U->>FE: Submit email password
  FE->>API: POST /api/auth/login
  API->>DB: SELECT user bcrypt verify
  API-->>FE: JWT + user payload
  FE->>FE: Store session localStorage set Authorization header
```

### 6.2 Authenticated AI call (conceptual)

```mermaid
sequenceDiagram
  participant FE as Frontend
  participant API as Backend
  participant AIS as aiService
  participant DB as MySQL

  FE->>API: POST /api/ai/lesson Bearer JWT
  API->>DB: Validate user role
  API->>AIS: generate payload
  AIS-->>API: model output optional
  API->>DB: INSERT ai_generated_contents INSERT ai_usage_logs
  API-->>FE: JSON result
```

---

## 7. Data model overview (conceptual ER)

Bootstrap creates core tables via `ensureSchema()` in `backend/src/config/db.js`. Additional DDL may exist in `backend/database/schema.sql` (reference / manual installs).

**Entities (high level)**

| Domain | Tables (representative) |
|--------|-------------------------|
| Identity | `users` (roles, approval, blocking, optional 2FA fields, profile JSON) |
| Learning | `tracks`, `track_enrollments`, `quiz_attempts`, `ai_generated_contents` |
| Hiring | `opportunities`, `opportunity_applications`, `opportunity_views` |
| Support | `support_tickets`, `support_messages` |
| Observability | `ai_usage_logs` |
| Certificates | `certificates` (see `schema.sql` and certificate flows) |

For a **draw.io / ERD** export, use Mermaid ER (adjust column names to match `db.js` / `schema.sql`):

```mermaid
erDiagram
  users ||--o{ tracks : instructs
  users ||--o{ track_enrollments : learner
  tracks ||--o{ track_enrollments : enrollment
  users ||--o{ opportunities : posts
  opportunities ||--o{ opportunity_applications : has
  users ||--o{ opportunity_applications : applies
  users ||--o{ ai_usage_logs : generates
  users ||--o{ certificates : earns
```

---

## 8. REST API surface (grouped)

Base path: **`/api`**. Auth required unless noted.

| Prefix | Audience | Purpose |
|--------|----------|---------|
| `/api/auth/*` | Public / user | Register, login, 2FA step, admin registration gate |
| `/api/ai/*` | Instructor employer learner admin | Lessons, quizzes, resume, grading, jobs, matching (role-guarded per route) |
| `/api/certificates/*` | Learner flows + public verify | Issue, eligibility, verification by hash |
| `/api/admin/*` | Admin only | Dashboard, analytics, AI oversight, users, tracks, opportunities, reports |
| `/api/catalog/*` | Mixed | Public / catalog content as implemented |
| `/api/me/*` | Authenticated | Profile, learner progress, certificates PDF, etc. |
| `/api/support/*` | Authenticated | Tickets and messaging |

Health check (no `/api` prefix): **`GET /health`**.

Representative AI routes (`POST`, JWT): `/api/ai/lesson`, `/api/ai/quiz`, `/api/ai/resume-analysis`, `/api/ai/project-review`, `/api/ai/project-auto-grade`, `/api/ai/job-description`, `/api/ai/candidate-match`, `/api/ai/run-code`. See `backend/src/routes/aiRoutes.js` for the authoritative list.

---

## 9. Configuration

### Backend (`backend/.env`)

| Variable | Purpose |
|----------|---------|
| `PORT` | API port (default 5000) |
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_PORT` | MySQL connection (Compose overrides `DB_HOST` to service name `db`) |
| `DATABASE_URL` | Optional single URI alternative to discrete DB vars |
| `JWT_SECRET` | Signing key for JWTs (required for login/session) |
| `AI_PROVIDER`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY` | AI backends as used by `aiService` |
| `SMTP_*` | Optional transactional email |

### Frontend (`frontend/.env`)

| Variable | Example |
|----------|---------|
| `VITE_API_BASE_URL` | `http://localhost:5000/api` |

---

## 10. Running the system

### Option A — Docker Compose (recommended)

From the repository root:

```bash
docker compose up --build
```

| Service | URL / port |
|---------|------------|
| Frontend | `http://localhost:5173` |
| Backend API | `http://localhost:5000` |
| DB | Internal to Docker (`db:3306`); data persisted in volume `mysql_data` |

Compose loads **`./backend/.env`** into the backend container and sets **`DB_HOST=db`** explicitly.

### Option B — Local Node + MySQL

1. **MySQL:** create database (e.g. `talent_bridge`).
2. **Backend:** `cd backend`, copy `.env.example` to `.env`, `npm install`, `npm run dev`. On startup, `ensureSchema()` creates/updates tables.
3. **Frontend:** `cd frontend`, set `VITE_API_BASE_URL`, `npm install`, `npm run dev`.

Optional reference SQL: `backend/database/schema.sql`.

---

## 11. Quick verification checklist

Useful when writing acceptance tests or documenting “definition of ready”:

1. **`GET http://localhost:5000/health`** → `{ "status": "ok", ... }`
2. **Register first admin** (only when no admin exists) via `POST /api/auth/register` with `role: "admin"` or use admin onboarding rules in UI.
3. **Login** `POST /api/auth/login` → JWT returned.
4. **Admin dashboard** `GET /api/admin/dashboard` with `Authorization: Bearer <token>`.

---

## 12. Diagram export tips

- **GitHub / GitLab / Notion**: paste Mermaid blocks as fenced ` ```mermaid ` code.
- **[Mermaid Live Editor](https://mermaid.live)**: paste → export PNG/SVG.
- **PlantUML / draw.io**: use this README as narrative; redraw ERD from `db.js` + `schema.sql` for precise columns.
- **Thesis / Word**: export SVG from Mermaid, insert figures with captions referencing section numbers above.

---

## 13. Project structure reference

```text
TalentBridge/
  docker-compose.yml
  README.md

  backend/
    server.js
    src/
      app.js
      config/db.js          # Pool + ensureSchema()
      controllers/
      middlewares/
      routes/
      services/aiService.js
    database/schema.sql      # Reference DDL

  frontend/
    src/
      App.jsx
      pages/
      components/
      context/
      services/api.js
    .env
```

---

## 14. Security notes for documentation

- Never commit real `.env` secrets; rotate leaked keys immediately.
- Run production behind HTTPS, tighten CORS, and use strong `JWT_SECRET`.
- Admin routes require both **valid JWT** and **role admin** (`authenticate` + `authorize("admin")`).

---

_Last updated README content aligns with Compose-based dev (ports 5173 / 5000) and programmatic schema in `ensureSchema()`._
