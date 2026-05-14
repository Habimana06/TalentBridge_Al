# Talent Bridge — Full Project Documentation  
**Course:** SENG 8240 — Best Programming Practices and Design Patterns  
**Academic year:** 2025/2026, Semester II  
**Deliverable:** Software + documentation (aligned with faculty marking guide)

This document replaces or supplements an incomplete Word draft. **Figures:** A **system context illustration** was generated during documentation work; if your IDE saved it under the project’s `assets` folder, use `TalentBridge_Architecture_Figure.png` there, otherwise export your own from the Mermaid “Component diagram” (Figure F) at [mermaid.live](https://mermaid.live). **Diagrams below** use Mermaid — render in VS Code (Mermaid preview), GitHub, or export PNG/SVG from mermaid.live for Word.

---

## Table of contents

1. [Phase 1 — Analysis & design (OOAD)](#phase-1--analysis--design-ooad)
2. [Phase 2 — Software prototype](#phase-2--software-prototype)
3. [Phase 3 — Docker & version control](#phase-3--docker--version-control)
4. [Phase 4 — Software test plan](#phase-4--software-test-plan)
5. [Design patterns used](#design-patterns-used)
6. [Traceability to marking rubric](#traceability-to-marking-rubric)

---

## Phase 1 — Analysis & design (OOAD)

### 1.1 Topic and case study

| Field | Content |
|--------|---------|
| **Project title** | Talent Bridge — AI-assisted skills learning and talent matching |
| **Case study organisation** | A mid-size **training & HR technology company** (“SkillBridge Training Ltd.”) that delivers structured learning tracks, verifies competence with quizzes and projects, issues digital certificates, and connects qualified learners to employer opportunities. |
| **Problem domain** | Manual curriculum production is slow; tracking learner progress across topics is fragmented; employers need trustworthy signals (scores, certificates) before interviews. |

### 1.2 Problem statement (brief)

SkillBridge’s instructors spend excessive time authoring lessons and assessments. Learners lack a single portal for **tracks**, **topic quizzes**, **resume analysis**, and **job opportunities**. Employers need a pipeline from **published roles** to **applications** with basic screening. Administrators need **user oversight**, **support tickets**, and **analytics**. Talent Bridge addresses this by combining a **React** SPA, a **Node.js (Express)** API, **MySQL** persistence, **Docker** packaging, and **AI services** for lesson/quiz generation and CV insights.

### 1.3 Figure A — Functional diagram (internal working of the case study company)

Shows how business functions map to the main system capabilities.

```mermaid
flowchart TB
  subgraph Company["SkillBridge Training Ltd. — business functions"]
    BF1[Curriculum design & track authoring]
    BF2[Enrollment & progress monitoring]
    BF3[Assessment & certification]
    BF4[Career services & employer matching]
    BF5[Platform governance & support]
  end

  subgraph System["Talent Bridge — software mapping"]
    S1[Instructor: tracks, AI lessons/quizzes, certificates]
    S2[Learner: enroll, learn, quiz, resume AI]
    S3[Quiz engine + certificates + PDF]
    S4[Employer: opportunities, applications, AI job posts]
    S5[Admin: users, tracks, support, reports]
  end

  BF1 --> S1
  BF2 --> S2
  BF3 --> S3
  BF4 --> S4
  BF5 --> S5
```

### 1.4 Figure B — Use case diagram

Actors and goals reflect the implemented roles in the application (`learner`, `instructor`, `employer`, `admin`, `mentor` where applicable).

```mermaid
flowchart LR
  Learner((Learner))
  Instructor((Instructor))
  Employer((Employer))
  Admin((Admin))
  Mentor((Mentor))

  UC1[Browse / enroll in tracks]
  UC2[Study topics and lessons]
  UC3[Take quizzes and view scores]
  UC4[Request / download certificate]
  UC5[Resume analysis AI]
  UC6[Browse / apply to opportunities]
  UC7[Support tickets]

  UC8[Create / edit tracks]
  UC9[Generate AI lessons / quizzes]
  UC10[Review quiz attempts]
  UC11[Approve / reject certificates]

  UC12[Post opportunities manual or AI]
  UC13[Review applications / candidates]

  UC14[Manage users / approvals]
  UC15[Analytics / reports]
  UC16[Support center]

  UC17[Review / grade mentor items]

  Learner --- UC1
  Learner --- UC2
  Learner --- UC3
  Learner --- UC4
  Learner --- UC5
  Learner --- UC6
  Learner --- UC7
  Instructor --- UC8
  Instructor --- UC9
  Instructor --- UC10
  Instructor --- UC11
  Employer --- UC12
  Employer --- UC13
  Admin --- UC14
  Admin --- UC15
  Admin --- UC16
  Mentor --- UC17
```

### 1.5 Figure C — Class diagram (conceptual domain + key technical classes)

Domain entities align with MySQL tables; technical layer shows Express/React separation.

```mermaid
classDiagram
  direction TB

  class User {
    +int id
    +string name
    +string email
    +string role
  }

  class Track {
    +int id
    +string title
    +int instructorId
    +json curriculum
    +int passMark
  }

  class TrackEnrollment {
    +int id
    +int trackId
    +int learnerId
    +decimal progressPercent
    +json topicState
    +string certificateStatus
  }

  class QuizAttempt {
    +int id
    +int enrollmentId
    +int learnerId
    +json answers
    +decimal totalScore
    +string status
  }

  class Certificate {
    +int id
    +int learnerId
    +string certificateId
    +string uniqueHashId
  }

  class Opportunity {
    +int id
    +int employerId
    +string title
    +string status
  }

  class OpportunityApplication {
    +int id
    +int opportunityId
    +int applicantId
  }

  User "1" --> "*" Track : instructs
  User "1" --> "*" TrackEnrollment : learns
  Track "1" --> "*" TrackEnrollment
  TrackEnrollment "1" --> "*" QuizAttempt
  User "1" --> "*" Certificate
  User "1" --> "*" Opportunity : owns
  Opportunity "1" --> "*" OpportunityApplication
  User "1" --> "*" OpportunityApplication : applies

  class ExpressApp {
    +useMiddleware()
    +mountRoutes()
  }

  class CatalogController {
    +listTracks()
    +enroll()
    +submitQuizAttempt()
  }

  class AiService {
    +generateLesson()
    +generateQuiz()
  }

  ExpressApp ..> CatalogController : routes
  CatalogController ..> AiService : uses
  CatalogController ..> Track : persists via SQL
```

### 1.6 Figure D — Activity diagram (learner: enroll → complete topic quiz → certificate request)

```mermaid
flowchart TD
  A[Login / register] --> B[Browse catalog tracks]
  B --> C{Enroll in track?}
  C -- No --> B
  C -- Yes --> D[Open My Learning]
  D --> E[Study lessons in order]
  E --> F{Topic quiz required?}
  F -- No --> G[Update progress]
  F -- Yes --> H[Start quiz attempt]
  H --> I[Answer questions / run code items]
  I --> J[Submit attempt]
  J --> K{Score >= pass mark?}
  K -- No --> L[Retake with new variant optional]
  L --> H
  K -- Yes --> M[Track completion / certificate pending]
  M --> N[Instructor approves certificate]
  N --> O[Certificate stored + learner downloads PDF]
```

### 1.7 Figure E — Sequence diagram (AI quiz generation and attempt submission)

```mermaid
sequenceDiagram
  participant Ins as Instructor browser
  participant API as Express REST API
  participant Ctrl as aiController + catalogController
  participant Svc as aiService
  participant DB as MySQL

  Ins->>API: POST generate quiz (track context)
  API->>Ctrl: validate user + track ownership
  Ctrl->>Svc: generateQuiz(payload)
  Svc-->>Ctrl: JSON quiz body
  Ctrl->>DB: INSERT ai_generated_contents
  Ctrl-->>Ins: 201 content id

  participant Learner as Learner browser
  Learner->>API: POST start quiz attempt
  API->>DB: INSERT quiz_attempts
  API-->>Learner: attempt id + quiz payload

  Learner->>API: POST submit attempt + answers
  API->>DB: UPDATE quiz_attempts, scores, status
  API-->>Learner: result + totals
```

### 1.8 Figure F — Component diagram (deployment-oriented)

```mermaid
flowchart TB
  subgraph Client
    FE[React SPA Vite]
    FEctx[AuthContext + api client]
  end

  subgraph Server
    BE[Node.js Express]
    R1[authRoutes]
    R2[catalogRoutes]
    R3[aiRoutes]
    R4[meRoutes adminRoutes supportRoutes certificateRoutes]
    MW[authMiddleware roleMiddleware errorMiddleware]
    BE --> MW
    MW --> R1
    MW --> R2
    MW --> R3
    MW --> R4
  end

  subgraph Data
    MYSQL[(MySQL 8)]
  end

  subgraph External
    LLM[External LLM APIs via aiService]
  end

  FE --> FEctx
  FEctx -->|HTTPS JSON /api| BE
  BE --> MYSQL
  R3 --> LLM
```

**Suggested placement in Word:** Figure A after problem statement; Figures B–F in a “Design” section with one diagram per page where possible.

---

## Phase 2 — Software prototype

### 2.1 Summary of the prototype

Talent Bridge is an **experimental full-stack prototype**: learners consume **tracks** with **AI-generated or curated lessons**, complete **quizzes** (including code execution paths where implemented), request **certificates**, use **resume analysis**, and apply to **opportunities**. Instructors manage **tracks**, trigger **AI lesson/quiz** generation, review **submissions** and **certificate requests**. Employers manage **job postings** and **applications**. Admins oversee **users**, **content**, **support**, and **reports**.

### 2.2 Screens, layout, and design

| Area | Description |
|------|-------------|
| **Shell** | `AppShell` + sidebar: role-aware navigation, consistent spacing (Tailwind-style utility classes in components). |
| **Auth** | `LoginPage`, `RegisterPage`: forms, validation feedback, redirect to role dashboard. |
| **Learner** | `TracksPage`, `LearnerMyLearningPage`, `LearnerCertificatesPage`, `LearnerResumePage`, `OpportunitiesPage`, etc. |
| **Instructor** | `InstructorDashboardPage`, `InstructorMyTracksPage`, `InstructorLessonAIPage`, `InstructorQuizAIPage`, `InstructorCertificatesPage`. |
| **Employer** | Dashboard, AI/manual post flows, candidates list. |
| **Admin** | Users, tracks, opportunities, analytics, support center. |

**Colours / typography:** UI uses a coherent light theme (slate neutrals + teal accents) across dashboards and cards; buttons use shared `Button` component variants.

### 2.3 Input processing

- **Login / register:** JSON payloads to `/api/auth/*`; JWT stored client-side; `ProtectedRoute` gates routes by role.
- **Search / filters:** Catalog and admin lists use query parameters where implemented (tracks, users, opportunities).
- **Forms:** Opportunity posting, support tickets, profile updates — validated on client and server.

### 2.4 Basic workflows and links between screens

- **Login → dashboard → logout:** `LoginPage` → role-specific dashboard (`/admin/dashboard`, `/instructor/dashboard`, `/employer/dashboard`, or `/dashboard` for learner) → session cleared on logout.
- **Learner journey:** Home → Register → Dashboard → Tracks → Enroll → My Learning → Quiz modal → Certificates.
- **Instructor journey:** Dashboard → My Tracks → AI tools → completion / certificate panels.

### 2.5 Simulated / real database responses

The API uses **MySQL** with `ensureSchema()` on server start so the prototype behaves like a persistent system: enrollments, quiz attempts, certificates, opportunities, and applications are stored and queried with realistic constraints (FKs, unique enrollments per track/learner).

---

## Phase 3 — Dockerizing and version control

### 3.1 How the application is dockerized

- **`docker-compose.yml`** defines three services:
  - **`db`:** `mysql:8` with volume `mysql_data`, health check `mysqladmin ping`.
  - **`backend`:** built from `./backend` Dockerfile (`NODE_IMAGE` build arg, default `node:20`); exposes **5000**; depends on healthy DB; loads `backend/.env`.
  - **`frontend`:** built from `./frontend`; runs `npm run dev -- --host 0.0.0.0 --port 5173`; depends on backend.

**Portable unit:** Images bundle Node runtime + app code; DB data survives in a named volume. **Exam question readiness:** Explain build args (`DOCKER_NODE_IMAGE` mirror), `depends_on` + health condition, env separation, and port mapping.

### 3.2 Version control and environment capture

- **Git** repository should include: `backend/`, `frontend/`, `docker-compose.yml`, Dockerfiles, `backend/database/schema.sql`, `.env.example` (if provided), and this documentation.
- **Environment:** `backend/.env` for secrets (`JWT_SECRET`, API keys); never commit real secrets. `DB_HOST=db` in compose overrides local host for containers.

---

## Phase 4 — Software test plan

### 4.1 Goals of testing (aligned with requirements)

| Goal ID | Goal | Requirement alignment |
|---------|------|------------------------|
| G1 | Verify authentication and **role-based access** | Security / multi-role product |
| G2 | Verify **track enrollment** and progress updates | Core learner flow |
| G3 | Verify **quiz lifecycle** (start, run code if any, submit, score) | Assessment integrity |
| G4 | Verify **certificate approval** and persistence | Trust / compliance |
| G5 | Verify **employer opportunity** CRUD and applications | Marketplace flow |
| G6 | Verify **error handling** (4xx/5xx) and API contracts | Robustness |

### 4.2 Features to be tested

- Auth: register, login, logout, protected routes.
- Catalog: list tracks, enroll, my enrollments, quiz endpoints, certificate review.
- AI: lesson/quiz generation endpoints (with mock or test keys in non-prod).
- Me: profile, certificates list, PDF download path.
- Admin: user list, approvals, support.
- Docker: compose up, health endpoint `/health`, DB connectivity.

### 4.3 Sample test cases (normal paths)

| ID | Feature | Preconditions | Steps | Expected |
|----|---------|---------------|-------|----------|
| TC-A1 | Login | Valid user | POST `/api/auth/login` with email/password | 200 + JWT payload |
| TC-A2 | Protected route | No token | GET `/api/me/profile` | 401 |
| TC-L1 | Enroll | Learner token, track id | POST enroll | 201/200, enrollment row |
| TC-L2 | Quiz submit | Active attempt | Submit answers JSON | `status` passed/failed, numeric scores |
| TC-I1 | Certificate approve | Instructor token, pending enrollment | PUT `/api/catalog/tracks/:id/enrollments/:eid/certificate` approve true | 200, `certificates` row if schema present |
| TC-E1 | Opportunity | Employer token | POST create opportunity | 201, listable |
| TC-D1 | Health | Containers up | GET `/health` | JSON healthy |

### 4.4 Tools / methods for tracking issues

- **GitHub Issues** or faculty template: title, severity, steps, expected vs actual, environment (Docker vs local), log snippet.
- **Manual test checklist** per release (copy table above).
- Optional: **Postman collection** for regression of `/api/*`.

---

## Design patterns used

| Pattern / practice | Where in Talent Bridge | Why it matters |
|--------------------|-------------------------|----------------|
| **Layered architecture** | `routes` → `controllers` → `services` → `config/db` | Single responsibility per layer; easier testing and changes. |
| **Middleware chain** | Express `authenticate`, `authorize`, `aiLogger`, `errorHandler` | Cross-cutting auth, logging, and errors without duplicating code in every handler. |
| **Front-controller / router module** | `routes/index.js` mounts feature routers | Central API surface under `/api`. |
| **Module pattern** | ES modules per feature file | Encapsulation and tree-shaking friendly structure. |
| **Context API (React)** | `AuthContext` for session | Global auth state without prop drilling. |
| **Guard / proxy pattern** | `ProtectedRoute` | Declarative RBAC in the UI router. |

*Note:* Classic GoF patterns (e.g. Abstract Factory) are not always named explicitly in JavaScript codebases; the **middleware pipeline** and **layered MVC-like structure** are the primary demonstrable patterns for this stack.

---

## Traceability to marking rubric

| Phase | Rubric item | Where addressed in this document |
|-------|-------------|----------------------------------|
| **1** | Topic & case study | §1.1 |
| **1** | Functional diagram | Figure A §1.3 |
| **1** | Problem statement | §1.2 |
| **1** | Use case / class / activity / sequence / component | Figures B–F §1.4–1.8 |
| **2** | Prototype summary, UI, workflows, DB | §2.1–2.5 |
| **2** | Best practices (names, structure, comments) | Codebase + §Design patterns |
| **2** | Design patterns | §Design patterns |
| **3** | Dockerization | §3.1 |
| **3** | VCS & environment | §3.2 |
| **4** | Test plan goals, features, cases, tracking | §4.1–4.4 |

---

## How to use this file with your `.docx`

1. Open this `.md` in VS Code; export Mermaid diagrams from [mermaid.live](https://mermaid.live) as **PNG** and insert into Word as **Figure 1, 2, …** with captions.
2. Insert your exported **architecture PNG** (from Figure F or from the generated figure in the IDE assets folder, if present) as **cover image** or **Figure A (system context)**.
3. Replace “SkillBridge Training Ltd.” with your **actual** registered company name if your faculty requires a real named client.
4. Add **screenshots** of Login, My Learning, Instructor tracks, and Docker Desktop running compose — Phase 2 explicitly marks screens and journeys.

---

*End of document.*
