// ============================================
// services/taskService.js
// CRUD helpers for the Task collection
// ============================================
const { Task, User } = require('../models');

/** Create one or many tasks */
async function createTasks(tasksArray) {
  const created = await Task.insertMany(tasksArray);
  return created;
}

/** Validate that task owners exist in the User database */
async function validateTaskOwners(tasksArray) {
  const validatedTasks = [];
  const validationLog = {
    checked: 0,
    valid: 0,
    invalid: 0,
    replacements: []
  };

  for (const task of tasksArray) {
    validationLog.checked++;

    // If task has no owner or is UNASSIGNED, skip validation
    if (!task.owner || task.owner === 'UNASSIGNED') {
      validatedTasks.push(task);
      validationLog.valid++;
      continue;
    }

    // Check if owner exists in User collection
    const ownerExists = await User.findOne({
      $or: [
        { name: { $regex: task.owner, $options: 'i' } },
        { email: { $regex: task.owner, $options: 'i' } }
      ]
    });

    if (ownerExists) {
      // Owner valid, keep as-is
      validatedTasks.push(task);
      validationLog.valid++;
    } else {
      // Owner not found, replace with UNASSIGNED and flag for clarification
      validatedTasks.push({
        ...task,
        owner: 'UNASSIGNED',
        clarificationNeeded: true,
        originalOwnerAttempt: task.owner,
        validationNote: `Assigned to "${task.owner}" but no matching user found in database`
      });
      validationLog.invalid++;
      validationLog.replacements.push({
        taskTitle: task.title,
        attemptedOwner: task.owner,
        result: 'UNASSIGNED'
      });
    }
  }

  return { validatedTasks, validationLog };
}

/** Get all tasks, newest first */
async function getAllTasks() {
  return Task.find().sort({ createdAt: -1 });
}

/** Update a task by its Mongo _id */
async function updateTask(id, updates) {
  return Task.findByIdAndUpdate(id, updates, { new: true });
}

/** Find tasks that are overdue and not yet breached */
async function getOverdueTasks() {
  return Task.find({
    deadline: { $lt: new Date() },
    status: { $nin: ['COMPLETED'] },
    slaBreached: false
  });
}

/** Mark a task as SLA-breached and reassign */
async function breachAndReassign(taskId, newOwner) {
  return Task.findByIdAndUpdate(
    taskId,
    { slaBreached: true, status: 'REASSIGNED', reassignedTo: newOwner },
    { new: true }
  );
}

module.exports = { createTasks, getAllTasks, updateTask, getOverdueTasks, breachAndReassign, validateTaskOwners };
