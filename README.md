# TaskFlow

TaskFlow is a full-stack project and task management app built with the MERN stack. Teams can organize projects, assign and track tasks, filter work, and discuss tasks with comments. This repository also documents a security-focused review of an intentionally imperfect starter codebase and the fixes implemented in response.

> **Project type:** portfolio and local-training application. It is not a production deployment template.

## Contents

- [Overview](#overview)
- [Features and workflow](#features-and-workflow)
- [Project journey](#project-journey)
- [Architecture and data model](#architecture-and-data-model)
- [Technology choices](#technology-choices)
- [Security and reliability](#security-and-reliability)
- [Run locally](#run-locally)
- [Demo accounts](#demo-accounts)
- [API reference](#api-reference)
- [Tests](#tests)
- [Project structure](#project-structure)
- [Current scope and next steps](#current-scope-and-next-steps)
- [Project documents](#project-documents)

## Overview

TaskFlow brings project work, task ownership, deadlines, status, and discussion into one workspace. A signed-in user sees projects they own or belong to, the tasks in those projects, and a dashboard summary of progress.

The project began as a codebase review and remediation exercise. The work was to understand an existing application, identify security, correctness, and performance risks, improve the API and user flows, and add regression coverage. The repository contains the application as well as the review findings, remediation plan, and backend tests.

## Features and workflow

1. Register an account or sign in with a demo account.
2. The client restores a saved session by validating its token with the API.
3. Create a project or work in a project you own or belong to.
4. Create tasks with a title, project, priority, optional assignee, and optional due date.
5. Search tasks by title and filter by project or status.
6. Change task status and use task comments to share updates.
7. Review project-scoped dashboard totals and sign out when finished.

The application includes registration and login, project creation and owner deletion, task creation and status changes, assignment and due dates, comments, task filtering, and dashboard metrics (total, completed, in progress, pending, and completion rate). The API also supports project updates, additional task updates, and pagination.

## Project journey

The implementation followed the findings documented in the original review:

1. **Map the baseline:** understand the frontend, API routes, controllers, data models, and user flows; record security, bug, missing-feature, and performance findings.
2. **Stabilize startup and requests:** fix the Vite React plugin configuration; validate required environment variables and database IDs; handle async Express 4 errors and common database validation errors.
3. **Harden authentication:** validate and normalize credentials, hash passwords with bcrypt, verify Bearer tokens, omit password hashes from authenticated user data, and return generic internal-error responses.
4. **Enforce project boundaries:** centralize membership and ownership checks; scope project, task, comment, and dashboard access; require project ownership for project updates and deletion.
5. **Make data operations safer:** allowlist update fields, validate task values and assignees, escape search input, add indexes and pagination, calculate dashboard counts in MongoDB, and clean up related records on deletion.
6. **Complete the main user flow:** add session restoration, registration, project/task interactions, comments, filtering, and dashboard metrics to the React client.
7. **Add regression coverage:** exercise authentication, authorization, input validation, dashboard behavior, and cascading deletion through API tests.

This summarizes the work represented in the current source. [`REMEDIATION_PLAN.md`](REMEDIATION_PLAN.md) records the phased plan; [`ISSUES.md`](ISSUES.md) records the original review baseline and may describe problems that have since been fixed.

## Architecture and data model

```mermaid
flowchart LR
    Browser[React client] -->|Axios JSON requests with Bearer token| API[Express API]
    API --> Middleware[Authentication middleware]
    Middleware --> Controllers[Route controllers]
    Controllers --> Access[Project access helpers]
    Controllers --> Mongo[(MongoDB via Mongoose)]
    API -->|JSON responses| Browser
```

The Vite-served React client calls the Express JSON API through a shared Axios instance. Protected routes verify a JWT before controllers run. Controllers validate request data, use shared access helpers, and read or write Mongoose models. The client attaches the token to API requests and clears the saved session after an unauthorized response.

| Model | Purpose and relationships |
|---|---|
| **User** | Stores name, normalized email, bcrypt password hash, and role (`admin` or `member`). |
| **Project** | Stores name, description, owner, and member user IDs. The creator is the initial owner and member. |
| **Task** | Belongs to a project; stores title, description, status, priority, optional assignee and due date, and creator. |
| **Comment** | Belongs to a task and records its author and body. |

Projects contain tasks, and tasks contain comments. Deleting a task removes its comments; deleting a project removes its tasks and their comments. Indexes support project membership lookups, task project/status/time queries, user references, and ordered comments.

## Technology choices

| Technology | How it is used | Why it fits this project |
|---|---|---|
| React 18 | Client interface and interactive forms | Component state handles authentication, dashboard data, filters, tasks, projects, and comments. |
| Vite | Frontend development server and build | Provides a direct local development and production build workflow. |
| Node.js and Express 4 | JSON API and route middleware | Keeps the API in JavaScript and separates routes, controllers, and middleware. Async handlers are wrapped for Express 4 behavior. |
| MongoDB and Mongoose | Persistence and model layer | Stores users and related project, task, and comment documents with references and indexes. |
| JWT and bcryptjs | Request authentication and password hashing | The API verifies signed tokens; passwords are stored as bcrypt hashes. |
| Axios | Client/server communication | A shared client configures the API URL, sends the token, and handles `401` responses. |
| Node test runner and mongodb-memory-server | Backend regression suite | Exercises API requests using an isolated MongoDB instance without a persistent local database. |

## Security and reliability

- Project, task, comment, and dashboard queries are limited to projects the user owns or belongs to.
- Only a project owner can update or delete that project. Project members can access tasks and comments in their projects.
- Update controllers explicitly accept supported fields instead of applying arbitrary request bodies to database records.
- Registration/login check input types; emails are trimmed and lowercased; passwords require at least eight characters; task IDs, status, priority, and assignees are validated.
- Task search input is length-limited and regex-escaped before it is used in a MongoDB query.
- Passwords are hashed with bcrypt. Authenticated user queries omit the password field, and JWTs expire after seven days.
- Startup checks required configuration. CORS uses configured origins plus local development origins; JSON bodies are size-limited; unexpected server errors use a generic response.
- Async route errors and common Mongoose validation/ID errors are handled centrally.
- Deletion removes dependent records. Read queries use lean results, list endpoints paginate, and indexes support common filters and relationships.

## Run locally

### Requirements

- Node.js 18 or later and npm
- MongoDB Community Server or another MongoDB instance for persistent local data
- For the in-memory demo and tests, network access on first run may be needed to download the MongoDB binary used by `mongodb-memory-server`

Install dependencies separately in `server/` and `client/`; the repository has no root npm workspace script.

### Option A: in-memory demo

This starts a temporary MongoDB instance and seeds demo users and sample data. Data is discarded when the API process stops.

Terminal 1:

```bash
cd server
npm install
npm run dev:memory
```

Terminal 2:

```bash
cd client
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). The API listens on `http://localhost:5000` by default. The memory runner supplies a local development JWT secret; do not use this mode or its credentials for a public deployment.

### Option B: local MongoDB

Copy `server/.env.example` to `server/.env`, replace `JWT_SECRET` with a long private value, and adjust `MONGO_URI` if needed. Keep `server/.env` private; `.env` files are excluded from Git.

```bash
cp server/.env.example server/.env
```

After editing the file and ensuring MongoDB is running, start the API:

```bash
cd server
npm install
npm run seed
npm run dev
```

Start the client as shown above. **Caution:** `npm run seed` clears the configured database collections before inserting demo data. Use it only with a disposable local database.

### Configuration

| Variable | Required | Purpose |
|---|---|---|
| `MONGO_URI` | Yes for persistent mode | MongoDB connection string. |
| `JWT_SECRET` | Yes | Private key used to sign and verify API tokens. |
| `CLIENT_URL` | No | Comma-separated allowed browser origins; defaults to `http://localhost:5173`. Local Vite origins are also allowed. |
| `PORT` | No | API port; defaults to `5000`. |
| `VITE_API_URL` | No | Client API base URL; defaults to `http://localhost:5000/api`. Set it when the API is hosted elsewhere. |

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@taskflow.local` | `Admin123!` |
| Member | `member@taskflow.local` | `Member123!` |
| Member | `member2@taskflow.local` | `Member123!` |

These public training accounts are for local use only. The `admin` role is stored on users, but current routes do not expose separate admin-only product actions; project ownership and membership control access. Do not reuse these passwords or expose a demo instance to the public internet.

## API reference

All routes are prefixed by `/api`. Protected routes require `Authorization: Bearer <token>`. Requests and responses use JSON.

| Method | Route | Access | Behavior |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Create a user and return a token and public profile. |
| `POST` | `/auth/login` | Public | Verify credentials and return a token and public profile. |
| `GET` | `/auth/me` | Signed-in user | Return the current public profile. |
| `GET`, `POST` | `/projects` | Signed-in user | List accessible projects or create a project. |
| `PUT`, `DELETE` | `/projects/:id` | Project owner | Update name/description or delete the project and its tasks/comments. |
| `GET`, `POST` | `/tasks` | Signed-in user | List accessible tasks with filters or create a task in an accessible project. |
| `PUT`, `DELETE` | `/tasks/:id` | Project member | Update supported task fields or delete the task and its comments. |
| `GET`, `POST` | `/tasks/:id/comments` | Project member | List or add comments on the task. |
| `GET` | `/dashboard` | Signed-in user | Return task metrics for accessible projects. |
| `GET` | `/health` | Public | Return `{ "status": "ok" }` when the API responds. |

`GET /tasks` accepts `search`, `project`, `status`, `page`, and `limit`. `GET /projects` accepts `page` and `limit`. Both list endpoints default to page `1` and limit `50`; limit is capped at `100`, and results are newest first. Task statuses are `todo`, `in-progress`, and `done`; priorities are `low`, `medium`, and `high`.

Example:

```http
GET /api/tasks?status=in-progress&limit=20
Authorization: Bearer <token>
```

## Tests

Run the backend API suite:

```bash
cd server
npm test
```

The Node test runner starts an in-memory MongoDB and tests registration/login validation, authenticated session responses, project access and owner rules, mass-assignment protections, invalid IDs, task/comment access, safe search, dashboard counts, and cascading deletion.

Build the frontend:

```bash
cd client
npm run build
```

There are backend API regression tests and a frontend production build command. There is no dedicated frontend unit test or browser automation suite in the current repository.

## Project structure

```text
client/
  src/App.jsx                 Authentication, dashboard, project/task flows, comments
  src/api.js                  Axios client, token header, 401 session reset
  src/styles.css              Responsive interface styles
  vite.config.js              Vite and React plugin setup
server/
  src/server.js               Express app, configuration, CORS, error handling
  src/devMemory.js            In-memory demo with sample data
  src/seed.js                 Persistent database seed script
  src/controllers/            Auth, project, task, and dashboard handlers
  src/middleware/auth.js      Bearer JWT and admin middleware
  src/models/                 User, Project, Task, and Comment schemas/indexes
  src/routes/                 API route definitions
  src/utils/                  HTTP helpers and project access control
  tests/api.test.js           API security and regression tests
docs/
  STUDENT_ISSUE_TEMPLATE.md   Issue submission template
  SUBMISSION_CHECKLIST.md     Training challenge checklist
ISSUES.md                     Original code review findings
REMEDIATION_PLAN.md            Phased remediation plan
agent.md                      Architecture and contributor guidance
README.md                     Project guide and setup instructions
```

## Current scope and next steps

The implemented workflow focuses on project-scoped task management. Current boundaries include:

- Project members are stored and used for access checks and task assignment, but there is no invitation or member-management workflow.
- The API can update project details and several task fields. The current UI exposes project creation/deletion and task status changes; task creation supports title, project, priority, assignee, and due date.
- Pagination is available in the API, but the dashboard has no page controls.
- The JWT is stored in browser `localStorage`. This keeps the local demo simple; an `httpOnly` cookie-based session would be a stronger option for a production threat model.
- There is no deployment pipeline, hosted service configuration, or frontend end-to-end test suite.
- `adminOnly` middleware is present but no route currently uses a separate admin-only capability.

Reasonable next steps are member invitation/management, complete edit forms, visible pagination, frontend/browser tests, and a production session and deployment design.

## Project documents

- [`ISSUES.md`](ISSUES.md) — original code review; findings may refer to the pre-remediation baseline.
- [`REMEDIATION_PLAN.md`](REMEDIATION_PLAN.md) — phased plan for addressing findings.
- [`agent.md`](agent.md) — architecture notes, local commands, and engineering conventions.
- [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md) — training challenge deliverables checklist.
- [`docs/STUDENT_ISSUE_TEMPLATE.md`](docs/STUDENT_ISSUE_TEMPLATE.md) — template for reporting an issue.
