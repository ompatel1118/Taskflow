# TaskFlow — Remediation Plan

This plan sequences the fixes from [ISSUES.md](./ISSUES.md) in safe, incremental phases. Each phase targets a single cohesive area, followed by live verification before moving to the next.

---

## Phase 1: Environment Setup & Baseline
- **Goal:** Get the local environment ready and verify prerequisites.
- **Tasks:**
  1. Create `server/.env` from `server/.env.example`.
  2. Install dependencies in `server/` and `client/`.
  3. Verify MongoDB is reachable and run `npm run seed`.
  4. Confirm baseline failures (e.g., `vite.config.js` crash).

## Phase 2: Build & Server Stability (`BUG-01`, `BUG-02`, `BUG-03`, `SEC-08`)
- **Goal:** Ensure the frontend builds/starts and the backend cannot crash on bad IDs or async errors.
- **Tasks:**
  1. Fix `client/vite.config.js` (`plugins: [react()]`).
  2. Add startup env validation in `server/src/server.js` for `MONGO_URI` and `JWT_SECRET`.
  3. Add an `asyncHandler` wrapper and `ObjectId.isValid` helper; handle `CastError` and `ValidationError` cleanly in Express error middleware.
- **Verify:** Start Vite dev server / run `npm run build`, and test malformed IDs against the API.

## Phase 3: Auth & CORS Hardening (`SEC-05`, `SEC-06`, `SEC-07`, `BUG-06`)
- **Goal:** Lock down authentication, CORS, and session hydration.
- **Tasks:**
  1. Restrict CORS in `server/src/server.js` to `process.env.CLIENT_URL`.
  2. Fix `protect` in `server/src/middleware/auth.js` (`Bearer ` check + `.select("-password")`).
  3. Harden `register` & `login` in `server/src/controllers/authController.js` (type checks, email normalization & format check, password length check, generic 500 error).
  4. Add `GET /api/auth/me` to support frontend session hydration.
- **Verify:** Test `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, and invalid tokens live.

## Phase 4: Authorization (IDOR), Mass Assignment & Search (`SEC-01`–`SEC-04`, `BUG-05`)
- **Goal:** Enforce strict project-scoped access control and prevent mass assignment / ReDoS.
- **Tasks:**
  1. In `projectController.js`: enforce `owner` checks on `updateProject` & `deleteProject`, allowlist updatable fields, and cascade-delete tasks & comments on `deleteProject`.
  2. In `taskController.js`: scope `listTasks` to projects the user owns or is a member of; verify project membership on `createTask`, `updateTask`, `deleteTask`, `addComment`, and `getComments`; allowlist updatable fields on `updateTask`; escape `$regex` in `search`.
- **Verify:** Test cross-user access attempts (expect `403`/`404`) and mass-assignment attempts live.

## Phase 5: Dashboard Logic & Database Performance (`BUG-04`, `PERF-01`–`PERF-03`)
- **Goal:** Fix dashboard metrics and eliminate full-collection scans / in-memory aggregation.
- **Tasks:**
  1. Update `dashboardController.js` to aggregate tasks across the user's accessible projects using MongoDB `$group`.
  2. Add indexes to `Task.js`, `Project.js`, and `Comment.js`.
  3. Add `.lean()` and pagination (`page`, `limit`) to list endpoints.
- **Verify:** Check dashboard counts for both `admin` and `member` seeded accounts.

## Phase 6: Frontend Fixes & Missing Features (`BUG-06`–`BUG-08`, `SEC-09`, `FEAT-01`–`FEAT-04`, `PERF-04`)
- **Goal:** Complete the UI and align it with the secured backend API.
- **Tasks:**
  1. Update `client/src/api.js` (`VITE_API_URL` fallback + `401` interceptor).
  2. Add session hydration on load, Login/Register toggle, Project create/delete UI, Task status/priority/assignee/dueDate/edit UI, and Task Comments UI in `client/src/App.jsx` & `styles.css`.
  3. Wire server-side search/filter params and avoid unnecessary `/projects` refetches.
- **Verify:** Run the full app live (backend + frontend) and test all user flows in the browser.

## Phase 7: Automated Tests & Final Regression (`FEAT-05`)
- **Goal:** Add automated regression tests and verify everything passes.
- **Tasks:**
  1. Add `node --test` suite in `server/tests/` covering auth, IDOR protection, mass assignment, validation, and dashboard stats.
  2. Run `npm test` (server) and `npm run build` (client) and confirm live app health.
