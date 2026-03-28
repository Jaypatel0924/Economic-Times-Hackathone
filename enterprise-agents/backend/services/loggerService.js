// ============================================
// services/loggerService.js
// Persists agent actions with reasoning & decision tracking
// ============================================
const { Log, AgentDecision } = require('../models');

/**
 * Record an agent action with optional reasoning
 * @param {object} params
 * @param {string} params.agentName   - Which agent is logging
 * @param {string} params.action      - Human-readable action description
 * @param {string} params.status      - SUCCESS | FAILURE | RETRY | ESCALATED | INFO
 * @param {string} params.reasoning   - WHY was this action taken (new field)
 * @param {object} params.details     - Any extra data (JSON-serializable)
 * @param {string} params.workflowId  - Groups logs by workflow run
 * @param {number} params.step        - Orchestrator step number
 */
async function logAction({ agentName, action, status = 'INFO', reasoning = null, details = {}, workflowId, step = 0 }) {
  try {
    const entry = await Log.create({ agentName, action, status, details, workflowId, step });
    
    // Log with reasoning if provided
    if (reasoning) {
      console.log(`[${agentName}] [${status}] Step ${step}: ${action}`);
      console.log(`   📌 Reason: ${reasoning}`);
    } else {
      console.log(`[${agentName}] [${status}] Step ${step}: ${action}`);
    }
    
    // Also save to AgentDecision if it's a decision
    if (status === 'SUCCESS' && reasoning) {
      try {
        await AgentDecision.create({
          agentName,
          decision: action,
          reasoning,
          outcome: 'SUCCESS',
          taskIds: details.taskIds || [],
          workflowId,
          timestamp: new Date()
        });
      } catch (err) {
        // Non-critical - don't fail if decision log fails
        console.warn(`⚠️ Could not save decision log: ${err.message}`);
      }
    }
    
    return entry;
  } catch (err) {
    console.error('Logger error:', err.message);
  }
}

/**
 * Log a decision with full reasoning context
 */
async function logDecision({ agentName, decision, reasoning, conditions, outcome = 'PENDING', taskIds = [], workflowId }) {
  try {
    const decisionEntry = await AgentDecision.create({
      agentName,
      decision,
      reasoning,
      outcome,
      taskIds,
      workflowId,
      timestamp: new Date()
    });

    console.log(`✅ [${agentName}] Decision logged: ${decision}`);
    console.log(`   📝 Reasoning: ${reasoning}`);
    console.log(`   🎯 Outcome: ${outcome}`);

    return decisionEntry;
  } catch (err) {
    console.error(`❌ Failed to log decision:`, err.message);
  }
}

/**
 * Log an error with context for recovery
 */
async function logError({ agentName, error, context = {}, workflowId, step = 0 }) {
  try {
    await Log.create({
      agentName,
      action: `Error: ${error.message || error}`,
      status: 'FAILURE',
      details: {
        ...context,
        errorStack: error.stack,
        timestamp: new Date().toISOString()
      },
      workflowId,
      step
    });

    console.error(`❌ [${agentName}] Error at step ${step}:`, error.message);
  } catch (err) {
    console.error('Logger error:', err.message);
  }
}

/** Fetch all logs for a specific workflow run */
async function getWorkflowLogs(workflowId) {
  return Log.find({ workflowId }).sort({ step: 1, timestamp: 1 });
}

/** Fetch the latest N logs across all workflows */
async function getRecentLogs(limit = 50) {
  return Log.find().sort({ timestamp: -1 }).limit(limit);
}

/** Get decisions made by a specific agent */
async function getAgentDecisions(agentName, limit = 20) {
  return AgentDecision.find({ agentName }).sort({ timestamp: -1 }).limit(limit);
}

/** Get all decisions for a workflow */
async function getWorkflowDecisions(workflowId) {
  return AgentDecision.find({ workflowId }).sort({ timestamp: 1 });
}

module.exports = { 
  logAction,
  logDecision,
  logError,
  getWorkflowLogs,
  getRecentLogs,
  getAgentDecisions,
  getWorkflowDecisions
};
