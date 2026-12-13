# TaskFlow

TaskFlow is a full-stack project and task management app built with the MERN stack. It lets teams organize work by project, assign tasks, track status and priority, set due dates, and discuss work with comments. The repository also documents a security-focused code review and the fixes made to the original training codebase.

## Highlights

- **Project workspaces:** create projects and manage the projects you own or belong to.
- **Task tracking:** create tasks, assign project members, set priority and due date, and change task status.
- **Search and filters:** find tasks by title, project, and status.
- **Comments:** discuss tasks in context.
- **Dashboard:** see total, completed, in-progress, and pending task counts with a completion rate.
- **Authentication:** register, sign in, and restore the current session after a page refresh.
- **Access control:** project membership scopes task, comment, and dashboard access; only project owners can delete projects.
- **Regression coverage:** API tests exercise authentication, authorization, input handling, dashboard counts, and cascading deletion.

## Tech stack

| Area | Tools |
|---|---|
| Frontend | React 18, Vite, React Router, Axios |
| Backend | Node.js (ES modules), Express 4, Mongoose, JWT, bcryptjs |
| Data | MongoDB; `mongodb-memory-server` for local demo and tests |
| Tests | Node.js built-in test runner and `node:test` |

## Run locally

### Requirements

- Node.js 18 or later and npm
- MongoDB Community Server for persistent local storage, or use the in-memory demo mode

### Option A: in-memory demo

In one terminal, start the API with temporary MongoDB data and seeded demo accounts:

```bash
cd server
npm install
npm run dev:memory
```

In a second terminal, start the frontend:

```bash
cd client
npm install
npm run dev
```

Open the URL printed by Vite (usually `http://localhost:5173`). The API listens at `http://localhost:5000`. The in-memory database is temporary and resets when the API stops. The first run may need to download the MongoDB binary used by `mongodb-memory-server`.

### Option B: local MongoDB

Copy `server/.env.example` to `server/.env`, replace `JWT_SECRET` with a long, private local value, and ensure MongoDB is running at the configured `MONGO_URI`. Keep `server/.env` private; `.env` files are excluded from Git. Then seed and start the API:

```bash
cd server
npm install
npm run seed
npm run dev
```

Start the frontend as described above. `npm run seed` clears and recreates the configured database with demo users and sample data.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@taskflow.local` | `Admin123!` |
| Member | `member@taskflow.local` | `Member123!` |
| Member | `member2@taskflow.local` | `Member123!` |

These are public training credentials for local use only. Do not reuse them or expose a demo instance to the public internet.

## Verify

Run the backend API regression suite and build the frontend:

```bash
cd server
npm test
```

```bash
cd client
npm run build
```

The API tests start an in-memory MongoDB instance. The frontend can use a different API endpoint by setting `VITE_API_URL` (for example, `http://localhost:5000/api`).

## Application structure

```text
client/                   React application and Vite configuration
server/src/controllers/   Authentication, project, task, and dashboard handlers
server/src/models/        Mongoose User, Project, Task, and Comment models
server/src/routes/        Express API routes
server/src/middleware/    JWT authentication and authorization middleware
server/src/utils/         Access-control and HTTP helpers
server/tests/             API security and regression tests
ISSUES.md                 Code review findings and remediation recommendations
REMEDIATION_PLAN.md       Phased remediation plan
agent.md                 Architecture and contributor guidance
```

The browser client calls the Express JSON API. The API verifies JWTs, checks project membership before exposing project data, and stores users, projects, tasks, and comments in MongoDB. Removing a project also removes its tasks and comments.

## Code review artifacts

The repository includes the security review and implementation plan that guided the hardening work:

- [`ISSUES.md`](ISSUES.md) documents the original findings and their status.
- [`REMEDIATION_PLAN.md`](REMEDIATION_PLAN.md) records the phased remediation plan.
- [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md) lists the materials expected for the training challenge.
- [`agent.md`](agent.md) describes the architecture, commands, and project-specific engineering rules.

## Security and project scope

This project began as an intentionally imperfect code-review exercise. The current implementation includes project-scoped authorization, owner checks for project deletion, allowlisted update fields, validated and escaped task search, startup environment checks, restricted CORS origins, generic server errors, and cascading cleanup. The regression suite covers key security and behavior cases.

This is a portfolio and local-training application, not a production deployment template. Demo credentials are included for convenience; use private secrets and non-sensitive data only when running locally. `ISSUES.md` records findings from the review and should be read as an audit/remediation artifact alongside the current implementation.

## API overview

Protected endpoints require `Authorization: Bearer <token>`.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/auth/register` | Register a user |
| `POST` | `/api/auth/login` | Sign in and receive a token |
| `GET` | `/api/auth/me` | Get the authenticated user |
| `GET`, `POST` | `/api/projects` | List accessible projects or create one |
| `PUT`, `DELETE` | `/api/projects/:id` | Update or delete an owned project |
| `GET`, `POST` | `/api/tasks` | List/filter tasks or create a task |
| `PUT`, `DELETE` | `/api/tasks/:id` | Update or delete a task |
| `GET`, `POST` | `/api/tasks/:id/comments` | Read or add task comments |
| `GET` | `/api/dashboard` | Get project-scoped task metrics |
| `GET` | `/api/health` | Check API health |

Task listing accepts `search`, `project`, `status`, `page`, and `limit` query parameters. `page` defaults to `1`; `limit` defaults to `50` and is capped at `100`. Results are ordered newest first. Project listing also supports `page` and `limit` with the same defaults and cap.
