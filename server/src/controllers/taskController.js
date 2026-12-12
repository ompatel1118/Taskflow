import Task from "../models/Task.js";
import Comment from "../models/Comment.js";
import User from "../models/User.js";
import { assertValidId, asyncHandler, HttpError } from "../utils/http.js";
import { getAccessibleProjectIds, isProjectMember, requireProjectAccess } from "../utils/access.js";

const ALLOWED_STATUSES = new Set(["todo", "in-progress", "done"]);
const ALLOWED_PRIORITIES = new Set(["low", "medium", "high"]);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function validateAssignee(assigneeId, project) {
  if (!assigneeId) return undefined;
  assertValidId(assigneeId, "assignee ID");
  const user = await User.findById(assigneeId).select("_id").lean();
  if (!user) throw new HttpError(404, "Assignee user not found");
  if (!isProjectMember(project, assigneeId)) {
    throw new HttpError(400, "Assignee must be a member of the project");
  }
  return assigneeId;
}

export const listTasks = asyncHandler(async (req, res) => {
  const filter = {};

  if (req.query.project) {
    await requireProjectAccess(req.query.project, req.user._id);
    filter.project = req.query.project;
  } else {
    const projectIds = await getAccessibleProjectIds(req.user._id);
    filter.project = { $in: projectIds };
  }

  if (req.query.status) {
    if (!ALLOWED_STATUSES.has(req.query.status)) {
      throw new HttpError(400, "Invalid status filter");
    }
    filter.status = req.query.status;
  }

  if (typeof req.query.search === "string" && req.query.search.trim()) {
    const safeSearch = escapeRegex(req.query.search.trim().slice(0, 100));
    filter.title = { $regex: safeSearch, $options: "i" };
  }

  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const page = Math.max(Number(req.query.page) || 1, 1);

  const tasks = await Task.find(filter)
    .populate("assignee", "name email")
    .populate("createdBy", "name email")
    .populate("project", "name")
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  res.json(tasks);
});

export const createTask = asyncHandler(async (req, res) => {
  const { title, description, project: projectId, assignee, priority, dueDate } = req.body;
  if (typeof title !== "string" || !title.trim() || !projectId) {
    throw new HttpError(400, "Title and project are required");
  }

  const project = await requireProjectAccess(projectId, req.user._id);
  const validAssignee = await validateAssignee(assignee, project);

  if (priority !== undefined && !ALLOWED_PRIORITIES.has(priority)) {
    throw new HttpError(400, "Invalid priority");
  }

  const task = await Task.create({
    title: title.trim(),
    description: typeof description === "string" ? description.trim() : "",
    project: project._id,
    assignee: validAssignee,
    priority: priority || "medium",
    dueDate: dueDate || undefined,
    createdBy: req.user._id
  });

  await task.populate("assignee", "name email");
  await task.populate("createdBy", "name email");
  await task.populate("project", "name");
  res.status(201).json(task);
});

export const updateTask = asyncHandler(async (req, res) => {
  assertValidId(req.params.id, "task ID");
  const existing = await Task.findById(req.params.id);
  if (!existing) throw new HttpError(404, "Task not found");

  const project = await requireProjectAccess(existing.project, req.user._id);

  const updates = {};
  if (typeof req.body.title === "string") {
    if (!req.body.title.trim()) throw new HttpError(400, "Title cannot be empty");
    updates.title = req.body.title.trim();
  }
  if (typeof req.body.description === "string") {
    updates.description = req.body.description.trim();
  }
  if (req.body.status !== undefined) {
    if (!ALLOWED_STATUSES.has(req.body.status)) throw new HttpError(400, "Invalid status");
    updates.status = req.body.status;
  }
  if (req.body.priority !== undefined) {
    if (!ALLOWED_PRIORITIES.has(req.body.priority)) throw new HttpError(400, "Invalid priority");
    updates.priority = req.body.priority;
  }
  if (req.body.assignee !== undefined) {
    updates.assignee = req.body.assignee === null || req.body.assignee === ""
      ? null
      : await validateAssignee(req.body.assignee, project);
  }
  if (req.body.dueDate !== undefined) {
    updates.dueDate = req.body.dueDate || null;
  }

  const updated = await Task.findByIdAndUpdate(existing._id, updates, {
    new: true,
    runValidators: true
  })
    .populate("assignee", "name email")
    .populate("createdBy", "name email")
    .populate("project", "name");

  res.json(updated);
});

export const deleteTask = asyncHandler(async (req, res) => {
  assertValidId(req.params.id, "task ID");
  const task = await Task.findById(req.params.id);
  if (!task) throw new HttpError(404, "Task not found");

  await requireProjectAccess(task.project, req.user._id);
  await Task.findByIdAndDelete(task._id);
  await Comment.deleteMany({ task: task._id });

  res.json({ message: "Task deleted" });
});

export const addComment = asyncHandler(async (req, res) => {
  assertValidId(req.params.id, "task ID");
  const { body } = req.body;
  if (typeof body !== "string" || !body.trim()) {
    throw new HttpError(400, "Comment cannot be empty");
  }

  const task = await Task.findById(req.params.id);
  if (!task) throw new HttpError(404, "Task not found");
  await requireProjectAccess(task.project, req.user._id);

  const comment = await Comment.create({
    task: task._id,
    author: req.user._id,
    body: body.trim()
  });

  await comment.populate("author", "name");
  res.status(201).json(comment);
});

export const getComments = asyncHandler(async (req, res) => {
  assertValidId(req.params.id, "task ID");
  const task = await Task.findById(req.params.id);
  if (!task) throw new HttpError(404, "Task not found");
  await requireProjectAccess(task.project, req.user._id);

  const comments = await Comment.find({ task: task._id })
    .populate("author", "name")
    .sort({ createdAt: 1 })
    .lean();

  res.json(comments);
});
