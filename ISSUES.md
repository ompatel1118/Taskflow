# TaskFlow — Code Review & Issue Register

This document is a comprehensive code review of the `taskflow-codebase-detective` repository, categorized into **Security Vulnerabilities**, **Bugs & Stability Issues**, **Missing / Incomplete Features**, and **Performance & Maintainability Issues**. Every finding includes exact file paths, line ranges, root causes, impacts, and recommended fixes.

---

## Summary Table

| ID | Category | Severity | Title | Location |
|---|---|---|---|---|
| SEC-01 | Security | Critical | Broken Object-Level Authorization (IDOR) on Projects | `server/src/controllers/projectController.js:17-27` |
| SEC-02 | Security | Critical | Broken Object-Level Authorization (IDOR) on Tasks & Comments | `server/src/controllers/taskController.js:3-51` |
| SEC-03 | Security | High | Mass Assignment in `updateProject` and `updateTask` | `server/src/controllers/projectController.js:18`, `taskController.js:27` |
| SEC-04 | Security | High | Unescaped `$regex` Search (ReDoS / Regex Injection) | `server/src/controllers/taskController.js:9` |
| SEC-05 | Security | High | Overly Permissive CORS Policy | `server/src/server.js:13` |
| SEC-06 | Security | High | Auth Middleware Exposes Password Hash & Lacks Bearer Check | `server/src/middleware/auth.js:6-14` |
| SEC-07 | Security | Medium | Weak Input Validation, NoSQL Query Risk & Error Leakage in Auth | `server/src/controllers/authController.js:9-34` |
| SEC-08 | Security | Medium | Unused `adminOnly` Middleware & Missing Startup Env Validation | `server/src/middleware/auth.js:20-25`, `server/src/server.js:10-33` |
| SEC-09 | Security | Low | Token Stored in `localStorage` Without `401` Invalidation | `client/src/api.js:4-8`, `client/src/App.jsx:13` |
| BUG-01 | Bug | Critical | Frontend Build/Dev Crash in `vite.config.js` | `client/vite.config.js:3` |
| BUG-02 | Bug | High | Unhandled Async Rejections Crash Express 4 Process | `projectController.js`, `taskController.js`, `dashboardController.js` |
| BUG-03 | Bug | High | Missing `ObjectId` Validation Causes `CastError` Crashes | `projectController.js:17-27`, `taskController.js:26-51` |
| BUG-04 | Bug | Medium | Incorrect Dashboard Metrics (`createdBy` Only & `pending` Math) | `server/src/controllers/dashboardController.js:3-16` |
| BUG-05 | Bug | Medium | Orphaned Tasks & Comments When Deleting a Project | `server/src/controllers/projectController.js:23-27` |
| BUG-06 | Bug | Medium | Session Lost on Browser Refresh (No `/auth/me` Hydration) | `client/src/App.jsx:89-97` |
| BUG-07 | Bug | Medium | Task Form & Status Controls Broken / Incomplete in UI | `client/src/App.jsx:33-80` |
| BUG-08 | Bug | Low | Hardcoded API Base URL & Missing `401` Response Interceptor | `client/src/api.js:3-9` |
| FEAT-01 | Missing Feature | High | No User Registration UI | `client/src/App.jsx:5-22` |
| FEAT-02 | Missing Feature | High | No Project Create / Edit / Delete / Member UI | `client/src/App.jsx:83-85` |
| FEAT-03 | Missing Feature | High | No Task Editing, Assignment, Priority, or Due Date UI | `client/src/App.jsx:71-80` |
| FEAT-04 | Missing Feature | High | No Task Comments UI | `client/src/App.jsx:68-82` |
| FEAT-05 | Missing Feature | Medium | No Automated Tests (`npm test` Has Zero Test Files) | `server/package.json:10` |
| PERF-01 | Performance | Medium | Missing MongoDB Indexes on Foreign Keys & Filter Fields | `Task.js`, `Project.js`, `Comment.js` |
| PERF-02 | Performance | Medium | In-Memory Aggregation in `getDashboard` | `server/src/controllers/dashboardController.js:4-8` |
| PERF-03 | Performance | Medium | Unbounded Queries (No Pagination or `.lean()`) | `projectController.js:3-8`, `taskController.js:5-17,46-51` |
| PERF-04 | Performance | Low | Frontend Over-Fetching & Client-Side-Only Search | `client/src/App.jsx:33-57` |

---

## 1. Security Issues

### SEC-01: Broken Object-Level Authorization (IDOR) on Projects
* **Severity:** Critical
* **Affected File:** `server/src/controllers/projectController.js` (`L17-L27`)
* **Affected Functions/Routes:** `updateProject` (`PUT /api/projects/:id`), `deleteProject` (`DELETE /api/projects/:id`)
* **Description:** `listProjects` (`L4`) restricts results to `{ $or: [{ owner: req.user._id }, { members: req.user._id }] }`, but `updateProject` (`L18`) and `deleteProject` (`L24`) look up and mutate/delete any project by `req.params.id` without verifying that `req.user._id` is the project's `owner`.
* **Impact:** Any authenticated user can rename, hijack, or delete any other user's project.
* **Proposed Fix:** Query with `{ _id: req.params.id, owner: req.user._id }` (or fetch first and return `403` if `project.owner.toString() !== req.user._id.toString()`).

---

### SEC-02: Broken Object-Level Authorization (IDOR) on Tasks & Comments
* **Severity:** Critical
* **Affected File:** `server/src/controllers/taskController.js` (`L3`, `L5-L51`)
* **Affected Functions/Routes:** `listTasks`, `createTask`, `updateTask`, `deleteTask`, `addComment`, `getComments`
* **Description:** `Project` is imported on `L3` but never used anywhere in the file.
  * `listTasks` (`L5-L17`): Queries `Task.find(filter)` across all projects in the database.
  * `createTask` (`L19-L24`): Never checks if `project` exists or if `req.user` is a member/owner of that project, nor if `assignee` is a valid member.
  * `updateTask` (`L26-L30`) & `deleteTask` (`L32-L37`): Mutate/delete any task by ID with zero ownership or project membership verification.
  * `addComment` (`L39-L44`) & `getComments` (`L46-L51`): Never verify that the task exists or that `req.user` belongs to the task's project. Submitting a comment to a non-existent task ID creates orphan comments.
* **Impact:** Full cross-tenant / cross-project data exposure, unauthorized task tampering/deletion, and unauthorized commenting.
* **Proposed Fix:** Add a shared helper that resolves accessible project IDs for `req.user._id` (`owner` or `members`) and verifies project membership before reading/creating/updating/deleting tasks or comments.

---

### SEC-03: Mass Assignment in `updateProject` and `updateTask`
* **Severity:** High
* **Affected Files:**
  * `server/src/controllers/projectController.js` (`L18`)
  * `server/src/controllers/taskController.js` (`L27`)
* **Description:** Both `Project.findByIdAndUpdate(req.params.id, req.body, ...)` and `Task.findByIdAndUpdate(req.params.id, req.body, ...)` pass `req.body` directly to Mongoose.
* **Impact:** Attackers can overwrite protected fields such as `owner`, `members`, `createdBy`, or `project`.
* **Proposed Fix:** Whitelist allowed fields explicitly before updating (e.g., `name`, `description` for projects; `title`, `description`, `status`, `priority`, `assignee`, `dueDate` for tasks).

---

### SEC-04: Unescaped `$regex` Search (ReDoS / Regex Injection)
* **Severity:** High
* **Affected File:** `server/src/controllers/taskController.js` (`L9`)
* **Description:** `filter.title = { $regex: req.query.search, $options: "i" };` passes unescaped user input directly into MongoDB's regex engine.
* **Impact:** Malicious or malformed regex patterns (e.g. nested quantifiers or unclosed groups) can cause regex errors (crashing the handler) or Regular Expression Denial of Service (ReDoS).
* **Proposed Fix:** Validate `typeof req.query.search === "string"` and escape regex special characters (`search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")`) with a reasonable length cap.

---

### SEC-05: Overly Permissive CORS Policy
* **Severity:** High
* **Affected File:** `server/src/server.js` (`L13`)
* **Description:** `app.use(cors({ origin: true, credentials: true }));` reflects any `Origin` header with `Access-Control-Allow-Credentials: true`, even though `CLIENT_URL` is configured in `server/.env.example` (`L4`).
* **Impact:** Any third-party website can make credentialed cross-origin requests to the API from a logged-in user's browser.
* **Proposed Fix:** Restrict `origin` to `process.env.CLIENT_URL || "http://localhost:5173"`.

---

### SEC-06: Auth Middleware Exposes Password Hash & Lacks `Bearer ` Scheme Check
* **Severity:** High
* **Affected File:** `server/src/middleware/auth.js` (`L6-L14`)
* **Description:**
  * `L6`: `req.headers.authorization?.split(" ")[1]` extracts the second token without checking that the header starts with `"Bearer "`.
  * `L10`: `await User.findById(decoded.id)` loads the entire `User` document—including the `password` hash—into `req.user`.
* **Impact:** Accidental exposure of password hashes if `req.user` is ever serialized or logged; weak header parsing.
* **Proposed Fix:** Check `authHeader?.startsWith("Bearer ")` and use `User.findById(decoded.id).select("-password")`.

---

### SEC-07: Weak Input Validation, NoSQL Query Risk & Error Leakage in Auth
* **Severity:** Medium
* **Affected File:** `server/src/controllers/authController.js` (`L9-L34`)
* **Description:**
  * `register` (`L11-L16`): No email format validation, no password minimum length/complexity check, and `User.findOne({ email })` (`L13`) queries without normalizing `email` (`trim().toLowerCase()`) or checking `typeof email === "string"`.
  * `login` (`L25-L27`): Does not verify `typeof email === "string" && typeof password === "string"`, allowing object payloads like `{ email: { $ne: null } }` to reach `User.findOne({ email })`.
  * `L19` & `L32`: `res.status(500).json({ message: error.message })` returns raw internal/database error messages to the client.
* **Proposed Fix:** Validate string types, normalize email, enforce password rules (e.g., min 8 chars), and return generic `"Internal server error"` on unexpected `500` errors.

---

### SEC-08: Unused `adminOnly` Middleware & Missing Startup Env Validation
* **Severity:** Medium
* **Affected Files:**
  * `server/src/middleware/auth.js` (`L20-L25`)
  * `server/src/server.js` (`L10-L33`)
* **Description:**
  * `adminOnly` is exported in `auth.js` but never used on any route.
  * `server.js` never checks that `MONGO_URI` and `JWT_SECRET` are defined at startup. If `JWT_SECRET` is missing, `jwt.sign` / `jwt.verify` fail at runtime on the first auth request.
* **Proposed Fix:** Fail fast at startup if `MONGO_URI` or `JWT_SECRET` is missing, and wire `adminOnly` where admin-only actions belong (or document role capabilities).

---

### SEC-09: Token Stored in `localStorage` Without `401` Invalidation
* **Severity:** Low
* **Affected Files:** `client/src/api.js` (`L4-L8`), `client/src/App.jsx` (`L13`, `L92`)
* **Description:** JWT is stored in `localStorage` (`taskflow_token`), which is readable by any JS running on the origin if an XSS bug is introduced. Additionally, expired/invalid tokens are never cleared on `401`.
* **Proposed Fix:** Prefer `httpOnly` cookies for production; at minimum add an Axios response interceptor for `401` to clear `taskflow_token` and reset auth state.

---

## 2. Bugs & Stability Issues

### BUG-01: Frontend Build/Dev Crash in `vite.config.js`
* **Severity:** Critical
* **Affected File:** `client/vite.config.js` (`L3`)
* **Description:** `export default defineConfig({ plugins: [react] });` passes the `react` function reference instead of invoking `react()`.
* **Impact:** `npm run dev` and `npm run build` fail or misconfigure Vite's React plugin.
* **Proposed Fix:** Change to `plugins: [react()]`.

---

### BUG-02: Unhandled Async Rejections Crash Express 4 Process
* **Severity:** High
* **Affected Files:**
  * `server/src/controllers/projectController.js` (`L3-L27`)
  * `server/src/controllers/taskController.js` (`L5-L51`)
  * `server/src/controllers/dashboardController.js` (`L3-L16`)
* **Description:** `server/package.json` (`L16`) uses `express@^4.19.2`, which does **not** catch rejected promises from `async` route handlers. None of the handlers in these three controllers have `try/catch` or an async wrapper, so any database/validation error bypasses the error handler in `server/src/server.js` (`L22-L25`) and crashes the Node.js process.
* **Proposed Fix:** Wrap all async controllers with an `asyncHandler` utility (or `try/catch` calling `next(err)`), and handle Mongoose `ValidationError` / `CastError` in the error middleware with `400`.

---

### BUG-03: Missing `ObjectId` Validation Causes `CastError` Crashes
* **Severity:** High
* **Affected Files:**
  * `server/src/controllers/projectController.js` (`L17-L27`)
  * `server/src/controllers/taskController.js` (`L19-L51`)
* **Description:** None of the `:id` route handlers (or `createTask` for `project` / `assignee`) validate `mongoose.Types.ObjectId.isValid(...)` before querying.
* **Impact:** Requesting `/api/tasks/invalid-id` or `/api/projects/123` throws a Mongoose `CastError`, which (combined with BUG-02) crashes the server.
* **Proposed Fix:** Validate ObjectIds early and return `400 Bad Request`.

---

### BUG-04: Incorrect Dashboard Metrics (`createdBy` Only & `pending` Math)
* **Severity:** Medium
* **Affected File:** `server/src/controllers/dashboardController.js` (`L3-L16`)
* **Description:**
  * `L4`: `Task.find({ createdBy: req.user._id })` only counts tasks *created by* the user. Tasks *assigned to* the user or in projects the user belongs to are ignored (e.g., seeded user `member@taskflow.local` is assigned `"Create landing page"`, created by `admin`, which never appears in `member`'s dashboard).
  * `L13`: `pending: total - completed` counts `"in-progress"` tasks as `"pending"`, rather than counting `status === "todo"`.
* **Proposed Fix:** Scope dashboard tasks to the user's accessible projects (or `{ $or: [{ createdBy: req.user._id }, { assignee: req.user._id }] }` depending on desired semantics) and compute `todo` separately from `inProgress`.

---

### BUG-05: Orphaned Tasks & Comments When Deleting a Project
* **Severity:** Medium
* **Affected File:** `server/src/controllers/projectController.js` (`L23-L27`)
* **Description:** `deleteProject` deletes the `Project` document (`L24`) without deleting its `Task` documents or their `Comment` documents (unlike `deleteTask` in `taskController.js:35`, which deletes comments).
* **Proposed Fix:** Find all tasks for the deleted project, delete their comments, and delete the tasks.

---

### BUG-06: Session Lost on Browser Refresh
* **Severity:** Medium
* **Affected File:** `client/src/App.jsx` (`L89-L97`)
* **Description:** `App` initializes `const [user, setUser] = useState(null);` (`L90`) and never checks `localStorage.getItem("taskflow_token")` or calls a `/api/auth/me` endpoint on mount.
* **Impact:** Refreshing the page logs the user out of the UI even though `taskflow_token` is still stored in `localStorage`.
* **Proposed Fix:** Add `GET /api/auth/me` on the backend and hydrate `user` on initial mount in `App.jsx`.

---

### BUG-07: Task Form & Status Controls Broken / Incomplete in UI
* **Severity:** Medium
* **Affected File:** `client/src/App.jsx` (`L33-L80`)
* **Description:**
  * `L37`: `if (!project && p.data.length) setProject(p.data[0]._id);` relies on closure state; if the selected project is deleted or `projects` is empty, `project` remains `""` or stale, causing `addTask` (`L45`) to submit an invalid `project`.
  * `L49-L52` & `L79`: `completeTask` hardcodes `{ status: "done" }`, and the `"Complete"` button is rendered even when `task.status === "done"`, with no way to set `"in-progress"` or reopen to `"todo"`.
  * `L53-L56` & `L79`: `removeTask` deletes immediately with no confirmation prompt.

---

### BUG-08: Hardcoded API Base URL & Missing `401` Response Interceptor
* **Severity:** Low
* **Affected File:** `client/src/api.js` (`L3-L9`)
* **Description:** `baseURL: "http://localhost:5000/api"` (`L3`) is hardcoded instead of reading `import.meta.env.VITE_API_URL`, and there is no response interceptor to handle `401 Unauthorized` responses.

---

## 3. Missing / Incomplete Features

Compared against `README.md` ("Available functionality") and the backend models/routes:

* **FEAT-01 — Registration UI (`client/src/App.jsx:5-22`):** `POST /api/auth/register` exists on the backend and is listed in `README.md`, but the frontend only renders a `Login` form.
* **FEAT-02 — Project Management UI (`client/src/App.jsx:83-85`):** Backend supports `POST`, `PUT`, and `DELETE /api/projects`, but the frontend only lists projects—there is no UI to create, edit, delete projects, or manage project members.
* **FEAT-03 — Task Editing, Assignment, Priority & Due Date UI (`client/src/App.jsx:71-80`):** `server/src/models/Task.js` (`L3-L12`) defines `description`, `priority`, `assignee`, `dueDate`, and `status`, but the UI only supports creating `title` + `project` and clicking `"Complete"`.
* **FEAT-04 — Task Comments UI (`client/src/App.jsx:68-82`):** `GET` and `POST /api/tasks/:id/comments` exist in `taskRoutes.js` (`L11-L12`), but there is no UI to view or post comments.
* **FEAT-05 — Automated Tests (`server/package.json:10`):** `"test": "node --test"` is configured and `README.md` (`L83`) references `npm test`, but zero test files exist in the repo.

---

## 4. Performance & Maintainability Issues

* **PERF-01 — Missing MongoDB Indexes:**
  * `server/src/models/Task.js` (`L3-L12`): No indexes on `project`, `assignee`, `createdBy`, `status`, or `createdAt`.
  * `server/src/models/Project.js` (`L3-L8`): No indexes on `owner` or `members`.
  * `server/src/models/Comment.js` (`L3-L7`): No index on `task`.
* **PERF-02 — In-Memory Aggregation (`server/src/controllers/dashboardController.js:4-8`):** Loads all matching `Task` documents into Node.js memory and runs `.filter()` twice instead of using MongoDB `aggregate()` (`$group` by `status`).
* **PERF-03 — Unbounded Queries & Missing `.lean()` (`projectController.js:3-8`, `taskController.js:5-17,46-51`):** `listProjects`, `listTasks`, and `getComments` have no pagination (`limit`/`skip`) and hydrate full Mongoose documents on read-only queries.
* **PERF-04 — Frontend Over-Fetching & Client-Side-Only Search (`client/src/App.jsx:33-57`):** Every task create/update/delete calls `load()`, re-fetching `/dashboard`, `/tasks`, and `/projects` even when projects didn't change. Additionally, `visibleTasks` (`L57`) filters in memory while ignoring the backend's `?project=`, `?status=`, and `?search=` query parameters.
