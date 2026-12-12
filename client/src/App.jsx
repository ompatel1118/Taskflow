import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import api from "./api";

function AuthView({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("admin@taskflow.local");
  const [password, setPassword] = useState("Admin123!");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
    if (nextMode === "register") {
      setEmail("");
      setPassword("");
    } else {
      setEmail("admin@taskflow.local");
      setPassword("Admin123!");
    }
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const endpoint = mode === "login" ? "/auth/login" : "/auth/register";
      const payload = mode === "login" ? { email, password } : { name, email, password };
      const { data } = await api.post(endpoint, payload);
      localStorage.setItem("taskflow_token", data.token);
      onLogin(data.user);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        (err.request ? "Cannot reach API server — check that the backend is running" : "Authentication failed")
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-card">
      <h1>{mode === "login" ? "Welcome to TaskFlow" : "Create your account"}</h1>
      <p>{mode === "login" ? "Sign in to manage your projects." : "Start organizing projects and tasks."}</p>
      <form onSubmit={submit}>
        {mode === "register" && (
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Alex Morgan" />
          </label>
        )}
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={mode === "register" ? 8 : undefined}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button disabled={submitting}>
          {submitting ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
        </button>
      </form>
      <div className="auth-switch">
        {mode === "login" ? (
          <small>
            New here?{" "}
            <button type="button" className="link-btn" onClick={() => switchMode("register")}>
              Create an account
            </button>
          </small>
        ) : (
          <small>
            Already have an account?{" "}
            <button type="button" className="link-btn" onClick={() => switchMode("login")}>
              Sign in
            </button>
          </small>
        )}
      </div>
      {mode === "login" && <small className="demo-hint">Training demo: admin@taskflow.local / Admin123!</small>}
    </div>
  );
}

function TaskComments({ taskId }) {
  const [comments, setComments] = useState([]);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadComments = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get(`/tasks/${taskId}/comments`);
      setComments(data);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load comments");
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  async function submitComment(e) {
    e.preventDefault();
    if (!body.trim()) return;
    setError("");
    try {
      const { data } = await api.post(`/tasks/${taskId}/comments`, { body });
      setComments((prev) => [...prev, data]);
      setBody("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not add comment");
    }
  }

  return (
    <div className="comments-box">
      {error && <p className="error">{error}</p>}
      {loading ? (
        <p className="empty">Loading comments...</p>
      ) : comments.length ? (
        <ul className="comments-list">
          {comments.map((c) => (
            <li key={c._id}>
              <strong>{c.author?.name || "User"}:</strong> {c.body}
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">No comments yet.</p>
      )}
      <form className="comment-form" onSubmit={submitComment}>
        <input
          placeholder="Write a comment..."
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
        />
        <button type="submit" className="secondary">Post</button>
      </form>
    </div>
  );
}

function Dashboard({ user }) {
  const [stats, setStats] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [error, setError] = useState("");

  // Task creation state
  const [title, setTitle] = useState("");
  const [project, setProject] = useState("");
  const [priority, setPriority] = useState("medium");
  const [assignee, setAssignee] = useState("");
  const [dueDate, setDueDate] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [projectFilter, setProjectFilter] = useState("");

  // Project creation state
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");

  // Open comments task ID
  const [openCommentsId, setOpenCommentsId] = useState(null);

  const loadStatsAndProjects = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([api.get("/dashboard"), api.get("/projects")]);
      setStats(s.data);
      setProjects(p.data);
      setProject((prev) => (prev && p.data.some((item) => item._id === prev) ? prev : p.data[0]?._id || ""));
    } catch (err) {
      setError(err.response?.data?.message || "Could not load dashboard");
    }
  }, []);

  const loadTasks = useCallback(async () => {
    try {
      const params = {};
      if (projectFilter) params.project = projectFilter;
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.search = search.trim();
      const { data } = await api.get("/tasks", { params });
      setTasks(data);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load tasks");
    }
  }, [projectFilter, statusFilter, search]);

  useEffect(() => {
    loadStatsAndProjects();
  }, [loadStatsAndProjects]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadTasks();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadTasks]);

  const selectedProjectMembers = useMemo(() => {
    const found = projects.find((p) => p._id === project);
    return found?.members || [];
  }, [projects, project]);

  async function refreshDashboardAndTasks() {
    const [s] = await Promise.all([api.get("/dashboard"), loadTasks()]);
    setStats(s.data);
  }

  async function addTask(e) {
    e.preventDefault();
    if (!project) return setError("Create or select a project first");
    setError("");
    try {
      await api.post("/tasks", {
        title,
        project,
        priority,
        assignee: assignee || undefined,
        dueDate: dueDate || undefined
      });
      setTitle("");
      setAssignee("");
      setDueDate("");
      await refreshDashboardAndTasks();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create task");
    }
  }

  async function changeTaskStatus(taskId, status) {
    setError("");
    try {
      await api.put(`/tasks/${taskId}`, { status });
      await refreshDashboardAndTasks();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update task");
    }
  }

  async function removeTask(id) {
    if (!window.confirm("Delete this task?")) return;
    setError("");
    try {
      await api.delete(`/tasks/${id}`);
      if (openCommentsId === id) setOpenCommentsId(null);
      await refreshDashboardAndTasks();
    } catch (err) {
      setError(err.response?.data?.message || "Could not delete task");
    }
  }

  async function addProject(e) {
    e.preventDefault();
    setError("");
    try {
      await api.post("/projects", { name: projectName, description: projectDescription });
      setProjectName("");
      setProjectDescription("");
      await loadStatsAndProjects();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create project");
    }
  }

  async function removeProject(id) {
    if (!window.confirm("Delete this project and all its tasks?")) return;
    setError("");
    try {
      await api.delete(`/projects/${id}`);
      if (projectFilter === id) setProjectFilter("");
      await Promise.all([loadStatsAndProjects(), loadTasks()]);
    } catch (err) {
      setError(err.response?.data?.message || "Could not delete project");
    }
  }

  return (
    <main className="container">
      <section className="hero">
        <div>
          <p className="eyebrow">WORKSPACE OVERVIEW</p>
          <h1>Your work, in one place.</h1>
          <p>Plan projects, track tasks and keep your team moving.</p>
        </div>
        <div className="hero-mark">TF</div>
      </section>

      {error && <p className="error">{error}</p>}

      <section className="stats">
        <div className="stat"><span>Total tasks</span><strong>{stats?.total ?? "—"}</strong></div>
        <div className="stat"><span>Completed</span><strong>{stats?.completed ?? "—"}</strong></div>
        <div className="stat"><span>In progress</span><strong>{stats?.inProgress ?? "—"}</strong></div>
        <div className="stat"><span>Completion</span><strong>{stats?.completionRate ?? 0}%</strong></div>
      </section>

      <section className="panel">
        <div className="section-head">
          <div><p className="eyebrow">TASK MANAGEMENT</p><h2>Tasks</h2></div>
          <div className="filters">
            <input className="search" placeholder="Search tasks..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
              <option value="">All projects</option>
              {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              <option value="todo">Todo</option>
              <option value="in-progress">In progress</option>
              <option value="done">Done</option>
            </select>
          </div>
        </div>

        <form className="new-task" onSubmit={addTask}>
          <input placeholder="What needs to be done?" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <select value={project} onChange={(e) => { setProject(e.target.value); setAssignee(""); }} disabled={!projects.length}>
            {!projects.length && <option value="">No projects available</option>}
            {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
          <select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="low">Low priority</option>
            <option value="medium">Medium priority</option>
            <option value="high">High priority</option>
          </select>
          <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">Unassigned</option>
            {selectedProjectMembers.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
          </select>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <button disabled={!projects.length}>Add task</button>
        </form>

        <div className="task-list">
          {tasks.map((task) => (
            <article className="task-card" key={task._id}>
              <div className="task">
                <div>
                  <strong>{task.title}</strong>
                  <p>
                    {task.project?.name || "Project"} · {task.assignee?.name || "Unassigned"} ·{" "}
                    <span className={`priority ${task.priority}`}>{task.priority}</span>
                    {task.dueDate ? ` · Due ${new Date(task.dueDate).toLocaleDateString()}` : ""}
                  </p>
                </div>
                <select
                  className={`status-select ${task.status}`}
                  value={task.status}
                  onChange={(e) => changeTaskStatus(task._id, e.target.value)}
                >
                  <option value="todo">todo</option>
                  <option value="in-progress">in-progress</option>
                  <option value="done">done</option>
                </select>
                <div className="actions">
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setOpenCommentsId((prev) => (prev === task._id ? null : task._id))}
                  >
                    {openCommentsId === task._id ? "Hide comments" : "Comments"}
                  </button>
                  <button type="button" className="danger" onClick={() => removeTask(task._id)}>Delete</button>
                </div>
              </div>
              {openCommentsId === task._id && <TaskComments taskId={task._id} />}
            </article>
          ))}
          {!tasks.length && <p className="empty">No tasks found.</p>}
        </div>
      </section>

      <section className="panel projects">
        <p className="eyebrow">YOUR WORKSPACES</p>
        <h2>Projects</h2>
        <form className="new-project" onSubmit={addProject}>
          <input placeholder="New project name" value={projectName} onChange={(e) => setProjectName(e.target.value)} required />
          <input placeholder="Description (optional)" value={projectDescription} onChange={(e) => setProjectDescription(e.target.value)} />
          <button>Create project</button>
        </form>
        {projects.map((p) => (
          <div className="project-row" key={p._id}>
            <div>
              <strong>{p.name}</strong>
              <p>{p.description || "No description"} · {p.members?.length || 1} member(s)</p>
            </div>
            <div className="actions">
              <span>{p.owner?.name || "Owner"}</span>
              {p.owner?._id === user.id && (
                <button type="button" className="danger" onClick={() => removeProject(p._id)}>Delete</button>
              )}
            </div>
          </div>
        ))}
        {!projects.length && <p className="empty">No projects yet.</p>}
      </section>
    </main>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(() => Boolean(localStorage.getItem("taskflow_token")));
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem("taskflow_token");
    if (!token) {
      setCheckingSession(false);
      return;
    }
    api.get("/auth/me")
      .then(({ data }) => setUser(data.user))
      .catch(() => localStorage.removeItem("taskflow_token"))
      .finally(() => setCheckingSession(false));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener("taskflow:unauthorized", onUnauthorized);
    return () => window.removeEventListener("taskflow:unauthorized", onUnauthorized);
  }, []);

  function logout() {
    localStorage.removeItem("taskflow_token");
    setUser(null);
    navigate("/");
  }

  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand"><span>TF</span> TaskFlow</Link>
        <div className="top-actions">
          {user ? (
            <>
              <span className="user-label">{user.name} · {user.role}</span>
              <button className="secondary" onClick={logout}>Sign out</button>
            </>
          ) : (
            <span className="user-label">Codebase Detective Challenge</span>
          )}
        </div>
      </header>
      {checkingSession ? (
        <main className="container"><p className="empty">Restoring session...</p></main>
      ) : (
        <Routes>
          <Route path="/" element={user ? <Dashboard user={user} /> : <AuthView onLogin={setUser} />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      )}
    </>
  );
}
