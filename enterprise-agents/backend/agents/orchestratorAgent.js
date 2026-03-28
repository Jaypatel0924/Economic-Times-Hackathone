// ============================================
// agents/orchestratorAgent.js
// Master coordinator — runs 5+ steps sequentially
// ============================================
const { v4: uuidv4 } = require('uuid');
const { logAction } = require('../services/loggerService');
const { processMeetingTranscript } = require('./meetingAgent');
const { runOnboarding } = require('./onboardingAgent');
const { checkSLA } = require('./slaAgent');
const { createTasks, validateTaskOwners } = require('../services/taskService');
const { createMeeting, addTaskToMeeting } = require('../services/meetingService');

/**
 * Full autonomous enterprise workflow:
 * Step 1 → Validate inputs
 * Step 2 → Meeting analysis (extract tasks)
 * Step 3 → Save tasks to DB
 * Step 4 → Onboarding (if employee provided)
 * Step 5 → SLA check & breach resolution
 * Step 6 → Generate final workflow report
 *
 * @param {object} params
 * @param {string} params.transcript    - Meeting transcript text
 * @param {object} params.employeeData  - New employee info (optional)
 */
async function runWorkflow({ transcript, employeeData }) {
  // Generate a unique ID for this entire workflow run
  const workflowId = `wf_${uuidv4().slice(0, 8)}_${Date.now()}`;
  const startTime = Date.now();
  const stepResults = [];

  await logAction({
    agentName: 'OrchestratorAgent',
    action: `🚀 Workflow started — ID: ${workflowId}`,
    status: 'INFO',
    details: { hasTranscript: !!transcript, hasEmployee: !!employeeData },
    workflowId,
    step: 0
  });

  // ══════════════════════════════════════════
  // STEP 1: Input Validation
  // ══════════════════════════════════════════
  await logAction({
    agentName: 'OrchestratorAgent',
    action: '🔎 Step 1/6 — Validating inputs and preparing workflow context',
    status: 'INFO',
    workflowId,
    step: 1
  });

  if (!transcript || transcript.trim().length < 20) {
    await logAction({
      agentName: 'OrchestratorAgent',
      action: '❌ Validation failed — transcript is too short or missing',
      status: 'FAILURE',
      workflowId,
      step: 1
    });
    throw new Error('Transcript must be at least 20 characters');
  }

  stepResults.push({ step: 1, name: 'Input Validation', status: 'SUCCESS' });

  // ══════════════════════════════════════════
  // STEP 2: Meeting Agent — Parse Transcript
  // ══════════════════════════════════════════
  await logAction({
    agentName: 'OrchestratorAgent',
    action: '🤖 Step 2/6 — Handing off to MeetingAgent for transcript analysis',
    status: 'INFO',
    workflowId,
    step: 2
  });

  const meetingResult = await processMeetingTranscript(transcript, workflowId, 2);

  stepResults.push({
    step: 2,
    name: 'Meeting Analysis',
    status: meetingResult.escalated ? 'ESCALATED' : 'SUCCESS',
    data: {
      tasksExtracted: meetingResult.totalTasks,
      unassigned: meetingResult.unassignedCount,
      summary: meetingResult.summary
    }
  });

  // ══════════════════════════════════════════
  // STEP 2B: Create Meeting Folder
  // ══════════════════════════════════════════
  const meetingDateTime = new Date();
  const meetingId = `mtg_${uuidv4().slice(0, 8)}`;
  const meetingTitle = meetingResult.summary ? meetingResult.summary.split('\n')[0].slice(0, 50) : 'Meeting';
  
  await createMeeting({
    meetingId,
    title: meetingTitle,
    datetime: meetingDateTime,
    transcript: transcript
  });

  await logAction({
    agentName: 'OrchestratorAgent',
    action: `📁 Created meeting folder: "${meetingTitle}" — ID: ${meetingId}`,
    status: 'SUCCESS',
    workflowId,
    step: '2B'
  });

  // ══════════════════════════════════════════
  // STEP 3: Save Tasks to Database
  // ══════════════════════════════════════════
  await logAction({
    agentName: 'OrchestratorAgent',
    action: `💾 Step 3/6 — Validating & persisting ${meetingResult.tasks.length} extracted tasks to database`,
    status: 'INFO',
    workflowId,
    step: 3
  });

  let savedTasks = [];
  if (meetingResult.tasks.length > 0) {
    // ── Validate that all task owners exist in database ──
    const { validatedTasks, validationLog } = await validateTaskOwners(meetingResult.tasks);
    
    if (validationLog.invalid > 0) {
      await logAction({
        agentName: 'OrchestratorAgent',
        action: `⚠️ Owner validation: ${validationLog.invalid}/${validationLog.checked} tasks had owners not found in database — reassigned to UNASSIGNED`,
        status: 'ESCALATED',
        details: { validationLog },
        workflowId,
        step: 3
      });
    }

    // Save validated tasks
    savedTasks = await createTasks(validatedTasks);
    
    // ── Link each task to the meeting folder ──
    for (const task of savedTasks) {
      await addTaskToMeeting(task._id, meetingId, meetingTitle, meetingDateTime);
    }
    
    await logAction({
      agentName: 'OrchestratorAgent',
      action: `✅ Saved ${savedTasks.length} tasks and linked to meeting folder. ${meetingResult.unassignedCount + validationLog.invalid} need owner clarification.`,
      status: 'SUCCESS',
      details: { taskIds: savedTasks.map(t => t._id), validationSummary: validationLog, meetingId },
      workflowId,
      step: 3
    });
  }

  stepResults.push({
    step: 3,
    name: 'Task Persistence',
    status: 'SUCCESS',
    data: { saved: savedTasks.length }
  });

  // ══════════════════════════════════════════
  // STEP 4: Onboarding Agent (conditional)
  // ══════════════════════════════════════════
  await logAction({
    agentName: 'OrchestratorAgent',
    action: `👥 Step 4/6 — ${employeeData ? `Onboarding new employee: ${employeeData.name}` : 'No employee to onboard — skipping'}`,
    status: 'INFO',
    workflowId,
    step: 4
  });

  let onboardingResult = null;
  if (employeeData && employeeData.name && employeeData.email) {
    onboardingResult = await runOnboarding(employeeData, workflowId, 4);
    stepResults.push({
      step: 4,
      name: 'Employee Onboarding',
      status: 'SUCCESS',
      data: onboardingResult
    });
  } else {
    stepResults.push({ step: 4, name: 'Employee Onboarding', status: 'SKIPPED' });
  }

  // ══════════════════════════════════════════
  // STEP 5: SLA Agent — Check for Breaches
  // ══════════════════════════════════════════
  await logAction({
    agentName: 'OrchestratorAgent',
    action: '⏰ Step 5/6 — Running SLA breach detection and auto-remediation',
    status: 'INFO',
    workflowId,
    step: 5
  });

  const slaResult = await checkSLA(workflowId, 5);

  stepResults.push({
    step: 5,
    name: 'SLA Monitoring',
    status: 'SUCCESS',
    data: slaResult
  });

  // ══════════════════════════════════════════
  // STEP 6: Final Report
  // ══════════════════════════════════════════
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  const metrics = {
    workflowId,
    duration: `${elapsed}s`,
    tasksAutomated: savedTasks.length,
    slaBreaches: slaResult.breaches,
    reassignments: slaResult.reassignments?.length || 0,
    onboardingCompleted: !!onboardingResult,
    timeSaved: `${Math.round(savedTasks.length * 15 + (onboardingResult ? 120 : 0))} minutes`
  };

  await logAction({
    agentName: 'OrchestratorAgent',
    action: `🏁 Step 6/6 — Workflow complete in ${elapsed}s | ${savedTasks.length} tasks automated | ${slaResult.reassignments?.length || 0} SLA reassignments`,
    status: 'SUCCESS',
    details: metrics,
    workflowId,
    step: 6
  });

  return {
    workflowId,
    stepResults,
    metrics,
    meeting: meetingResult,
    tasks: savedTasks,
    onboarding: onboardingResult,
    sla: slaResult
  };
}

module.exports = { runWorkflow };
