// ============================================
// services/agentCommunicationService.js
// Agent-to-Agent Communication Hub
// ============================================
const { AgentMessage } = require('../models');
const { v4: uuidv4 } = require('uuid');

/**
 * Send a message from one agent to another
 */
async function sendMessage({
  fromAgent,
  toAgent,
  messageType = 'REQUEST', // REQUEST, RESPONSE, ALERT, QUERY
  payload,
  workflowId
}) {
  try {
    const messageId = `msg_${uuidv4().slice(0, 8)}`;
    
    const message = await AgentMessage.create({
      messageId,
      fromAgent,
      toAgent,
      messageType,
      payload,
      workflowId,
      status: 'SENT'
    });

    console.log(`📨 [${fromAgent}] → [${toAgent}] Message sent: ${messageId}`);
    return { success: true, messageId, message };
  } catch (err) {
    console.error(`❌ Failed to send message from ${fromAgent} to ${toAgent}:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Receive messages for a specific agent
 */
async function getMessages(agentName, status = 'SENT') {
  try {
    const messages = await AgentMessage.find({
      toAgent: agentName,
      status
    }).sort({ createdAt: -1 });

    return { success: true, messages, count: messages.length };
  } catch (err) {
    console.error(`❌ Failed to retrieve messages for ${agentName}:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Mark a message as processed
 */
async function processMessage(messageId, agentName) {
  try {
    const message = await AgentMessage.findOneAndUpdate(
      { messageId, toAgent: agentName },
      { status: 'PROCESSED', processedAt: new Date() },
      { new: true }
    );

    if (!message) {
      return { success: false, error: 'Message not found' };
    }

    console.log(`✅ [${agentName}] Processed message: ${messageId}`);
    return { success: true, message };
  } catch (err) {
    console.error(`❌ Failed to process message:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * SLA Agent queries Orchestrator about task risk
 * Example: "Should I escalate this task?"
 */
async function queryOrchestratorForDecision(task, workflowId) {
  const payload = {
    query: 'DECISION_REQUEST',
    taskId: task._id.toString(),
    taskTitle: task.title,
    owner: task.owner,
    priority: task.priority,
    deadline: task.deadline,
    daysOverdue: Math.ceil((new Date() - new Date(task.deadline)) / (1000 * 60 * 60 * 24))
  };

  return await sendMessage({
    fromAgent: 'SLAAgent',
    toAgent: 'OrchestratorAgent',
    messageType: 'QUERY',
    payload,
    workflowId
  });
}

/**
 * Meeting Agent sends extracted tasks to Orchestrator
 */
async function sendTasksToOrchestrator(tasks, workflowId) {
  const payload = {
    query: 'TASK_EXTRACTION',
    taskCount: tasks.length,
    tasks: tasks.map(t => ({
      title: t.title,
      description: t.description,
      priority: t.priority,
      owner: t.owner
    }))
  };

  return await sendMessage({
    fromAgent: 'MeetingAgent',
    toAgent: 'OrchestratorAgent',
    messageType: 'REQUEST',
    payload,
    workflowId
  });
}

/**
 * Orchestrator sends task assignment decisions
 */
async function sendAssignmentDecision(taskId, assignment, reasoning, workflowId) {
  const payload = {
    taskId,
    decision: 'TASK_ASSIGNMENT',
    assignedTo: assignment.owner,
    priority: assignment.priority,
    deadline: assignment.deadline,
    reasoning
  };

  return await sendMessage({
    fromAgent: 'OrchestratorAgent',
    toAgent: 'TaskManagementAgent',
    messageType: 'RESPONSE',
    payload,
    workflowId
  });
}

/**
 * Error Handler requests help from another agent
 */
async function requestAgentHelp(helpRequest, workflowId) {
  const payload = {
    query: 'HELP_REQUEST',
    failedAgent: helpRequest.failedAgent,
    error: helpRequest.error,
    context: helpRequest.context,
    taskId: helpRequest.taskId
  };

  return await sendMessage({
    fromAgent: 'ErrorHandlingAgent',
    toAgent: helpRequest.targetAgent, // e.g., 'OrchestratorAgent'
    messageType: 'REQUEST',
    payload,
    workflowId
  });
}

/**
 * Broadcast alert to all agents
 */
async function broadcastAlert(alertMessage, workflowId) {
  const agents = ['OrchestratorAgent', 'MeetingAgent', 'SLAAgent', 'OnboardingAgent'];
  const results = [];

  for (const agent of agents) {
    const result = await sendMessage({
      fromAgent: 'SystemAlert',
      toAgent: agent,
      messageType: 'ALERT',
      payload: alertMessage,
      workflowId
    });
    results.push(result);
  }

  return { success: true, broadcastTo: agents.length, results };
}

/**
 * Get unread messages for an agent grouped by type
 */
async function getAgentInbox(agentName) {
  try {
    const messages = await AgentMessage.find({
      toAgent: agentName,
      status: { $ne: 'PROCESSED' }
    }).sort({ createdAt: -1 });

    const groupedByType = messages.reduce((acc, msg) => {
      if (!acc[msg.messageType]) acc[msg.messageType] = [];
      acc[msg.messageType].push(msg);
      return acc;
    }, {});

    return {
      success: true,
      agentName,
      totalUnread: messages.length,
      grouped: groupedByType
    };
  } catch (err) {
    console.error(`❌ Failed to get inbox for ${agentName}:`, err.message);
    return { success: false, error: err.message };
  }
}

module.exports = {
  sendMessage,
  getMessages,
  processMessage,
  queryOrchestratorForDecision,
  sendTasksToOrchestrator,
  sendAssignmentDecision,
  requestAgentHelp,
  broadcastAlert,
  getAgentInbox
};
