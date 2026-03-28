// ============================================
// services/orchestratorDecisionEngine.js
// Intelligent decision-making for task assignment & escalation
// ============================================
const { User, Task } = require('../models');
const { logDecision } = require('./loggerService');

/**
 * Detect task priority from multiple factors
 */
function detectTaskPriority(task, context = {}) {
  let priority = 'MEDIUM';
  let confidenceScore = 0;
  const factors = [];

  // Factor 1: Title keywords
  const criticalKeywords = ['urgent', 'critical', 'asap', 'emergency', 'deploy','production'];
  if (criticalKeywords.some(kw => task.title.toLowerCase().includes(kw))) {
    priority = 'CRITICAL';
    confidenceScore += 40;
    factors.push('Title matches critical keywords');
  }

  // Factor 2: Explicit priority field
  if (task.priority) {
    priority = task.priority;
    confidenceScore += 30;
    factors.push(`Explicit priority: ${task.priority}`);
  }

  // Factor 3: Deadline proximity
  if (task.deadline) {
    const daysUntilDeadline = (new Date(task.deadline) - new Date()) / (1000 * 60 * 60 * 24);
    if (daysUntilDeadline < 1) {
      priority = 'CRITICAL';
      confidenceScore += 30;
      factors.push(`Deadline within 24 hours (${daysUntilDeadline.toFixed(1)} days)`);
    } else if (daysUntilDeadline < 3) {
      if (priority !== 'CRITICAL') priority = 'HIGH';
      confidenceScore += 20;
      factors.push(`Deadline within 3 days (${daysUntilDeadline.toFixed(1)} days)`);
    }
  }

  // Factor 4: Dependencies or blocking status
  if (task.clarificationNeeded || context.isBlocked) {
    priority = 'HIGH';
    confidenceScore += 25;
    factors.push('Task is blocked or needs clarification');
  }

  return {
    priority,
    confidenceScore: Math.min(confidenceScore, 100),
    factors,
    reasoning: factors.join('; ')
  };
}

/**
 * Find best employee to assign task to
 */
async function findBestAssignee(task, workflowId) {
  const factors = [];
  let selectedAssignee = null;
  let selectionScore = 0;

  try {
    // Get all employees
    const employees = await User.find(
      { role: 'employee' },
      { name: 1, email: 1, department: 1, _id: 1 }
    );

    if (employees.length === 0) {
      return {
        success: false,
        error: 'No employees found',
        reasoning: 'No employees available in system'
      };
    }

    // Score each employee
    const scores = await Promise.all(employees.map(async (emp) => {
      let score = 0;
      const empFactors = [];

      // Factor 1: Department match
      if (task.meetingFolder && task.meetingFolder.includes(emp.department)) {
        score += 30;
        empFactors.push(`Department match: ${emp.department}`);
      }

      // Factor 2: Current workload (count assigned tasks)
      const taskCount = await Task.countDocuments({
        owner: emp.name,
        status: { $ne: 'COMPLETED' }
      });

      const workloadScore = Math.max(0, 50 - (taskCount * 5)); // Penalize busy employees
      score += workloadScore;
      empFactors.push(`Workload: ${taskCount} active tasks (score: ${workloadScore})`);

      // Factor 3: No recent failures (check if they completed recent tasks successfully)
      const recentTasks = await Task.countDocuments({
        owner: emp.name,
        status: 'COMPLETED',
        completedAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } // Last 7 days
      });

      if (recentTasks > 0) {
        score += 20;
        empFactors.push(`Recent completions: ${recentTasks} tasks in past week`);
      }

      return { employee: emp, score, factors: empFactors };
    }));

    // Select best match
    const bestMatch = scores.reduce((best, current) => 
      current.score > best.score ? current : best
    );

    selectedAssignee = bestMatch.employee;
    selectionScore = bestMatch.score;
    factors.push(...bestMatch.factors);

  } catch (err) {
    console.error('Error finding assignee:', err.message);
    // Fallback: pick first employee
    const fallback = await User.findOne({ role: 'employee' });
    if (fallback) {
      selectedAssignee = fallback;
      factors.push('Fallback assignment - error occurred');
    }
  }

  const reasoning = factors.join('; ');
  
  return {
    success: true,
    assignee: selectedAssignee,
    score: selectionScore,
    reasoning,
    factors
  };
}

/**
 * Decide whether to escalate a task
 */
async function shouldEscalate(task, workflowId) {
  const conditions = [];
  let escalationLevel = 'NONE'; // NONE, MANAGER, DIRECTOR, CEO

  // Condition 1: Task overdue
  if (task.deadline && new Date(task.deadline) < new Date()) {
    const daysOverdue = Math.ceil((new Date() - new Date(task.deadline)) / (1000 * 60 * 60 * 24));
    if (daysOverdue > 7) {
      escalationLevel = 'DIRECTOR';
      conditions.push(`Severely overdue: ${daysOverdue} days`);
    } else if (daysOverdue > 3) {
      escalationLevel = 'MANAGER';
      conditions.push(`Overdue: ${daysOverdue} days`);
    }
  }

  // Condition 2: Critical priority
  if (task.priority === 'CRITICAL') {
    escalationLevel = 'MANAGER';
    conditions.push('Task marked as CRITICAL');
  }

  // Condition 3: Unassigned
  if (!task.owner || task.owner === 'UNASSIGNED') {
    escalationLevel = escalationLevel === 'NONE' ? 'MANAGER' : escalationLevel;
    conditions.push('Task is unassigned');
  }

  // Condition 4: Multiple reassignments
  const previousReassignments = await Task.countDocuments({
    title: task.title,
    status: 'REASSIGNED'
  });

  if (previousReassignments > 2) {
    escalationLevel = escalationLevel === 'NONE' ? 'DIRECTOR' : 'DIRECTOR'; // Force to highest
    conditions.push(`Multiple reassignments detected (${previousReassignments + 1} total)`);
  }

  return {
    shouldEscalate: escalationLevel !== 'NONE',
    escalationLevel,
    conditions,
    reasoning: conditions.join('; ')
  };
}

/**
 * Decide whether to retry a failed task
 */
function shouldRetry(failureContext = {}) {
  const { error, retryCount = 0, maxRetries = 3, taskType = 'general' } = failureContext;
  let shouldRetry = false;
  let reason = '';

  // Retry logic based on error type
  const retryableErrors = [
    'NETWORK_ERROR',
    'TIMEOUT',
    'TEMPORARY_FAILURE',
    'EMAIL_SERVICE_UNAVAILABLE'
  ];

  const isRetryable = retryableErrors.some(errType => 
    error && error.toString().includes(errType)
  );

  if (isRetryable && retryCount < maxRetries) {
    shouldRetry = true;
    reason = `Retryable error (attempt ${retryCount + 1}/${maxRetries})`;
  } else if (retryCount >= maxRetries) {
    shouldRetry = false;
    reason = `Max retries exceeded (${maxRetries})`;
  } else {
    shouldRetry = false;
    reason = 'Non-retryable error type';
  }

  return { shouldRetry, reason, nextRetryDelay: Math.pow(2, retryCount) * 1000 }; // Exponential backoff
}

/**
 * Make a complex assignment decision
 */
async function makeAssignmentDecision(task, workflowId) {
  // Step 1: Detect priority
  const priorityAnalysis = detectTaskPriority(task);

  // Step 2: Check if escalation needed
  const escalationAnalysis = await shouldEscalate(task, workflowId);

  // Step 3: Find best assignee
  let assigneeAnalysis;
  if (escalationAnalysis.shouldEscalate) {
    // Don't assign - escalate instead
    assigneeAnalysis = {
      success: false,
      error: 'Task requires escalation',
      reasoning: `Escalation level: ${escalationAnalysis.escalationLevel}`
    };
  } else {
    assigneeAnalysis = await findBestAssignee(task, workflowId);
  }

  // Step 4: Log the decision
  const decision = assigneeAnalysis.success 
    ? `Assign to ${assigneeAnalysis.assignee.name}` 
    : `Escalate (${escalationAnalysis.escalationLevel})`;

  const reasoning = [
    `Priority: ${priorityAnalysis.priority} - ${priorityAnalysis.reasoning}`,
    escalationAnalysis.shouldEscalate
      ? `Escalation: ${escalationAnalysis.reasoning}`
      : assigneeAnalysis.reasoning || ''
  ].join(' | ');

  await logDecision({
    agentName: 'OrchestratorAgent',
    decision,
    reasoning,
    outcome: 'SUCCESS',
    taskIds: [task._id.toString()],
    workflowId
  });

  return {
    success: assigneeAnalysis.success,
    decision,
    assignment: assigneeAnalysis.assignee,
    priority: priorityAnalysis.priority,
    escalation: escalationAnalysis,
    reasoning
  };
}

module.exports = {
  detectTaskPriority,
  findBestAssignee,
  shouldEscalate,
  shouldRetry,
  makeAssignmentDecision
};
