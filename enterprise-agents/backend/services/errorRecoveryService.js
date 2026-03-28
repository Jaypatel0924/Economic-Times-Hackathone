// ============================================
// services/errorRecoveryService.js
// Multi-level error recovery with fallback mechanisms
// ============================================
const { logError } = require('./loggerService');
const { sendMessage, requestAgentHelp } = require('./agentCommunicationService');

/**
 * Recovery Strategy: LEVEL 1 - RETRY
 * Automatically retry the failed operation (with exponential backoff)
 */
async function level1Retry(failedOperation, context = {}) {
  const { error, retryCount = 0, maxRetries = 3, delay = 1000 } = context;

  if (retryCount >= maxRetries) {
    return { recovered: false, reason: `Max retries (${maxRetries}) exceeded` };
  }

  // Exponential backoff: 1s, 2s, 4s, 8s...
  const waitTime = Math.min(delay * Math.pow(2, retryCount), 30000); // Max 30s

  console.log(`⏱️  Level 1 Retry: Waiting ${waitTime}ms before retry ${retryCount + 1}/${maxRetries}`);

  await new Promise(resolve => setTimeout(resolve, waitTime));

  try {
    const result = await failedOperation();
    console.log(`✅ Level 1: Retry succeeded on attempt ${retryCount + 1}`);
    return { recovered: true, strategy: 'L1_RETRY', attempt: retryCount + 1 };
  } catch (retryError) {
    console.error(`❌ Level 1: Retry failed on attempt ${retryCount + 1}`);
    return {
      recovered: false,
      reason: `Retry failed: ${retryError.message}`,
      nextLevel: 'L2_FALLBACK'
    };
  }
}

/**
 * Recovery Strategy: LEVEL 2 - FALLBACK METHOD
 * Try an alternative approach or service
 */
async function level2Fallback(failedOperation, fallbackOperation, context = {}) {
  console.log(`🔄 Level 2: Attempting fallback method...`);

  try {
    // Example: If email fails, try SMS; if primary service fails, use secondary
    const result = await fallbackOperation();
    console.log(`✅ Level 2: Fallback succeeded`);
    return { recovered: true, strategy: 'L2_FALLBACK', method: context.fallbackName || 'alternative' };
  } catch (fallbackError) {
    console.error(`❌ Level 2: Fallback failed - ${fallbackError.message}`);
    return {
      recovered: false,
      reason: `Fallback failed: ${fallbackError.message}`,
      nextLevel: 'L3_ASK_AGENT'
    };
  }
}

/**
 * Recovery Strategy: LEVEL 3 - ASK ANOTHER AGENT FOR HELP
 * Route the problem to a specialized agent
 */
async function level3AskAgent(failedOperation, context = {}) {
  const { agentName, error, taskId, workflowId } = context;

  console.log(`🤝 Level 3: Requesting help from another agent...`);

  // Determine which agent to ask based on the failure
  let targetAgent = 'OrchestratorAgent'; // default
  let helpRequest = 'GENERAL_HELP';

  if (error && error.includes('ASSIGNMENT')) {
    targetAgent = 'OrchestratorAgent';
    helpRequest = 'REASSIGNMENT_HELP';
  } else if (error && error.includes('EMAIL')) {
    targetAgent = 'OnboardingAgent'; // has email templates
    helpRequest = 'EMAIL_HELP';
  } else if (error && error.includes('EXTRACTION')) {
    targetAgent = 'MeetingAgent';
    helpRequest = 'DATA_EXTRACTION_HELP';
  }

  try {
    const result = await requestAgentHelp(
      {
        failedAgent: agentName,
        error: error,
        context,
        taskId,
        request: helpRequest
      },
      workflowId
    );

    if (result.success) {
      console.log(`✅ Level 3: Help message sent to ${targetAgent}`);
      return { recovered: true, strategy: 'L3_ASK_AGENT', helpSentTo: targetAgent };
    } else {
      return {
        recovered: false,
        reason: `Could not contact ${targetAgent}`,
        nextLevel: 'L4_ESCALATE'
      };
    }
  } catch (err) {
    console.error(`❌ Level 3: Failed to contact agent - ${err.message}`);
    return {
      recovered: false,
      reason: err.message,
      nextLevel: 'L4_ESCALATE'
    };
  }
}

/**
 * Recovery Strategy: LEVEL 4 - ESCALATE
 * Send to human for manual intervention (highest level)
 */
async function level4Escalate(context = {}) {
  const { agentName, error, taskId, severity = 'HIGH', workflowId } = context;

  console.log(`🚨 Level 4: ESCALATING to human team`);

  const escalationPayload = {
    timestamp: new Date().toISOString(),
    failedAgent: agentName,
    error: error,
    taskId,
    severity,
    message: `Workflow failed and all automated recovery attempts exhausted. Manual review required.`
  };

  try {
    // Log escalation
    await logError({
      agentName: 'ErrorRecoveryService',
      error: `Critical: ${error}`,
      context: escalationPayload,
      workflowId
    });

    console.log(`✅ Level 4: Escalation logged - human team notified`);
    return {
      recovered: false,
      escalated: true,
      strategy: 'L4_ESCALATE',
      escalationId: `esc_${Date.now()}`,
      message: 'Task escalated to human team'
    };
  } catch (err) {
    console.error(`❌ Level 4: Escalation failed - ${err.message}`);
    return { recovered: false, critical: true, error: err.message };
  }
}

/**
 * MAIN: Full error recovery pipeline
 * Automatically progresses through recovery levels
 */
async function executeErrorRecoveryPipeline(error, context = {}) {
  const {
    agentName,
    failedOperation,
    fallbackOperation,
    taskId,
    workflowId,
    taskTitle = 'Unknown',
    maxRetries = 3
  } = context;

  console.log(`\\n${'='.repeat(50)}`);
  console.log(`🔴 ERROR RECOVERY INITIATED`);
  console.log(`   Agent: ${agentName}`);
  console.log(`   Task: ${taskTitle}`);
  console.log(`   Error: ${error.message || error}`);
  console.log(`${'='.repeat(50)}\\n`);

  const recoveryLog = [];

  // LEVEL 1: RETRY
  if (failedOperation) {
    console.log(`\\n>>> Entering Level 1: RETRY <<<`);
    const level1Result = await level1Retry(failedOperation, {
      error: error.message || error,
      retryCount: 0,
      maxRetries
    });
    recoveryLog.push(level1Result);

    if (level1Result.recovered) {
      return { success: true, recoveryPath: recoveryLog };
    }
  }

  // LEVEL 2: FALLBACK
  if (fallbackOperation) {
    console.log(`\\n>>> Entering Level 2: FALLBACK METHOD <<<`);
    const level2Result = await level2Fallback(failedOperation, fallbackOperation, context);
    recoveryLog.push(level2Result);

    if (level2Result.recovered) {
      return { success: true, recoveryPath: recoveryLog };
    }
  }

  // LEVEL 3: ASK ANOTHER AGENT
  console.log(`\\n>>> Entering Level 3: ASK ANOTHER AGENT <<<`);
  const level3Result = await level3AskAgent(failedOperation, {
    agentName,
    error: error.message || error,
    taskId,
    workflowId
  });
  recoveryLog.push(level3Result);

  if (level3Result.recovered) {
    return { success: true, recoveryPath: recoveryLog };
  }

  // LEVEL 4: ESCALATE (LAST RESORT)
  console.log(`\\n>>> Entering Level 4: ESCALATE TO HUMAN <<<`);
  const level4Result = await level4Escalate({
    agentName,
    error: error.message || error,
    taskId,
    severity: 'CRITICAL',
    workflowId
  });
   recoveryLog.push(level4Result);

  return {
    success: level4Result.escalated,
    recoveryPath: recoveryLog,
    finalStatus: level4Result.escalated ? 'ESCALATED_TO_HUMAN' : 'UNRECOVERABLE'
  };
}

/**
 * Determine if an error is retryable
 */
function isRetryableError(error) {
  const message = (error.message || error.toString()).toUpperCase();
  const retryablePatterns = [
    'ECONNREFUSED',
    'ETIMEDOUT',
    'TEMPORARY',
    'TIMEOUT',
    'NETWORK',
    'SERVICE_UNAVAILABLE',
    'TEMPORARILY'
  ];

  return retryablePatterns.some(pattern => message.includes(pattern));
}

/**
 * Get recovery strategy recommendation
 */
function recommendRecoveryStrategy(error) {
  const message = (error.message || error.toString()).toUpperCase();

  if (message.includes('TIMEOUT') || message.includes('NETWORK')) {
    return 'RETRY';
  } else if (message.includes('EMAIL')) {
    return 'FALLBACK'; // Try alternative delivery method
  } else if (message.includes('ASSIGNMENT')) {
    return 'ASK_AGENT'; // Let orchestrator decide
  } else if (message.includes('PERMISSION') || message.includes('VALIDATION')) {
    return 'ESCALATE'; // Not recoverable
  }

  return 'RETRY'; // Default: try again
}

module.exports = {
  level1Retry,
  level2Fallback,
  level3AskAgent,
  level4Escalate,
  executeErrorRecoveryPipeline,
  isRetryableError,
  recommendRecoveryStrategy
};
