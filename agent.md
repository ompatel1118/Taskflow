# Agent Guide — TaskFlow (`taskflow-codebase-detective`)

This file provides repository context, architecture conventions, commands, and engineering guardrails for AI coding agents and developers working on TaskFlow.

## 1. Tech Stack
- **Frontend:** React 18, Vite 5 (`@vitejs/plugin-react`), React Router v6, Axios (`client/`)
- **Backend:** Node.js (ESM), Express 4, Mongoose 8, JWT (`jsonwebtoken`), `bcryptjs` (`server/`)
- **Database & Testing:** MongoDB (or `mongodb-memory-server` for zero-setup dev/testing), Node built-in test runner (`node --test`)

## 2. Repository Structure
- `server/src/server.js` — Express app setup, startup env validation, CORS allowlist, error-handling middleware, MongoDB connection.
- `server/src/devMemory.js` — Standalone local runner using `mongodb-memory-server` with pre-seeded demo data.
- `server/src/seed.js` — Seeds demo users, projects, tasks, and comments into `MONGO_URI`.
- `server/src/middleware/auth.js` — `protect` (Bearer JWT verification, attaches `req.user` without `password`) and `adminOnly`.
- `server/src/utils/http.js` — `HttpError`, `asyncHandler`, and `assertValidId`.
- `server/src/utils/access.js` — `getAccessibleProjectIds`, `isProjectMember`, `requireProjectAccess`, `requireProjectOwner`.
- `server/src/controllers/` — `authController.js`, `projectController.js`, `taskController.js`, `dashboardController.js`.
- `server/src/models/` — `User.js`, `Project.js`, `Task.js`, `Comment.js` (with indexes on foreign keys and filter fields).
- `server/tests/api.test.js` — Automated API security and regression test suite (`node --test`).
- `client/src/api.js` — Axios instance (`VITE_API_URL` fallback, Bearer token header, `401` session reset event).
- `client/src/App.jsx` — Auth (Login/Register), `/auth/me` session hydration, Dashboard, Project CRUD, Task CRUD/filters/comments.
- `ISSUES.md` — Detailed issue register (security, bugs, missing features, performance).
- `REMEDIATION_PLAN.md` — Phased fix plan.

## 3. Commands
### Backend (`server/`)
- `npm run dev` — Start Express API with `nodemon` (requires MongoDB at `MONGO_URI` in `server/.env`).
- `npm run dev:memory` — Start Express API with in-memory MongoDB + seeded demo data (no external MongoDB required).
- `npm run seed` — Seed local MongoDB database.
- `npm test` — Run `node --test` (`server/tests/api.test.js`).

### Frontend (`client/`)
- `npm run dev` — Start Vite dev server (`http://localhost:5173`).
- `npm run build` — Production build (`vite build`).

## 4. Engineering & Security Rules
1. **Express 4 Async Handling:** Always wrap async route handlers with `asyncHandler` from `server/src/utils/http.js` and validate `:id` / foreign key IDs with `assertValidId`.
2. **Authorization (No IDOR):** Every project, task, comment, and dashboard query must be scoped to projects where `req.user._id` is `owner` or in `members` using `server/src/utils/access.js`. Project updates and deletions require `requireProjectOwner`.
3. **No Mass Assignment:** Never pass `req.body` directly to `findByIdAndUpdate` or `create`. Always destructure and allowlist fields explicitly.
4. **Safe Search & Input Validation:** Validate input types (`typeof x === "string"`), normalize emails, and escape regex metacharacters before building MongoDB `$regex` queries.
5. **No Secret / Error Leakage:** Keep `.select("-password")` in `protect`, never return raw internal error messages on `500`, and never commit `.env` files.
6. **CORS:** Configure allowed origins via `CLIENT_URL` (comma-separated); local dev also permits `http://localhost:5173` and `http://127.0.0.1:5173`.
7. **Verification:** After any backend or frontend change, run `npm test` in `server/` and `npm run build` in `client/`.
