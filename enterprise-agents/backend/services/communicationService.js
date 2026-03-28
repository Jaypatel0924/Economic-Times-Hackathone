// ============================================
// services/communicationService.js
// Email and calendar service using Nodemailer
// ============================================
require('dotenv').config();
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');

const EMAIL_SERVICE = process.env.EMAIL_SERVICE || 'test';
const SENDER_EMAIL = process.env.SENDER_EMAIL || 'noreply@enterprise-agents.com';
const SENDER_NAME = process.env.SENDER_NAME || 'Enterprise Agents';

// ── Email Transporter Setup ─────────────────
let transporter;

if (EMAIL_SERVICE === 'test') {
  // Use JSON transport for development - logs emails to console without sending
  transporter = nodemailer.createTransport({
    jsonTransport: true
  });
  console.log('📧 Email Service: TEST MODE (JSON - logs to console)');
} else if (EMAIL_SERVICE === 'smtp') {
  // Use configured SMTP server
  transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: process.env.EMAIL_PORT || 587,
    secure: process.env.EMAIL_PORT == 465,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD
    },
    logger: false
  });
  console.log('📧 Email Service: SMTP');
} else if (EMAIL_SERVICE === 'gmail') {
  // Use Gmail with app-specific password
  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_EMAIL,
      pass: process.env.GMAIL_PASSWORD
    }
  });
  console.log('📧 Email Service: GMAIL');
} else {
  // Default fallback - test mode with json transport
  transporter = nodemailer.createTransport({
    jsonTransport: true
  });
  console.log('📧 Email Service: Development Mode (JSON Transport)');
}

/**
 * Load and render an email template
 * @param {string} templateName - Name of template file (without .html)
 * @param {object} variables - Variables to replace in template
 * @returns {string} Rendered HTML
 */
function renderTemplate(templateName, variables) {
  const templatePath = path.join(__dirname, 'emailTemplates', `${templateName}.html`);
  
  if (!fs.existsSync(templatePath)) {
    console.warn(`Template ${templateName} not found, using generic template`);
    return renderGenericTemplate(variables);
  }
  
  let html = fs.readFileSync(templatePath, 'utf-8');
  
  // Replace all template variables ({{variableName}})
  Object.keys(variables).forEach(key => {
    const regex = new RegExp(`{{${key}}}`, 'g');
    html = html.replace(regex, variables[key] || '');
  });
  
  // Add year if not already provided
  if (!html.includes('{{year}}')) {
    html = html.replace(/{{year}}/g, new Date().getFullYear().toString());
  }
  
  return html;
}

/**
 * Render generic template for simple text emails
 */
function renderGenericTemplate(variables) {
  const html = `
    <html>
      <body style="font-family: Arial, sans-serif; color: #333; line-height: 1.6;">
        <h2>${variables.subject || 'Notification'}</h2>
        <div>${variables.bodyHtml || variables.body || ''}</div>
        <hr>
        <p><small>© ${new Date().getFullYear()} Enterprise Agents</small></p>
      </body>
    </html>
  `;
  return html;
}

/**
 * Send a welcome email to a new employee
 */
async function sendWelcomeEmail({ to, name, role, department, startDate, manager = 'Your Manager' }) {
  try {
    const html = renderTemplate('welcome', {
      employeeName: name,
      role: role || 'Employee',
      department: department || 'General',
      startDate: startDate || new Date().toLocaleDateString(),
      manager,
      dashboardUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
      year: new Date().getFullYear().toString()
    });
    
    const mailOptions = {
      from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
      to,
      subject: `Welcome to the team, ${name}! 🎉`,
      html,
      text: `Welcome ${name}! We're excited to have you join our team.`
    };
    
    const result = await transporter.sendMail(mailOptions);
    
    const messageId = result.messageId || result.message?.messageId || `email_${Date.now()}`;
    console.log(`✅ Welcome email sent to ${to}`);
    console.log(`   Email: ${to}`);
    console.log(`   Subject: ${mailOptions.subject}`);
    
    return {
      success: true,
      messageId,
      to,
      subject: mailOptions.subject,
      sentAt: new Date().toISOString()
    };
  } catch (err) {
    console.error(`❌ Failed to send welcome email: ${err.message}`);
    return { success: false, error: err.message };
  }
}

/**
 * Send a task assignment email
 */
async function sendTaskAssignmentEmail({ to, ownerName, taskTitle, description, priority, deadline, status = 'PENDING' }) {
  try {
    const priorityClass = priority === 'CRITICAL' ? 'critical' : priority === 'HIGH' ? 'high' : 'medium';
    
    const html = renderTemplate('taskAssignment', {
      ownerName,
      taskTitle,
      description: description || 'No description provided',
      priority: priority || 'MEDIUM',
      priorityClass,
      status: status || 'PENDING',
      deadline: deadline || 'Not specified',
      taskUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/tasks`,
      year: new Date().getFullYear().toString()
    });
    
    const mailOptions = {
      from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
      to,
      subject: `📋 Task Assigned: ${taskTitle}`,
      html,
      text: `You have been assigned a new task: ${taskTitle}`
    };
    
    const result = await transporter.sendMail(mailOptions);
    const messageId = result.messageId || result.message?.messageId || `email_${Date.now()}`;
    
    console.log(`✅ Task assignment email sent to ${to}`);
    console.log(`   Task: ${taskTitle}`);
    console.log(`   Priority: ${priority}`);
    
    return {
      success: true,
      messageId,
      to,
      subject: mailOptions.subject,
      sentAt: new Date().toISOString()
    };
  } catch (err) {
    console.error(`❌ Failed to send task email: ${err.message}`);
    return { success: false, error: err.message };
  }
}

/**
 * Send an SLA breach notification
 */
async function sendSLABreachEmail({ to, ownerName, taskTitle, deadline, daysOverdue, priority, description, previousOwner = 'UNASSIGNED' }) {
  try {
    const html = renderTemplate('slaBreachAlert', {
      ownerName,
      taskTitle,
      deadline: deadline ? new Date(deadline).toLocaleDateString() : 'Not specified',
      daysOverdue: daysOverdue || 0,
      priority: priority || 'HIGH',
      description: description || 'No description provided',
      previousOwner,
      taskUrl: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/tasks`,
      year: new Date().getFullYear().toString()
    });
    
    const mailOptions = {
      from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
      to,
      subject: `⚠️ SLA BREACH ALERT: ${taskTitle}`,
      html,
      text: `URGENT: The task "${taskTitle}" has exceeded its SLA deadline and requires your immediate attention.`
    };
    
    const result = await transporter.sendMail(mailOptions);
    const messageId = result.messageId || result.message?.messageId || `email_${Date.now()}`;
    
    console.log(`✅ SLA breach alert sent to ${to}`);
    console.log(`   Task: ${taskTitle}`);
    console.log(`   Days Overdue: ${daysOverdue}`);
    
    return {
      success: true,
      messageId,
      to,
      subject: mailOptions.subject,
      sentAt: new Date().toISOString()
    };
  } catch (err) {
    console.error(`❌ Failed to send SLA alert: ${err.message}`);
    return { success: false, error: err.message };
  }
}

/**
 * Send a generic email
 */
async function sendEmail({ to, subject, body, html, from = SENDER_EMAIL }) {
  try {
    // Use provided HTML or render it from body
    const emailHtml = html || renderGenericTemplate({ subject, body, bodyHtml: body });
    
    const mailOptions = {
      from: `${SENDER_NAME} <${from || SENDER_EMAIL}>`,
      to,
      subject,
      html: emailHtml,
      text: body || subject
    };
    
    const result = await transporter.sendMail(mailOptions);
    const messageId = result.messageId || result.message?.messageId || `email_${Date.now()}`;
    
    console.log(`✅ Email sent to ${to}: "${subject}"`);
    console.log(`   To: ${to}`);
    
    return {
      success: true,
      messageId,
      id: messageId,
      from: mailOptions.from,
      to,
      subject,
      sentAt: new Date().toISOString()
    };
  } catch (err) {
    console.error(`❌ Failed to send email: ${err.message}`);
    return { success: false, error: err.message, to, subject };
  }
}

/**
 * Send meeting summary email to all participants
 */
async function sendMeetingSummaryEmail({ participants, meetingTitle, summary, tasks = [] }) {
  try {
    if (!participants || participants.length === 0) {
      console.warn('⚠️ No participants provided for meeting summary email');
      return { success: false, error: 'No participants' };
    }

    // Format tasks as HTML list
    const tasksList = tasks.map(t => `
      <li>
        <strong>${t.title}</strong>
        ${t.owner && t.owner !== 'UNASSIGNED' ? `<br/><em>Owner: ${t.owner}</em>` : '<br/><em style="color: #ff6b6b;">⚠️ Owner: UNASSIGNED</em>'}
        ${t.deadline ? `<br/>Deadline: ${new Date(t.deadline).toLocaleDateString()}` : ''}
        ${t.priority ? `<br/>Priority: <strong style="color: ${t.priority === 'CRITICAL' ? '#ff6b6b' : t.priority === 'HIGH' ? '#ffa500' : '#333'}">${t.priority}</strong>` : ''}
      </li>
    `).join('');

    const html = `
      <div style="font-family: Arial, sans-serif; color: #333; line-height: 1.8;">
        <h2>📋 Meeting Summary: ${meetingTitle}</h2>
        <p><strong>Summary:</strong></p>
        <p>${summary || 'No summary provided'}</p>
        
        <h3>Action Items:</h3>
        ${tasksList ? `<ul style="background: #f5f5f5; padding: 20px; border-left: 4px solid #667eea;">${tasksList}</ul>` : '<p>No action items extracted.</p>'}
        
        <hr/>
        <p><small>👥 Participants: ${participants.join(', ')}</small></p>
        <p><small>📅 Sent: ${new Date().toLocaleString()}</small></p>
        <p><small>© ${new Date().getFullYear()} Enterprise Agents</small></p>
      </div>
    `;

    const mailOptions = {
      from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
      to: participants.join(','),
      subject: `📋 Meeting Summary: ${meetingTitle}`,
      html,
      text: `Meeting: ${meetingTitle}\n\n${summary}\n\nAction Items:\n${tasks.map(t => `- ${t.title} (Owner: ${t.owner || 'UNASSIGNED'})`).join('\n')}`
    };

    const result = await transporter.sendMail(mailOptions);
    const messageId = result.messageId || result.message?.messageId || `email_${Date.now()}`;

    console.log(`✅ Meeting summary email sent to ${participants.length} participants`);
    console.log(`   Meeting: ${meetingTitle}`);
    console.log(`   Tasks: ${tasks.length}`);

    return {
      success: true,
      messageId,
      to: participants,
      subject: mailOptions.subject,
      sentAt: new Date().toISOString()
    };
  } catch (err) {
    console.error(`❌ Failed to send meeting summary email: ${err.message}`);
    return { success: false, error: err.message };
  }
}

/**
 * Send clarification email asking about ambiguous action items
 */
async function sendClarificationEmail({ participants, meetingTitle, ambiguousItems = [] }) {
  try {
    if (!participants || participants.length === 0 || !ambiguousItems || ambiguousItems.length === 0) {
      return { success: false, error: 'Invalid parameters' };
    }

    const itemsList = ambiguousItems.map(item => `
      <li>
        <strong>${item.title}</strong><br/>
        <em>Description: ${item.description || 'Not provided'}</em><br/>
        <em style="color: #ff6b6b;"><strong>Clarification Needed:</strong> ${item.clarificationQuestion || 'Who should own this task?'}</em>
      </li>
    `).join('');

    const html = `
      <div style="font-family: Arial, sans-serif; color: #333; line-height: 1.8;">
        <h2>❓ Action Item Clarification Needed</h2>
        <p>From meeting: <strong>${meetingTitle}</strong></p>
        
        <p>The following action items were extracted but <strong>need clarification on ownership</strong>:</p>
        <ul style="background: #fff3cd; padding: 20px; border-left: 4px solid #ffc107;">
          ${itemsList}
        </ul>
        
        <p>Please reply to this email to clarify who should own each task, or update the task ownership in the dashboard.</p>
        
        <hr/>
        <p><small>© ${new Date().getFullYear()} Enterprise Agents</small></p>
      </div>
    `;

    const mailOptions = {
      from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
      to: participants.join(','),
      subject: `❓ Clarification Needed: ${meetingTitle} - Task Ownership`,
      html,
      text: `Meeting: ${meetingTitle}\n\nThe following action items need clarification on ownership:\n${ambiguousItems.map(item => `- ${item.title}: ${item.clarificationQuestion}`).join('\n')}`
    };

    const result = await transporter.sendMail(mailOptions);
    const messageId = result.messageId || result.message?.messageId || `email_${Date.now()}`;

    console.log(`✅ Clarification email sent to ${participants.length} participants`);
    console.log(`   Ambiguous items: ${ambiguousItems.length}`);

    return {
      success: true,
      messageId,
      to: participants,
      subject: mailOptions.subject,
      sentAt: new Date().toISOString()
    };
  } catch (err) {
    console.error(`❌ Failed to send clarification email: ${err.message}`);
    return { success: false, error: err.message };
  }
}

/**
 * Send IT escalation alert for failed onboarding
 */
async function sendITEscalationEmail({ employeeName, employeeEmail, role, department, failedStep, errorDetails, assignee = 'it-team@enterprise.ai' }) {
  try {
    const html = `
      <div style="font-family: Arial, sans-serif; color: #333; line-height: 1.8;">
        <h2 style="color: #ff6b6b;">🚨 ONBOARDING ESCALATION - IT ACTION REQUIRED</h2>
        
        <div style="background: #ffe0e0; padding: 20px; border-left: 4px solid #ff0000; margin: 20px 0;">
          <p><strong>New Employee:</strong> ${employeeName}</p>
          <p><strong>Email:</strong> ${employeeEmail}</p>
          <p><strong>Role:</strong> ${role || 'Not specified'}</p>
          <p><strong>Department:</strong> ${department || 'Not specified'}</p>
        </div>
        
        <h3>Issue Details:</h3>
        <p><strong>Failed Step:</strong> ${failedStep}</p>
        <p><strong>Error:</strong></p>
        <pre style="background: #f5f5f5; padding: 15px; overflow-x: auto;">
${errorDetails || 'No error details provided'}
        </pre>
        
        <h3>Required Action:</h3>
        <ol>
          <li>Investigate the failed account provisioning step</li>
          <li>Manually create accounts or resolve system issues</li>
          <li>Restart onboarding workflow when ready</li>
          <li>Update the task status in the dashboard</li>
        </ol>
        
        <hr/>
        <p><small>🤖 This is an automated escalation from the Enterprise Agents system</small></p>
        <p><small>📅 Timestamp: ${new Date().toLocaleString()}</small></p>
        <p><small>© ${new Date().getFullYear()} Enterprise Agents</small></p>
      </div>
    `;

    const mailOptions = {
      from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
      to: assignee,
      subject: `🚨 URGENT: Onboarding Escalation for ${employeeName} - Manual Action Required`,
      html,
      cc: 'hr@enterprise.ai',
      text: `ONBOARDING ESCALATION\n\nNewEmployee: ${employeeName}\nEmail: ${employeeEmail}\nRole: ${role}\nDepartment: ${department}\n\nFailed Step: ${failedStep}\n\nError: ${errorDetails}`
    };

    const result = await transporter.sendMail(mailOptions);
    const messageId = result.messageId || result.message?.messageId || `email_${Date.now()}`;

    console.log(`✅ IT Escalation email sent to IT team`);
    console.log(`   Employee: ${employeeName}`);
    console.log(`   Failed Step: ${failedStep}`);

    return {
      success: true,
      messageId,
      to: assignee,
      subject: mailOptions.subject,
      escalatedAt: new Date().toISOString()
    };
  } catch (err) {
    console.error(`❌ Failed to send IT escalation email: ${err.message}`);
    return { success: false, error: err.message };
  }
}

// ── Calendar Service (simulated for now) ─────────────────
const scheduledEvents = [];

/**
 * Simulate creating a calendar event.
 */
async function createCalendarEvent({ title, attendees, date, duration = 60 }) {
  await new Promise(r => setTimeout(r, 150));

  const event = {
    id: `event_${Date.now()}`,
    title,
    attendees,
    date,
    duration, // minutes
    createdAt: new Date().toISOString()
  };

  scheduledEvents.push(event);
  console.log(`📅 [CalendarService] Scheduled "${title}" for ${date}`);
  return event;
}

function getScheduledEvents() {
  return scheduledEvents;
}

/**
 * Send overdue task notification email to the employee
 */
async function sendOverdueTaskEmail({ to, ownerName, taskTitle, description, deadline, priority = 'HIGH', daysOverdue = 0 }) {
  try {
    const deadlineDate = new Date(deadline).toLocaleDateString();
    const priorityColor = priority === 'CRITICAL' ? '#d32f2f' : priority === 'HIGH' ? '#ff6f00' : '#1976d2';
    
    const html = `
      <html>
        <body style="font-family: Arial, sans-serif; color: #333; line-height: 1.6;">
          <div style="max-width: 600px; margin: 0 auto; border: 1px solid #ddd; border-radius: 8px; padding: 20px;">
            <h2 style="color: #e53935; margin-top: 0;">⏰ Task Overdue Alert</h2>
            
            <p>Hi <strong>${ownerName}</strong>,</p>
            
            <p>Your task has <span style="color: #e53935; font-weight: bold;">exceeded its deadline</span>. Please complete it as soon as possible.</p>
            
            <div style="background-color: #fff3cd; border-left: 4px solid ${priorityColor}; padding: 15px; margin: 20px 0; border-radius: 4px;">
              <p style="margin: 0 0 10px 0;"><strong>📌 Task: ${taskTitle}</strong></p>
              <p style="margin: 0 0 8px 0;"><strong>⏰ Original Deadline:</strong> ${deadlineDate}</p>
              <p style="margin: 0 0 8px 0;"><strong>⚠️ Days Overdue:</strong> <span style="color: #e53935;">${daysOverdue} day(s)</span></p>
              <p style="margin: 0 0 8px 0;"><strong>🎯 Priority:</strong> <span style="color: ${priorityColor};">${priority}</span></p>
              ${description ? `<p style="margin: 0;"><strong>📋 Description:</strong> ${description}</p>` : ''}
            </div>
            
            <p><strong>Action Required:</strong></p>
            <ul>
              <li>Complete the task immediately if possible</li>
              <li>If you need help, reach out to your manager</li>
              <li>Update the task status in the system</li>
            </ul>
            
            <div style="background-color: #f5f5f5; padding: 15px; border-radius: 4px; margin: 20px 0;">
              <p style="margin: 0;"><a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}" style="color: #1976d2; text-decoration: none; font-weight: bold;">→ Go to Dashboard</a></p>
            </div>
            
            <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;">
            <p><small>© ${new Date().getFullYear()} Enterprise Agents | This is an automated notification</small></p>
          </div>
        </body>
      </html>
    `;
    
    const mailOptions = {
      from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
      to,
      subject: `⏰ URGENT: Task "${taskTitle}" is ${daysOverdue} day(s) overdue — Action Required`,
      html,
      text: `Task Overdue Alert\n\nTask: ${taskTitle}\nOriginal Deadline: ${deadlineDate}\nDays Overdue: ${daysOverdue}\nPriority: ${priority}\n\nPlease complete this task immediately.`
    };
    
    const result = await transporter.sendMail(mailOptions);
    const messageId = result.messageId || result.message?.messageId || `email_${Date.now()}`;
    
    console.log(`📧 Overdue task email sent to ${to}`);
    console.log(`   Task: ${taskTitle}`);
    console.log(`   Days Overdue: ${daysOverdue}`);
    
    return {
      success: true,
      messageId,
      to,
      subject: mailOptions.subject,
      taskTitle,
      daysOverdue,
      sentAt: new Date().toISOString()
    };
  } catch (err) {
    console.error(`❌ Failed to send overdue task email: ${err.message}`);
    return { success: false, error: err.message };
  }
}

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendTaskAssignmentEmail,
  sendSLABreachEmail,
  sendOverdueTaskEmail,
  sendMeetingSummaryEmail,
  sendClarificationEmail,
  sendITEscalationEmail,
  createCalendarEvent,
  getScheduledEvents,
  renderTemplate
};
