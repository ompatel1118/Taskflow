import Project from "../models/Project.js";
import { assertValidId, HttpError } from "./http.js";

export async function getAccessibleProjectIds(userId) {
  const projects = await Project.find({
    $or: [{ owner: userId }, { members: userId }]
  })
    .select("_id")
    .lean();
  return projects.map((p) => p._id);
}

export function isProjectMember(project, userId) {
  const uid = userId.toString();
  if (project.owner.toString() === uid) return true;
  return Array.isArray(project.members) && project.members.some((m) => m.toString() === uid);
}

export async function requireProjectAccess(projectId, userId) {
  assertValidId(projectId, "project ID");
  const project = await Project.findById(projectId);
  if (!project) throw new HttpError(404, "Project not found");
  if (!isProjectMember(project, userId)) {
    throw new HttpError(403, "You do not have access to this project");
  }
  return project;
}

export async function requireProjectOwner(projectId, userId) {
  assertValidId(projectId, "project ID");
  const project = await Project.findById(projectId);
  if (!project) throw new HttpError(404, "Project not found");
  if (project.owner.toString() !== userId.toString()) {
    throw new HttpError(403, "Only the project owner can perform this action");
  }
  return project;
}
