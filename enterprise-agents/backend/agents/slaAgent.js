// ============================================
// agents/slaAgent.js
// Monitors tasks for SLA breaches and acts
// ============================================
const { callLLM, parseLLMJson } = require('../services/llmService');
const { logAction } = require('../services/loggerService');
const { getOverdueTasks, breachAndReassign, getAllTasks } = require('../services/taskService');
const { sendSLABreachEmail } = require('../services/communicationService');
const { withRetry } = require('./errorHandlingAgent');
const { User } = require('../models');

// Available fallback assignees when a task has no owner (email addresses)
const FALLBACK_ASSIGNEES = ['manager@enterprise.ai', 'team-lead@enterprise.ai', 'supervisor@enterprise.ai'];

/**
 * Look up user email address by name or email.
 * Returns null if not found.
 */
async function getOwnerEmail(ownerIdentifier) {
  if (!ownerIdentifier) return null;

  // If it's already an email, return it
  if (ownerIdentifier.includes('@')) {
    return ownerIdentifier;
  }

  // Try to find by name
  const user = await User.findOne({
    $or: [
      { name: { $regex: ownerIdentifier, $options: 'i' } },
      { email: { $regex: ownerIdentifier, $options: 'i' } }
    ]
  });

  return user ? user.email : null;
}

const SYSTEM_PROMPT = `You are an enterprise SLA monitoring AI.
Analyze the list of overdue tasks and provide reassignment recommendations.

Return ONLY valid JSON:
{
  "analysis": "brief summary of SLA situation",
  "bottleneck": "main bottleneck identified",
  "recommendations": [
    {
      "taskId": "task _id string",
      "taskTitle": "task title",
      "currentOwner": "current owner",
      "recommendedOwner": "suggested new owner",
      "reason": "why reassign",
      "urgency": "CRITICAL|HIGH|MEDIUM"
    }
  ],
  "riskScore": number between 0-100
}`;

/**
 * Run SLA check on all tasks.
 * @param {string} workflowId
 * @param {number} step
 */
async function checkSLA(workflowId, step) {
  await logAction({
    agentName: 'SLAAgent',
    action: '🔍 Starting SLA breach detection scan...',
    status: 'INFO',
    workflowId,
    step
  });

  // Get all overdue tasks from DB
  const overdueTasks = await getOverdueTasks();
  // Also grab recent tasks to analyze risk
  const allTasks = await getAllTasks();

  await logAction({
    agentName: 'SLAAgent',
    action: `📊 Found ${overdueTasks.length} overdue tasks out of ${allTasks.length} total`,
    status: overdueTasks.length > 0 ? 'FAILURE' : 'SUCCESS',
    details: { overdueCount: overdueTasks.length, totalCount: allTasks.length },
    workflowId,
    step
  });

  if (overdueTasks.length === 0) {
    await logAction({
      agentName: 'SLAAgent',
      action: '✅ No SLA breaches detected — all tasks on track',
      status: 'SUCCESS',
      workflowId,
      step
    });
    return { breaches: 0, reassignments: [], riskScore: 0, analysis: 'All tasks on track' };
  }

  // Ask LLM to analyze and suggest reassignments
  const taskSummary = overdueTasks.map(t => ({
    _id: t._id,
    title: t.title,
    owner: t.owner,
    deadline: t.deadline,
    priority: t.priority,
    daysOverdue: Math.ceil((new Date() - new Date(t.deadline)) / (1000 * 60 * 60 * 24))
  }));

  const { result: llmRaw, escalated } = await withRetry(
    () => callLLM(SYSTEM_PROMPT, `Overdue tasks requiring SLA action:\n${JSON.stringify(taskSummary, null, 2)}`),
    { agentName: 'SLAAgent', action: 'SLA analysis', workflowId, step, simulate: false }
  );

  let slaAnalysis = { analysis: 'Analysis unavailable', recommendations: [], riskScore: 50 };

  if (!escalated && llmRaw) {
    try {
      slaAnalysis = parseLLMJson(llmRaw);
    } catch (e) {
      console.error('SLAAgent: JSON parse error', e.message);
    }
  }

  // Execute reassignments
  const reassigned = [];
  for (const rec of (slaAnalysis.recommendations || [])) {
    const task = overdueTasks.find(t => t._id.toString() === rec.taskId || t.title === rec.taskTitle);
    if (!task) continue;

    // Pick a fallback assignee if LLM didn't suggest one
    const newOwnerName = rec.recommendedOwner && rec.recommendedOwner !== task.owner
      ? rec.recommendedOwner
      : FALLBACK_ASSIGNEES[Math.floor(Math.random() * FALLBACK_ASSIGNEES.length)];

    // ── CRITICAL FIX: Look up email address for the new owner ──
    let newOwnerEmail = await getOwnerEmail(newOwnerName);
    
    // If we can't find the email, use a fallback
    if (!newOwnerEmail) {
      newOwnerEmail = FALLBACK_ASSIGNEES[Math.floor(Math.random() * FALLBACK_ASSIGNEES.length)];
      await logAction({
        agentName: 'SLAAgent',
        action: `⚠️ Owner email not found for "${newOwnerName}" — using fallback: ${newOwnerEmail}`,
        status: 'FAILURE',
        workflowId,
        step
      });
    }

    // Update task with new owner
    await breachAndReassign(task._id, newOwnerName);

    // ── Send SLA breach email with valid recipient ──
    if (newOwnerEmail && newOwnerEmail.includes('@')) {
      const emailResult = await sendSLABreachEmail({
        to: newOwnerEmail,  // Now passing email address, not name
        ownerName: newOwnerName,
        taskTitle: task.title,
        description: task.description || 'No description',
        deadline: task.deadline,
        daysOverdue: Math.ceil((new Date() - new Date(task.deadline)) / (1000 * 60 * 60 * 24)),
        priority: task.priority || 'HIGH',
        previousOwner: task.owner
      });

      if (!emailResult.success) {
        await logAction({
          agentName: 'SLAAgent',
          action: `⚠️ Failed to send SLA alert to ${newOwnerEmail}: ${emailResult.error}`,
          status: 'FAILURE',
          workflowId,
          step
        });
      } else {
        await logAction({
          agentName: 'SLAAgent',
          action: `📧 SLA breach alert sent to ${newOwnerEmail}`,
          status: 'SUCCESS',
          workflowId,
          step
        });
      }
    } else {
      await logAction({
        agentName: 'SLAAgent',
        action: `⚠️ Invalid email for ${newOwnerName} — skipping SLA alert email`,
        status: 'FAILURE',
        workflowId,
        step
      });
    }

    await logAction({
      agentName: 'SLAAgent',
      action: `🔄 Task "${task.title}" reassigned from "${task.owner}" → "${newOwnerName}"`,
      status: 'SUCCESS',
      details: { taskId: task._id, oldOwner: task.owner, newOwner: newOwnerName, newOwnerEmail, urgency: rec.urgency },
      workflowId,
      step
    });

    reassigned.push({ task: task.title, from: task.owner, to: newOwnerName, email: newOwnerEmail });
  }

  // Log the final SLA report
  await logAction({
    agentName: 'SLAAgent',
    action: `📋 SLA report: ${overdueTasks.length} breaches, ${reassigned.length} reassigned. Risk score: ${slaAnalysis.riskScore}/100`,
    status: 'INFO',
    details: { analysis: slaAnalysis.analysis, bottleneck: slaAnalysis.bottleneck, riskScore: slaAnalysis.riskScore },
    workflowId,
    step
  });

  return {
    breaches: overdueTasks.length,
    reassignments: reassigned,
    riskScore: slaAnalysis.riskScore,
    analysis: slaAnalysis.analysis,
    bottleneck: slaAnalysis.bottleneck
  };
}

module.exports = { checkSLA };
