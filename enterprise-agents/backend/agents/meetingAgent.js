// ============================================
// agents/meetingAgent.js
// Parses meeting transcripts → structured tasks
// ============================================
const { callLLM, parseLLMJson } = require('../services/llmService');
const { sendMeetingSummaryEmail, sendClarificationEmail } = require('../services/communicationService');
const { logAction } = require('../services/loggerService');
const { withRetry } = require('./errorHandlingAgent');

// System prompt tells the LLM to act as a meeting analyst
const SYSTEM_PROMPT = `You are an enterprise meeting analyst AI.
Your job is to read meeting transcripts and extract actionable tasks.

Return ONLY a valid JSON object with this exact structure:
{
  "tasks": [
    {
      "title": "short task title",
      "description": "what needs to be done",
      "owner": "person's name or null if not mentioned",
      "priority": "LOW | MEDIUM | HIGH | CRITICAL",
      "deadline": "ISO date string or null",
      "clarificationNeeded": true/false,
      "clarificationQuestion": "question to ask if owner is missing, else null"
    }
  ],
  "summary": "1-2 sentence meeting summary",
  "totalTasks": number,
  "unassignedCount": number,
  "participants": ["list of participant names from transcript"]
}

Rules:
- If no owner is mentioned for a task, set owner to null and clarificationNeeded to true
- Generate a clarificationQuestion asking who should own the task
- Infer deadlines from context (e.g. "by end of week" = next Friday)
- Use today's date as reference: ${new Date().toISOString().split('T')[0]}
- Priority: CRITICAL for urgent/blocker, HIGH for important, MEDIUM for normal, LOW for nice-to-have
- Include all meeting participants in the "participants" array`;

/**
 * Main Meeting Agent function.
 * @param {string} transcript - Raw meeting transcript text
 * @param {string} meetingTitle - Title of the meeting
 * @param {string} workflowId - Current workflow run ID
 * @param {number} step       - Orchestrator step number
 * @param {boolean} sendEmails - Whether to send summary/clarification emails
 * @param {array} participantEmails - Email addresses to send notifications to
 */
async function processMeetingTranscript(transcript, meetingTitle = 'Team Meeting', workflowId, step, sendEmails = true, participantEmails = []) {
  await logAction({
    agentName: 'MeetingAgent',
    action: '📋 Starting transcript analysis...',
    status: 'INFO',
    details: { transcriptLength: transcript.length, meetingTitle },
    workflowId,
    step
  });

  // Use ErrorHandlingAgent wrapper for resilient LLM calls
  const { result, retries, escalated, error } = await withRetry(
    () => callLLM(SYSTEM_PROMPT, `Analyze this meeting transcript:\n\n${transcript}`),
    {
      agentName: 'MeetingAgent',
      action: 'LLM transcript analysis',
      workflowId,
      step,
      simulate: true // inject random failures for demo
    }
  );

  // If all retries failed, return a safe fallback
  if (escalated) {
    await logAction({
      agentName: 'MeetingAgent',
      action: '🚨 Could not process transcript after retries — returning empty task list',
      status: 'ESCALATED',
      workflowId,
      step
    });
    return { tasks: [], summary: 'Processing failed — escalated to supervisor', totalTasks: 0, unassignedCount: 0, escalated: true, retries };
  }

  // Parse the LLM's JSON response
  let parsed;
  try {
    parsed = parseLLMJson(result);
  } catch (parseErr) {
    await logAction({
      agentName: 'MeetingAgent',
      action: `⚠️ JSON parse failed: ${parseErr.message} — returning fallback`,
      status: 'FAILURE',
      workflowId,
      step
    });
    // Return a safe fallback instead of crashing
    return { tasks: [], summary: 'Unable to parse meeting analysis — please try again', totalTasks: 0, unassignedCount: 0, escalated: false, retries };
  }

  // Normalize tasks — ensure owner is "UNASSIGNED" not null
  const tasks = (parsed.tasks || []).map(t => {
    let deadline = null;
    if (t.deadline) {
      const dateObj = new Date(t.deadline);
      // Only use the date if it's a valid date
      if (!isNaN(dateObj.getTime())) {
        deadline = dateObj;
      }
    }
    return {
      ...t,
      owner: t.owner || 'UNASSIGNED',
      source: 'meeting',
      meetingId: workflowId,
      deadline
    };
  });

  const unassigned = tasks.filter(t => t.owner === 'UNASSIGNED' && t.clarificationNeeded).length;

  await logAction({
    agentName: 'MeetingAgent',
    action: `✅ Extracted ${tasks.length} tasks (${unassigned} need clarification, ${retries} retries)`,
    status: 'SUCCESS',
    details: { tasks, summary: parsed.summary, participantCount: (parsed.participants || []).length },
    workflowId,
    step
  });

  // ── SEND MEETING SUMMARY EMAIL ──
  if (sendEmails && participantEmails && participantEmails.length > 0) {
    const summaryEmailResult = await sendMeetingSummaryEmail({
      participants: participantEmails,
      meetingTitle: meetingTitle || 'Team Meeting',
      summary: parsed.summary || 'No summary provided',
      tasks
    });

    await logAction({
      agentName: 'MeetingAgent',
      action: `📧 Meeting summary email ${summaryEmailResult.success ? 'sent' : 'failed'}`,
      status: summaryEmailResult.success ? 'SUCCESS' : 'FAILURE',
      details: summaryEmailResult,
      workflowId,
      step
    });

    // ── SEND CLARIFICATION EMAIL FOR AMBIGUOUS ITEMS ──
    const ambiguousItems = tasks.filter(t => t.clarificationNeeded && t.clarificationQuestion);
    if (ambiguousItems.length > 0) {
      const clarificationEmailResult = await sendClarificationEmail({
        participants: participantEmails,
        meetingTitle: meetingTitle || 'Team Meeting',
        ambiguousItems
      });

      await logAction({
        agentName: 'MeetingAgent',
        action: `❓ Clarification email ${clarificationEmailResult.success ? 'sent' : 'failed'} for ${ambiguousItems.length} items`,
        status: clarificationEmailResult.success ? 'SUCCESS' : 'FAILURE',
        details: clarificationEmailResult,
        workflowId,
        step
      });
    }
  }

  return {
    tasks,
    summary: parsed.summary || '',
    totalTasks: tasks.length,
    unassignedCount: unassigned,
    participants: parsed.participants || [],
    escalated: false,
    retries
  };
}

module.exports = { processMeetingTranscript };
