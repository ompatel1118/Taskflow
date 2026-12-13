# TaskFlow

**A MERN project and task manager with project-scoped access, task comments, and a security-focused API review.**

## Screenshots

![TaskFlow dashboard with project-scoped task metrics, task list, and project workspace](docs/screenshots/dashboard.png)

![TaskFlow task panel with search, project and status filters, task creation, and task status controls](docs/screenshots/tasks.png)

![TaskFlow task comment thread showing team updates and the comment form](docs/screenshots/comments.png)

## Contents

- [Screenshots](#screenshots)
- [Problem](#problem)
- [Features](#features)
- [Architecture and data model](#architecture-and-data-model)
- [Tech stack](#tech-stack)
- [Challenges and solutions](#challenges-and-solutions)
- [Run locally](#run-locally)
- [Demo accounts](#demo-accounts)
- [API example](#api-example)
- [Tests and results](#tests-and-results)
- [Limitations and next steps](#limitations-and-next-steps)
- [Project structure](#project-structure)
- [Project documents](#project-documents)

## Problem

Small teams need a shared place to see project work, task ownership, deadlines, and progress. TaskFlow brings those tasks and their discussion into project workspaces: members can create and filter tasks, update status, assign work, and see project-scoped dashboard counts. The project is also a codebase review and remediation exercise: understand an existing application, fix security and reliability issues, and protect behavior with API tests.

## Features

- Register, sign in, restore a session, and sign out.
- Create projects; project owners can update or delete their projects.
- Create tasks with a project, priority, optional assignee, and due date; update task fields through the API and change status in the UI.
- Search tasks by title and filter by project or status; API list routes support pagination.
- Read and add comments on accessible tasks.
- View project-scoped task totals and completion rate.
- Enforce project membership for task/comment access and owner checks for project changes.

## Architecture and data model

```mermaid
flowchart LR
    Browser[React client] -->|Axios JSON + Bearer JWT| API[Express API]
    API --> Auth[Authentication middleware]
    Auth --> Controllers[Route controllers]
    Controllers --> Access[Project access helpers]
    Controllers --> Mongo[(MongoDB / Mongoose)]
    API -->|JSON| Browser
```

The React/Vite client calls the Express API through Axios. Authentication middleware verifies tokens on protected routes. Controllers validate requests and use shared access helpers before reading or changing Mongoose documents.

| Model | Purpose |
|---|---|
| **User** | Name, normalized email, bcrypt password hash, and `admin` or `member` role. |
| **Project** | Name, description, owner, and member user IDs. Creator starts as owner and member. |
| **Task** | Project, title, description, status, priority, optional assignee and due date, and creator. |
| **Comment** | Comment body, author, and parent task. |

Tasks belong to projects; comments belong to tasks. Deleting a task removes its comments. Deleting a project removes its tasks and their comments. Indexes support common membership, filter, and relationship queries.

## Tech stack

| Technology | Use and reason for choosing it |
|---|---|
| React 18 | Builds the interactive dashboard and forms using component state. |
| React Router (`react-router-dom`) | Provides client-side route handling and navigation. |
| Vite | Chosen for a quick React development server and a straightforward production build, keeping the frontend setup lightweight. |
| Node.js 20.19+ and Express 4 | Runs the JavaScript JSON API; async handlers are wrapped for Express 4. The MongoDB memory server dependency requires Node 20.19 or later. |
| MongoDB and Mongoose | Persist related user, project, task, and comment documents with schemas and indexes. |
| JWT and bcryptjs | Authenticate API requests and store password hashes rather than plaintext passwords. |
| Axios | Chosen to centralize API requests so the app can share its base URL and JWT header, and clear the session consistently on `401` responses. |
| Node test runner and mongodb-memory-server | Test API behavior against a temporary database without a persistent MongoDB setup. |

## Challenges and solutions

### Project access and mass assignment

- **Problem:** An authenticated user must not read or change another project's tasks, comments, or project settings. Request bodies must not overwrite protected fields such as project ownership.
- **Fix:** Shared access helpers check project membership and ownership; controllers build updates from explicitly allowed fields.
- **Verification:** `server/tests/api.test.js` checks cross-user project/task access and attempts to overwrite project `owner` and task `createdBy`.

### Safe task search and invalid IDs

- **Problem:** Raw regex input can produce unsafe or failing database searches, and malformed IDs can trigger database cast errors.
- **Fix:** Search input is length-limited and regex-escaped; route IDs are checked before queries.
- **Verification:** The API suite checks regex metacharacter search and expects HTTP 400 for an invalid task ID.

## Run locally

### Requirements

- Node.js 20.19 or later and npm
- MongoDB for persistent mode; the in-memory demo and tests use `mongodb-memory-server`
- First in-memory run may need network access to download a MongoDB binary

There is no root npm workspace; install and run the client and server separately.

### In-memory demo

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

Open the Vite URL, normally `http://localhost:5173`; the API defaults to `http://localhost:5000`. Demo data is temporary and resets when the API exits. The memory runner uses a local-only JWT secret.

### Persistent local MongoDB

Copy `server/.env.example` to `server/.env`, replace `JWT_SECRET` with a long private value, and adjust `MONGO_URI` if needed. `.env` files are ignored by Git.

```bash
cp server/.env.example server/.env
```

After editing the environment file and starting MongoDB:

```bash
cd server
npm install
npm run seed
npm run dev
```

Then start the client using the commands above. **Caution:** `npm run seed` clears the configured database collections before inserting sample data; use a disposable database.

| Variable | Purpose |
|---|---|
| `MONGO_URI` | MongoDB connection string (persistent mode). |
| `JWT_SECRET` | Private JWT signing key (required). |
| `CLIENT_URL` | Comma-separated allowed origins; defaults to `http://localhost:5173`. |
| `PORT` | API port; defaults to `5000`. |
| `VITE_API_URL` | Client API base URL; defaults to `http://localhost:5000/api`. |

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@taskflow.local` | `Admin123!` |
| Member | `member@taskflow.local` | `Member123!` |
| Member | `member2@taskflow.local` | `Member123!` |

These are public local-training credentials. The `admin` role exists in the model, but current routes do not define separate admin-only product actions. Do not reuse these credentials or expose the demo to the public internet.

## API example

Protected endpoints require `Authorization: Bearer <token>`. The following request was sent to the running in-memory demo API using the seeded admin account; the response is the actual JSON returned:

```http
GET /api/dashboard
Authorization: Bearer <token>
```

```json
{
  "total": 2,
  "completed": 0,
  "inProgress": 1,
  "pending": 1,
  "completionRate": 0
}
```

### Route summary

| Method | Route | Access / purpose |
|---|---|---|
| `POST` | `/api/auth/register`, `/api/auth/login` | Public registration and login. |
| `GET` | `/api/auth/me` | Signed-in user's public profile. |
| `GET`, `POST` | `/api/projects` | List accessible projects or create one. |
| `PUT`, `DELETE` | `/api/projects/:id` | Project owner updates or deletes. |
| `GET`, `POST` | `/api/tasks` | List/filter tasks or create a task in an accessible project. |
| `PUT`, `DELETE` | `/api/tasks/:id` | Project member updates or deletes a task. |
| `GET`, `POST` | `/api/tasks/:id/comments` | List or add task comments for project members. |
| `GET` | `/api/dashboard` | Metrics for accessible projects. |
| `GET` | `/api/health` | Public API health status. |

Task listing accepts `search`, `project`, `status`, `page`, and `limit`; project listing accepts `page` and `limit`. Both default to page 1 and limit 50, cap the limit at 100, and return newest items first. Status values: `todo`, `in-progress`, `done`. Priority values: `low`, `medium`, `high`.

## Tests and results

Verified on **2026-12-13** with Node.js **v26.14.0** and npm **11.21.3**:

| Command | Result |
|---|---|
| `cd server && npm test` | **Passed:** 5 tests, 0 failures; 1 suite. Covers auth/input validation, project and task authorization, mass assignment, invalid IDs, safe search, dashboard metrics, and cascading deletion. |
| `cd client && npm run build` | **Passed:** Vite production build; JavaScript 236.82 kB (78.93 kB gzip), CSS 4.56 kB (1.60 kB gzip), HTML 0.36 kB (0.26 kB gzip). |

The Node version used exceeds the `mongodb-memory-server` package's declared `>=20.19.0` requirement. The repository has no frontend unit or browser automation suite.

## Limitations and next steps

- There is no member invitation or member-management flow.
- The UI does not expose every project/task update supported by the API; task status is the task edit control currently shown.
- API pagination exists, but the dashboard has no page controls.
- JWTs are stored in `localStorage`; a production deployment should evaluate an `httpOnly` cookie session and its threat model.
- No hosted deployment, CI pipeline, or frontend end-to-end test suite is included.
- `adminOnly` middleware exists but is not used by a current route.

Possible next steps: member management, complete edit forms, visible pagination, frontend/browser tests, and production session/deployment design.

## Project structure

```text
client/src/       React app, API client, and styles
server/src/       Express server, controllers, models, routes, middleware, utilities
server/tests/     API security and regression tests
docs/             Submission checklist and issue template
ISSUES.md         Original code review findings
REMEDIATION_PLAN.md
agent.md          Architecture and contributor guidance
```

## Project documents

- [`ISSUES.md`](ISSUES.md) — original review baseline; some findings have since been fixed.
- [`REMEDIATION_PLAN.md`](REMEDIATION_PLAN.md) — phased remediation plan.
- [`agent.md`](agent.md) — architecture, commands, and engineering conventions.
- [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md) — training submission checklist.
- [`docs/STUDENT_ISSUE_TEMPLATE.md`](docs/STUDENT_ISSUE_TEMPLATE.md) — issue template.
