// ============================================
// agents/onboardingAgent.js
// Automates new employee onboarding steps
// ============================================
const { callLLM, parseLLMJson } = require('../services/llmService');
const { sendWelcomeEmail, sendEmail, sendITEscalationEmail, createCalendarEvent } = require('../services/communicationService');
const { logAction } = require('../services/loggerService');
const { withRetry } = require('./errorHandlingAgent');
const { User } = require('../models');

const SYSTEM_PROMPT = `You are an enterprise HR onboarding AI assistant.
Generate a personalized onboarding plan for a new employee.

Return ONLY valid JSON with this exact structure:
{
  "welcomeMessage": "personalized welcome email body",
  "accountsToCreate": ["list of systems/accounts to provision"],
  "buddySuggestion": "suggested buddy role or department",
  "firstWeekMeetings": [
    { "title": "meeting title", "day": "Day 1/2/3/4/5", "duration": 30 }
  ],
  "tasks": [
    { "title": "task for new employee", "deadline": "Day N", "priority": "HIGH|MEDIUM|LOW" }
  ]
}`;

/**
 * Simulate creating accounts in external systems
 * In production, these would call actual APIs to create accounts
 */
async function createSystemAccounts({ email, name, role, department, systems = ['Email', 'Slack', 'GitHub', 'JIRA'] }) {
  const results = { created: [], failed: [] };

  for (const system of systems) {
    try {
      await new Promise(r => setTimeout(r, 300)); // Simulate API call delay

      if (system === 'JIRA') {
        // In production: await jiraAPI.createUser({ email, name, role })
        console.log(`✅ [${system}] Account created: ${email}`);
        results.created.push({
          system: 'JIRA',
          status: 'created',
          username: email.split('@')[0],
          email,
          link: `https://jira.enterprise.com/secure/admin/user/browse/${email.split('@')[0]}`
        });
      } else if (system === 'Slack') {
        // In production: await slackAPI.inviteUser({ email, name })
        console.log(`✅ [${system}] Invitation sent: ${email}`);
        results.created.push({
          system: 'Slack',
          status: 'invitation_sent',
          email,
          link: 'https://slack.com'
        });
      } else if (system === 'GitHub') {
        // In production: await githubAPI.addTeamMember({ email, name, role })
        console.log(`✅ [${system}] Account created: ${email}`);
        results.created.push({
          system: 'GitHub',
          status: 'created',
          username: name.toLowerCase().replace(/\s+/g, '-'),
          email,
          link: `https://github.com/enterprise/teams/${department}`
        });
      } else if (system === 'Email') {
        // In production: await microsoftGraphAPI.createMailbox({ email, name })
        console.log(`✅ [${system}] Mailbox created: ${email}`);
        results.created.push({
          system: 'Email',
          status: 'created',
          email,
          link: 'https://outlook.office.com'
        });
      } else {
        // Generic system
        console.log(`✅ [${system}] Account created: ${email}`);
        results.created.push({
          system,
          status: 'created',
          email
        });
      }
    } catch (error) {
      console.error(`❌ [${system}] Failed to create account: ${error.message}`);
      results.failed.push({
        system,
        error: error.message,
        email
      });
    }
  }

  return results;
}

/**
 * Run the full onboarding workflow for a new employee.
 * @param {object} employeeData - { name, email, role, department }
 * @param {string} workflowId
 * @param {number} startStep
 */
async function runOnboarding(employeeData, workflowId, startStep = 1) {
  const { name, email, role, department } = employeeData;
  const results = { steps: [], employeeData };

  // ── STEP 1: Generate onboarding plan with LLM ──
  await logAction({
    agentName: 'OnboardingAgent',
    action: `👤 Starting onboarding for ${name} (${role} / ${department})`,
    status: 'INFO',
    workflowId,
    step: startStep
  });

  const { result: llmRaw, escalated } = await withRetry(
    () => callLLM(SYSTEM_PROMPT, `New employee details:
      Name: ${name}
      Email: ${email}
      Role: ${role}
      Department: ${department}
      Start Date: ${new Date().toDateString()}
    `),
    { agentName: 'OnboardingAgent', action: 'Generate onboarding plan', workflowId, step: startStep, simulate: true }
  );

  if (escalated) {
    results.steps.push({ step: startStep, status: 'ESCALATED', action: 'Onboarding plan generation failed' });
    // Send IT escalation email
    await sendITEscalationEmail({
      employeeName: name,
      employeeEmail: email,
      role,
      department,
      failedStep: 'Onboarding plan generation',
      errorDetails: 'LLM failed to generate onboarding plan after retries'
    });
    return results;
  }

  let plan;
  try {
    plan = parseLLMJson(llmRaw);
  } catch (parseErr) {
    // Return a safe fallback onboarding plan if JSON parsing fails
    await logAction({
      agentName: 'OnboardingAgent',
      action: `⚠️ Failed to parse LLM response: ${parseErr.message} — using default plan`,
      status: 'FAILURE',
      workflowId,
      step: startStep
    });
    plan = {
      welcomeMessage: `Welcome to the team, ${name}! We're excited to have you.`,
      accountsToCreate: ['Email', 'Slack', 'GitHub', 'JIRA'],
      buddySuggestion: 'Senior engineer in your team',
      firstWeekMeetings: [
        { title: 'Team Introduction', day: 'Day 1', duration: 60 },
        { title: 'Department Onboarding', day: 'Day 2', duration: 90 }
      ],
      tasks: [
        { title: 'Complete HR paperwork', deadline: 'Day 1', priority: 'HIGH' },
        { title: 'Set up development environment', deadline: 'Day 2', priority: 'HIGH' }
      ]
    };
  }
  
  results.plan = plan;

  await logAction({
    agentName: 'OnboardingAgent',
    action: `📝 Onboarding plan created: ${plan.accountsToCreate?.length} accounts, ${plan.firstWeekMeetings?.length} meetings`,
    status: 'SUCCESS',
    details: plan,
    workflowId,
    step: startStep
  });

  // ── STEP 2: Create user in database ───────────
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({ name, email, role, department, onboardingStep: 1 });
  }

  await logAction({
    agentName: 'OnboardingAgent',
    action: `🗄️ User account created in database (ID: ${user._id})`,
    status: 'SUCCESS',
    workflowId,
    step: startStep + 1
  });

  // ── STEP 3: Create accounts in external systems ─────
  const systemsToCreate = plan.accountsToCreate || ['Email', 'Slack', 'GitHub', 'JIRA'];
  const accountCreationResult = await createSystemAccounts({
    email,
    name,
    role,
    department,
    systems: systemsToCreate
  });

  if (accountCreationResult.failed.length > 0) {
    console.warn(`⚠️ Failed to create ${accountCreationResult.failed.length} accounts, sending IT escalation...`);
    
    await logAction({
      agentName: 'OnboardingAgent',
      action: `⚠️ Account creation failed for some systems`,
      status: 'PARTIAL',
      details: accountCreationResult,
      workflowId,
      step: startStep + 2
    });

    // Send IT escalation for failed accounts
    await sendITEscalationEmail({
      employeeName: name,
      employeeEmail: email,
      role,
      department,
      failedStep: `Account provisioning (${accountCreationResult.failed.map(f => f.system).join(', ')})`,
      errorDetails: JSON.stringify(accountCreationResult.failed, null, 2),
      assignee: 'it-team@enterprise.ai'
    });

    results.accountCreation = accountCreationResult;
  } else {
    await logAction({
      agentName: 'OnboardingAgent',
      action: `✅ All ${accountCreationResult.created.length} system accounts created successfully`,
      status: 'SUCCESS',
      details: accountCreationResult,
      workflowId,
      step: startStep + 2
    });

    results.accountCreation = accountCreationResult;
  }

  // ── STEP 4: Send welcome email ─────────────────
  const emailResult = await sendWelcomeEmail({
    to: email,
    name,
    role: role || 'Employee',
    department: department || 'General',
    startDate: new Date().toLocaleDateString(),
    manager: 'HR Team'
  });

  await logAction({
    agentName: 'OnboardingAgent',
    action: `📧 Welcome email sent to ${email}`,
    status: emailResult.success ? 'SUCCESS' : 'FAILURE',
    details: { messageId: emailResult.messageId, error: emailResult.error },
    workflowId,
    step: startStep + 3
  });

  results.steps.push({ step: startStep + 3, status: 'SUCCESS', action: `Welcome email sent to ${email}` });

  // ── STEP 5: Schedule first-week meetings ───────
  const scheduledMeetings = [];
  for (const meeting of (plan.firstWeekMeetings || [])) {
    try {
      const dayStr = meeting.day?.replace?.('Day ', '') || '1';
      const dayOffset = Math.max(1, Math.min(5, parseInt(dayStr) || 1)); // Clamp between 1-5
      
      const meetingDate = new Date();
      meetingDate.setDate(meetingDate.getDate() + dayOffset);

      const event = await createCalendarEvent({
        title: meeting.title || 'Meeting',
        attendees: [email, 'hr@enterprise.ai'],
        date: meetingDate.toISOString(),
        duration: Math.max(15, Math.min(120, meeting.duration || 30)) // Clamp duration between 15-120 mins
      });
      scheduledMeetings.push(event);
    } catch (meetingErr) {
      // Log but don't fail the entire onboarding
      await logAction({
        agentName: 'OnboardingAgent',
        action: `⚠️ Failed to schedule meeting "${meeting?.title}": ${meetingErr.message}`,
        status: 'FAILURE',
        workflowId,
        step: startStep + 4
      });
    }
  }

  await logAction({
    agentName: 'OnboardingAgent',
    action: `📅 Scheduled ${scheduledMeetings.length} first-week meetings`,
    status: 'SUCCESS',
    details: { meetings: scheduledMeetings },
    workflowId,
    step: startStep + 4
  });

  // ── STEP 6: Assign buddy ───────────────────────
  // Find an existing user in same department to be a buddy
  const buddy = await User.findOne({ department, email: { $ne: email }, isOnboarded: true });
  if (buddy) {
    user.buddy = buddy._id;
    await user.save();
    await sendEmail({
      to: buddy.email,
      subject: `You've been assigned as a buddy for ${name}`,
      body: `Hi ${buddy.name}, please help ${name} get settled in during their first week.`
    });
    await logAction({
      agentName: 'OnboardingAgent',
      action: `🤝 Buddy assigned: ${buddy.name} will mentor ${name}`,
      status: 'SUCCESS',
      workflowId,
      step: startStep + 5
    });
    results.buddy = buddy.name;
  } else {
    await logAction({
      agentName: 'OnboardingAgent',
      action: `ℹ️ No buddy found in ${department} — will assign when available`,
      status: 'INFO',
      workflowId,
      step: startStep + 5
    });
  }

  // Mark onboarding complete
  user.isOnboarded = true;
  user.onboardingStep = 6;
  await user.save();

  results.steps.push({ action: 'Onboarding complete', status: 'SUCCESS' });
  results.user = { id: user._id, name, email };

  return results;
}

module.exports = { runOnboarding };
