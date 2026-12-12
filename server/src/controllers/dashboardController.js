import Task from "../models/Task.js";
import { asyncHandler } from "../utils/http.js";
import { getAccessibleProjectIds } from "../utils/access.js";

export const getDashboard = asyncHandler(async (req, res) => {
  const projectIds = await getAccessibleProjectIds(req.user._id);

  const grouped = await Task.aggregate([
    { $match: { project: { $in: projectIds } } },
    { $group: { _id: "$status", count: { $sum: 1 } } }
  ]);

  const counts = { todo: 0, "in-progress": 0, done: 0 };
  for (const row of grouped) {
    if (row._id in counts) counts[row._id] = row.count;
  }

  const completed = counts.done;
  const inProgress = counts["in-progress"];
  const pending = counts.todo;
  const total = completed + inProgress + pending;

  res.json({
    total,
    completed,
    inProgress,
    pending,
    completionRate: total ? Math.round((completed / total) * 100) : 0
  });
});
