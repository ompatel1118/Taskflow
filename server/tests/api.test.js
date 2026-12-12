import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-for-taskflow-suite";
process.env.USE_IN_MEMORY_DB = "true";
process.env.CLIENT_URL = "http://localhost:5173";

const { app } = await import("../src/server.js");
const { default: User } = await import("../src/models/User.js");
const { default: Project } = await import("../src/models/Project.js");
const { default: Task } = await import("../src/models/Task.js");
const { default: Comment } = await import("../src/models/Comment.js");

let mongod;
let server;
let baseUrl;

async function api(path, { method = "GET", token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}/api`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server?.close(resolve));
  await mongoose.disconnect();
  await mongod?.stop();
});

describe("TaskFlow API Security & Bug Regression Suite", () => {
  let tokenA;
  let tokenB;
  let userA;
  let userB;
  let projectA;
  let taskA;

  it("rejects weak registration, NoSQL login payloads, and unauthenticated requests", async () => {
    const weak = await api("/auth/register", {
      method: "POST",
      body: { name: "Bob", email: "bob@test.local", password: "123" }
    });
    assert.equal(weak.status, 400);

    const nosql = await api("/auth/login", {
      method: "POST",
      body: { email: { $ne: null }, password: "Admin123!" }
    });
    assert.equal(nosql.status, 400);

    const unauth = await api("/projects");
    assert.equal(unauth.status, 401);
  });

  it("registers users, logs in, and hydrates /auth/me without password", async () => {
    const regA = await api("/auth/register", {
      method: "POST",
      body: { name: "Alice", email: "Alice@Test.Local", password: "Password123!" }
    });
    assert.equal(regA.status, 201);
    tokenA = regA.data.token;
    userA = regA.data.user;
    assert.equal(userA.email, "alice@test.local");

    const regB = await api("/auth/register", {
      method: "POST",
      body: { name: "Bob", email: "bob@test.local", password: "Password123!" }
    });
    assert.equal(regB.status, 201);
    tokenB = regB.data.token;
    userB = regB.data.user;

    const me = await api("/auth/me", { token: tokenA });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, "alice@test.local");
    assert.equal(me.data.user.password, undefined);
  });

  it("prevents IDOR and mass assignment on projects", async () => {
    const created = await api("/projects", {
      method: "POST",
      token: tokenA,
      body: { name: "Alice Secret Project", description: "Private" }
    });
    assert.equal(created.status, 201);
    projectA = created.data;

    // User B cannot update or delete Alice's project
    const updB = await api(`/projects/${projectA._id}`, {
      method: "PUT",
      token: tokenB,
      body: { name: "Hijacked" }
    });
    assert.equal(updB.status, 403);

    const delB = await api(`/projects/${projectA._id}`, {
      method: "DELETE",
      token: tokenB
    });
    assert.equal(delB.status, 403);

    // Mass assignment: Alice cannot change owner via PUT
    const massUpd = await api(`/projects/${projectA._id}`, {
      method: "PUT",
      token: tokenA,
      body: { name: "Alice Updated", owner: userB.id }
    });
    assert.equal(massUpd.status, 200);
    assert.equal(massUpd.data.owner._id, userA.id);
  });

  it("prevents IDOR, mass assignment, invalid ObjectIds, and ReDoS on tasks & comments", async () => {
    const created = await api("/tasks", {
      method: "POST",
      token: tokenA,
      body: { title: "Secret Task", project: projectA._id, priority: "high" }
    });
    assert.equal(created.status, 201);
    taskA = created.data;

    // User B cannot list Alice's tasks
    const listB = await api("/tasks", { token: tokenB });
    assert.equal(listB.status, 200);
    assert.equal(listB.data.length, 0);

    // User B cannot create task in Alice's project, update, delete, or comment
    const createB = await api("/tasks", {
      method: "POST",
      token: tokenB,
      body: { title: "Intruder", project: projectA._id }
    });
    assert.equal(createB.status, 403);

    const updB = await api(`/tasks/${taskA._id}`, {
      method: "PUT",
      token: tokenB,
      body: { status: "done" }
    });
    assert.equal(updB.status, 403);

    const commentB = await api(`/tasks/${taskA._id}/comments`, {
      method: "POST",
      token: tokenB,
      body: { body: "Snooping" }
    });
    assert.equal(commentB.status, 403);

    // Invalid ObjectId returns 400 instead of crashing
    const badId = await api("/tasks/not-a-valid-id", {
      method: "PUT",
      token: tokenA,
      body: { status: "done" }
    });
    assert.equal(badId.status, 400);

    // Regex metacharacters in search do not crash
    const regexSearch = await api("/tasks?search=" + encodeURIComponent("[("), { token: tokenA });
    assert.equal(regexSearch.status, 200);

    // Mass assignment on task cannot overwrite createdBy
    const massTask = await api(`/tasks/${taskA._id}`, {
      method: "PUT",
      token: tokenA,
      body: { status: "in-progress", createdBy: userB.id }
    });
    assert.equal(massTask.status, 200);
    assert.equal(massTask.data.createdBy._id, userA.id);
    assert.equal(massTask.data.status, "in-progress");
  });

  it("computes accurate dashboard metrics and cascades project deletion", async () => {
    await api("/tasks", {
      method: "POST",
      token: tokenA,
      body: { title: "Todo Task", project: projectA._id }
    });

    const dash = await api("/dashboard", { token: tokenA });
    assert.equal(dash.status, 200);
    assert.equal(dash.data.total, 2);
    assert.equal(dash.data.inProgress, 1);
    assert.equal(dash.data.pending, 1);
    assert.equal(dash.data.completed, 0);

    // Add comment and delete project -> tasks and comments should cascade delete
    await api(`/tasks/${taskA._id}/comments`, {
      method: "POST",
      token: tokenA,
      body: { body: "Cascade check" }
    });

    const del = await api(`/projects/${projectA._id}`, {
      method: "DELETE",
      token: tokenA
    });
    assert.equal(del.status, 200);

    assert.equal(await Task.countDocuments({ project: projectA._id }), 0);
    assert.equal(await Comment.countDocuments({ task: taskA._id }), 0);
  });
});
