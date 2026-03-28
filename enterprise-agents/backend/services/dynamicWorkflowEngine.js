// ============================================
// services/dynamicWorkflowEngine.js
// Support dynamic branching instead of fixed linear flow
// ============================================
const { Task, User } = require('../models');
const { logAction } = require('./loggerService');
const { makeAssignmentDecision } = require('./orchestratorDecisionEngine');

/**
 * Workflow State Machine - defines different paths through the workflow
 * 
 * FLOW:
 * START
 *   ↓
 * CHECK_UNASSIGNED
 *   ├─ YES → AUTO_ASSIGN_BRANCH
 *   └─ NO → CHECK_PRIORITY_BRANCH
 *       ├─ CRITICAL → ESCALATION_CHECK
 *       ├─ HIGH → STANDARD_PROCESSING
 *       └─ MEDIUM/LOW → STANDARD_PROCESSING
 *
 * AUTO_ASSIGN_BRANCH:
 *   → Find best assignee → STANDARD_PROCESSING
 *
 * ESCALATION_CHECK:
 *   ├─ YES → ESCALATE
 *   └─ NO → STANDARD_PROCESSING
 *
 * STANDARD_PROCESSING:
 *   → Check overdue
 *   ├─ YES → OVERDUE_BRANCH
 *   └─ NO → CHECK_BLOCKED
 *       ├─ YES → REQUEST_CLARIFICATION
 *       └─ NO → READY_FOR_EXECUTION
 *
 * OVERDUE_BRANCH:
 *   → Determine recovery action
 *   ├─ Reassign
 *   ├─ Escalate
 *   └─ Request clarification
 *
 * END: READY_FOR_EXECUTION or ESCALATED
 */

/**
 * Check if task is unassigned
 */
function checkUnassigned(task) {
  return !task.owner || task.owner === 'UNASSIGNED';
}

/**
 * Check if task is overdue
 */
function checkOverdue(task) {
  if (!task.deadline) return false;
  return new Date(task.deadline) < new Date();
}

/**
 * Check if task is blocked (needs clarification)
 */
function checkBlocked(task) {
  return task.clarificationNeeded === true || !task.description;
}

/**
 * Determine the next workflow step based on conditions
 */
function determineNextStep(task) {
  const steps = [];

  // Step 1: Check if unassigned
  if (checkUnassigned(task)) {
    return {
      currentStep: 'UNASSIGNED_CHECK',
      nextStep: 'AUTO_ASSIGN',
      reason: 'Task has no owner assigned'
    };
  }

  // Step 2: Check priority
  const priorityLevel = task.priority || 'MEDIUM';
  if (priorityLevel === 'CRITICAL') {
    return {
      currentStep: 'PRIORITY_CHECK',
      nextStep: 'ESCALATION_CHECK',
      reason: `Task is marked as ${priorityLevel} priority`
    };
  }

  // Step 3: Check if overdue
  if (checkOverdue(task)) {
    const daysOverdue = Math.ceil((new Date() - new Date(task.deadline)) / (1000 * 60 * 60 * 24));
    return {
      currentStep: 'DEADLINE_CHECK',
      nextStep: 'OVERDUE_BRANCH',
      reason: `Task is ${daysOverdue} days overdue`,
      daysOverdue
    };
  }

  // Step 4: Check if blocked
  if (checkBlocked(task)) {
    return {
      currentStep: 'CLARITY_CHECK',
      nextStep: 'REQUEST_CLARIFICATION',
      reason: 'Task lacks description or needs clarification'
    };
  }

  // Default: Ready for execution
  return {
    currentStep: 'FINAL_CHECK',
    nextStep: 'READY_FOR_EXECUTION',
    reason: 'All conditions passed, task ready for work'
  };
}

/**
 * Execute AUTO_ASSIGN branch
 */
async function executeAutoAssignBranch(task, workflowId) {
  console.log(`\\n📍 Branch: AUTO_ASSIGN`);
  const decision = await makeAssignmentDecision(task, workflowId);

  if (decision.success) {
    const updatedTask = await Task.findByIdAndUpdate(
      task._id,
      {
        owner: decision.assignment.name,
        ownerEmail: decision.assignment.email,
        status: 'PENDING'
      },
      { new: true }
    );

    await logAction({
      agentName: 'OrchestratorAgent',
      action: `✅ Auto-assigned task to ${decision.assignment.name}`,
      reasoning: decision.reasoning,
      status: 'SUCCESS',
      details: { taskId: task._id, assignee: decision.assignment.name },
      workflowId
    });

    // Continue to next step
    return { success: true, task: updatedTask, nextStep: determineNextStep(updatedTask) };
  } else {
    // Assignment failed - escalate
    await logAction({
      agentName: 'OrchestratorAgent',
      action: `❌ Could not auto-assign - escalating`,
      reasoning: `No suitable employees available. ${decision.reasoning}`,
      status: 'ESCALATED',
      details: { taskId: task._id },
      workflowId
    });

    return { success: false, escalate: true, reason: decision.reasoning };
  }
}

/**
 * Execute OVERDUE_BRANCH
 */
async function executeOverdueBranch(task, daysOverdue, workflowId) {
  console.log(`\\n📍 Branch: OVERDUE_HANDLING (${daysOverdue} days overdue)`);

  const decision = await makeAssignmentDecision(task, workflowId);

  if (daysOverdue > 7) {
    // Severe overdue - escalate
    await logAction({
      agentName: 'OrchestratorAgent',
      action: `🚨 Severe overdue detected - ESCALATING to director`,
      reasoning: `Task is ${daysOverdue} days overdue - critical attention needed`,
      status: 'ESCALATED',
      details: { taskId: task._id, daysOverdue },
      workflowId
    });

    return { escalate: true, level: 'DIRECTOR' };
  } else if (daysOverdue > 3) {
    // Moderate overdue - try to reassign
    if (decision.success && decision.assignment._id.toString() !== task.owner) {
      const updatedTask = await Task.findByIdAndUpdate(
        task._id,
        {
          owner: decision.assignment.name,
          ownerEmail: decision.assignment.email,
          status: 'REASSIGNED'
        },
        { new: true }
      );

      await logAction({
        agentName: 'OrchestratorAgent',
        action: `🔄 Reassigned overdue task to ${decision.assignment.name}`,
        reasoning: `Task ${daysOverdue} days overdue. Original owner: ${task.owner}`,
        status: 'SUCCESS',
        details: { taskId: task._id, fromOwner: task.owner, toOwner: decision.assignment.name },
        workflowId
      });

      return { success: true, reassigned: true, newOwner: decision.assignment.name };
    } else {
      // Can't reassign - escalate to manager
      await logAction({
        agentName: 'OrchestratorAgent',
        action: `⚠️ Overdue task cannot be reassigned - escalating to manager`,
        reasoning: `Task ${daysOverdue} days overdue. Current owner: ${task.owner}`,
        status: 'ESCALATED',
        details: { taskId: task._id },
        workflowId
      });

      return { escalate: true, level: 'MANAGER' };
    }
  }

  return { handled: true };
}

/**
 * Execute REQUEST_CLARIFICATION branch
 */
async function executeRequestClarificationBranch(task, workflowId) {
  console.log(`\\n📍 Branch: REQUEST_CLARIFICATION`);

  await Task.findByIdAndUpdate(
    task._id,
    { clarificationNeeded: true },
    { new: true }
  );

  await logAction({
    agentName: 'OrchestratorAgent',
    action: `❓ Requesting clarification from task owner`,
    reasoning: task.clarificationQuestion || 'Task details are ambiguous',
    status: 'INFO',
    details: { taskId: task._id, taskOwner: task.owner },
    workflowId
  });

  return { success: true, awaitingClarification: true };
}

/**
 * Main dynamic workflow executor
 */
async function executeWorkflowWithBranching(task, workflowId) {
  console.log(`\\n═══════════════════════════════════════`);
  console.log(`🔄 Starting Dynamic Workflow Execution`);
  console.log(`   Task: ${task.title}`);
  console.log(`   Current Owner: ${task.owner}`);
  console.log(`═══════════════════════════════════════\\n`);

  const executionPath = [];
  let currentTask = task;
  let shouldContinue = true;
  let result = null;

  while (shouldContinue) {
    // Determine next step
    const stepInfo = determineNextStep(currentTask);
    executionPath.push({
      step: stepInfo.nextStep,
      reason: stepInfo.reason,
      timestamp: new Date().toISOString()
    });

    console.log(`\\n➜ Next Step: ${stepInfo.nextStep}`);
    console.log(`  Reason: ${stepInfo.reason}`);

    // Execute the branch
    switch (stepInfo.nextStep) {
      case 'AUTO_ASSIGN':
        result = await executeAutoAssignBranch(currentTask, workflowId);
        if (result.success) {
          currentTask = result.task;
        } else if (result.escalate) {
          shouldContinue = false;
        }
        break;

      case 'OVERDUE_BRANCH':
        result = await executeOverdueBranch(currentTask, stepInfo.daysOverdue, workflowId);
        shouldContinue = false;
        break;

      case 'REQUEST_CLARIFICATION':
        result = await executeRequestClarificationBranch(currentTask, workflowId);
        shouldContinue = false;
        break;

      case 'ESCALATION_CHECK':
        result = { escalate: true, level: 'MANAGER' };
        shouldContinue = false;
        break;

      case 'READY_FOR_EXECUTION':
        result = { ready: true, task: currentTask };
        shouldContinue = false;
        break;

      default:
        shouldContinue = false;
        result = { ready: true, task: currentTask };
    }
  }

  console.log(`\\n═══════════════════════════════════════`);
  console.log(`✅ Workflow Execution Complete`);
  console.log(`   Path: ${executionPath.map(p => p.step).join(' → ')}`);
  console.log(`═══════════════════════════════════════\\n`);

  return {
    success: true,
    executionPath,
    finalTask: currentTask,
    result
  };
}

module.exports = {
  checkUnassigned,
  checkOverdue,
  checkBlocked,
  determineNextStep,
  executeAutoAssignBranch,
  executeOverdueBranch,
  executeRequestClarificationBranch,
  executeWorkflowWithBranching
};
