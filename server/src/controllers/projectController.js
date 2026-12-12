import Project from "../models/Project.js";
import Task from "../models/Task.js";
import Comment from "../models/Comment.js";
import { asyncHandler, HttpError } from "../utils/http.js";
import { requireProjectOwner } from "../utils/access.js";

export const listProjects = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const page = Math.max(Number(req.query.page) || 1, 1);

  const projects = await Project.find({
    $or: [{ owner: req.user._id }, { members: req.user._id }]
  })
    .populate("owner", "name email")
    .populate("members", "name email")
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  res.json(projects);
});

export const createProject = asyncHandler(async (req, res) => {
  const { name, description } = req.body;
  if (typeof name !== "string" || !name.trim()) {
    throw new HttpError(400, "Project name is required");
  }

  const project = await Project.create({
    name: name.trim(),
    description: typeof description === "string" ? description.trim() : "",
    owner: req.user._id,
    members: [req.user._id]
  });

  await project.populate("owner", "name email");
  await project.populate("members", "name email");
  res.status(201).json(project);
});

export const updateProject = asyncHandler(async (req, res) => {
  const project = await requireProjectOwner(req.params.id, req.user._id);

  const updates = {};
  if (typeof req.body.name === "string") {
    if (!req.body.name.trim()) throw new HttpError(400, "Project name cannot be empty");
    updates.name = req.body.name.trim();
  }
  if (typeof req.body.description === "string") {
    updates.description = req.body.description.trim();
  }

  const updated = await Project.findByIdAndUpdate(project._id, updates, {
    new: true,
    runValidators: true
  })
    .populate("owner", "name email")
    .populate("members", "name email");

  res.json(updated);
});

export const deleteProject = asyncHandler(async (req, res) => {
  const project = await requireProjectOwner(req.params.id, req.user._id);

  const tasks = await Task.find({ project: project._id }).select("_id").lean();
  const taskIds = tasks.map((t) => t._id);
  if (taskIds.length > 0) {
    await Comment.deleteMany({ task: { $in: taskIds } });
    await Task.deleteMany({ _id: { $in: taskIds } });
  }
  await Project.findByIdAndDelete(project._id);

  res.json({ message: "Project deleted" });
});
