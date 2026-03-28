// ============================================
// routes/index.js — All API endpoints
// ============================================
const express = require('express');
const router  = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Configure multer for file uploads
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    cb(null, `${timestamp}_${file.originalname}`);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 100 * 1024 * 1024 } // 100MB limit
});

const { runWorkflow }          = require('../agents/orchestratorAgent');
const { runOnboarding }        = require('../agents/onboardingAgent');
const { checkSLA }             = require('../agents/slaAgent');
const { processMeetingTranscript } = require('../agents/meetingAgent');
const { getAllTasks }           = require('../services/taskService');
const { getRecentLogs, getWorkflowLogs } = require('../services/loggerService');
const { register, login, authMiddleware, requireRole } = require('../services/authService');
const { getAllMeetings, getMeetingDetails, getTasksByMeetingFolder } = require('../services/meetingService');
const { Task, User, Meeting }   = require('../models');
const { v4: uuidv4 }           = require('uuid');
const skillsRoutes             = require('./skillsRoutes');
const projectsRoutes           = require('./projectsRoutes');

// ── AUTHENTICATION ENDPOINTS ──────────────
// POST /api/auth/register
router.post('/auth/register', async (req, res) => {
  try {
    const { name, email, password, role, department } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'name, email, and password are required' });
    }

    const result = await register({ name, email, password, role, department });
    
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/auth/login
router.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const result = await login({ email, password });
    
    if (!result.success) {
      return res.status(result.statusCode || 400).json({ error: result.error });
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── HEALTH CHECK ──────────────────────────
router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── ORCHESTRATOR — Full Workflow ──────────
// Runs all 6 steps autonomously
router.post('/workflow/run', async (req, res) => {
  try {
    const { transcript, employeeData } = req.body;
    if (!transcript) return res.status(400).json({ error: 'transcript is required' });

    const result = await runWorkflow({ transcript, employeeData });
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('Workflow error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── MEETING AGENT ──────────────────────────
// POST /api/meeting/process
router.post('/meeting/process', async (req, res) => {
  try {
    const { transcript, meetingTitle = 'Team Meeting', meetingDateTime = new Date() } = req.body;
    if (!transcript) return res.status(400).json({ error: 'transcript is required' });

    const workflowId = `meeting_${uuidv4().slice(0, 6)}`;
    const result = await processMeetingTranscript(transcript, meetingTitle, workflowId, 1);
    
    // ── SAVE MEETING TO DATABASE ──
    const { formatFolderName, createMeeting } = require('../services/meetingService');
    const folderName = formatFolderName(meetingDateTime, meetingTitle);
    const meetingResult = await createMeeting({
      meetingId: workflowId,
      title: meetingTitle,
      datetime: meetingDateTime,
      transcript: transcript
    });

    // ── SAVE EXTRACTED TASKS TO DATABASE ──
    if (result.tasks && result.tasks.length > 0) {
      const { Task } = require('../models');
      const tasksToSave = result.tasks.map(task => ({
        title: task.title,
        description: task.description,
        owner: task.owner,
        priority: task.priority,
        status: 'PENDING',
        deadline: task.deadline,
        source: 'meeting',
        meetingId: workflowId,
        meetingTitle: meetingTitle,
        meetingDateTime: meetingDateTime,
        meetingFolder: folderName,
        clarificationNeeded: task.clarificationNeeded,
        clarificationQuestion: task.clarificationQuestion
      }));

      // Insert all tasks at once
      const savedTasks = await Task.insertMany(tasksToSave);
      
      res.json({
        success: true,
        workflowId,
        message: `Meeting "${meetingTitle}" processed. ${savedTasks.length} tasks extracted and saved.`,
        tasks: savedTasks,
        summary: result.summary,
        totalTasks: result.totalTasks,
        unassignedCount: result.unassignedCount,
        participants: result.participants
      });
    } else {
      // No tasks extracted
      res.json({
        success: true,
        workflowId,
        message: `Meeting "${meetingTitle}" processed. No actionable tasks found.`,
        tasks: [],
        summary: result.summary,
        totalTasks: 0,
        unassignedCount: 0,
        participants: result.participants
      });
    }
  } catch (err) {
    console.error('Error processing meeting:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── MEETING ENDPOINTS ──────────────────────

// GET /api/meetings - Get all meetings
router.get('/meetings', async (req, res) => {
  try {
    const meetings = await Meeting.find()
      .populate('organizer', 'name email')
      .sort({ datetime: -1 });

    console.log(`📋 Fetched ${meetings.length} meetings from database`);
    meetings.forEach((m, i) => {
      console.log(`  Meeting ${i}: "${m.title}" | Organizer: ${m.organizer?.name || m.organizer?.email || 'NO ORGANIZER'} | Attendees: ${m.attendees?.length || 0}`);
    });

    // Convert to plain objects for response
    const plainMeetings = meetings.map(m => m.toObject());

    res.json({
      success: true,
      count: plainMeetings.length,
      meetings: plainMeetings || []
    });
  } catch (err) {
    console.error('Error fetching meetings:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// DEBUG: GET /debug/meetings-raw - Raw meeting data (DEBUG ONLY)
router.get('/debug/meetings-raw', async (req, res) => {
  try {
    const meetings = await Meeting.find().lean();
    
    console.log(`🔍 DEBUG: Found ${meetings.length} raw meetings`);
    meetings.forEach((m, i) => {
      console.log(`\n📋 Meeting ${i}: "${m.title}"`);
      console.log(`   ID: ${m.meetingId}`);
      console.log(`   Attendees count: ${m.attendees?.length || 0}`);
      if (m.attendees && m.attendees.length > 0) {
        m.attendees.forEach(a => {
          console.log(`     ✓ ${a.name} | ${a.email || '❌ NO EMAIL'} | Status: ${a.status}`);
        });
      }
    });

    res.json({
      debug: true,
      raw_count: meetings.length,
      meetings: meetings
    });
  } catch (err) {
    console.error('Debug error:', err);
    res.status(500).json({ error: err.message });
  }
});

// DEBUG: GET /debug/meetings-api - What API returns (DEBUG ONLY)
router.get('/debug/meetings-api', async (req, res) => {
  try {
    const meetings = await Meeting.find()
      .populate('organizer', 'name email')
      .lean()
      .sort({ datetime: -1 });

    console.log(`\n🔍 DEBUG API RESPONSE:`);
    console.log(`📊 Total meetings: ${meetings.length}`);
    
    meetings.slice(0, 2).forEach((m, i) => {
      console.log(`\n  Meeting ${i}: "${m.title}"`);
      console.log(`    Attendees: ${m.attendees?.length || 0}`);
      if (m.attendees?.length > 0) {
        m.attendees.slice(0, 3).forEach(a => {
          console.log(`      - ${a.name}: email="${a.email || 'MISSING'}"`);
        });
      }
    });

    res.json({
      debug: true,
      test_message: 'Check backend console for detailed logs',
      success: true,
      count: meetings.length,
      sample_meeting: meetings[0] || null
    });
  } catch (err) {
    console.error('Debug error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/meetings/:meetingId - Get meeting details
router.get('/meetings/:meetingId', async (req, res) => {
  try {
    const meeting = await Meeting.findOne({ meetingId: req.params.meetingId })
      .populate('organizer', 'name email');

    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    console.log(`📋 Fetched meeting ${req.params.meetingId} with ${meeting.attendees?.length || 0} attendees`);

    res.json(meeting.toObject());
  } catch (err) {
    console.error('Error fetching meeting:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/meetings/:meetingId - Update meeting
router.put('/meetings/:meetingId', authMiddleware, async (req, res) => {
  try {
    const { title, description, datetime, duration, location } = req.body;
    
    const meeting = await Meeting.findOneAndUpdate(
      { meetingId: req.params.meetingId },
      { title, description, datetime: new Date(datetime), duration, location, updatedAt: new Date() },
      { new: true }
    ).populate('organizer', 'name email').lean();

    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    res.json({
      success: true,
      message: 'Meeting updated successfully',
      meeting
    });
  } catch (err) {
    console.error('Error updating meeting:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/meetings/:meetingId/status - Update meeting status
router.put('/meetings/:meetingId/status', authMiddleware, async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['scheduled', 'in-progress', 'completed', 'cancelled'];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
    }

    const meeting = await Meeting.findOneAndUpdate(
      { meetingId: req.params.meetingId },
      { status, updatedAt: new Date() },
      { new: true }
    );

    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    res.json({
      success: true,
      message: `Meeting status updated to "${status}"`,
      meeting
    });
  } catch (err) {
    console.error('Error updating meeting status:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/meetings/:meetingId/respond - Accept/decline meeting invitation
router.post('/meetings/:meetingId/respond', authMiddleware, async (req, res) => {
  try {
    const { response } = req.body; // 'accepted', 'declined', 'tentative'
    const { _id: userId } = req.user;
    const validResponses = ['accepted', 'declined', 'tentative'];

    if (!validResponses.includes(response)) {
      return res.status(400).json({ error: `Invalid response. Must be one of: ${validResponses.join(', ')}` });
    }

    const meeting = await Meeting.findOneAndUpdate(
      { meetingId: req.params.meetingId, 'attendees.userId': userId },
      { 'attendees.$.status': response, updatedAt: new Date() },
      { new: true }
    ).populate('organizer', 'name email');

    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found or user not invited' });
    }

    res.json({
      success: true,
      message: `You have ${response} the meeting invitation`,
      meeting: meeting.toObject()
    });
  } catch (err) {
    console.error('Error responding to meeting:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── ONBOARDING AGENT ───────────────────────
// POST /api/onboarding/start
router.post('/onboarding/start', async (req, res) => {
  try {
    const { name, email, role, department } = req.body;
    if (!name || !email) return res.status(400).json({ error: 'name and email are required' });

    const workflowId = `onboard_${uuidv4().slice(0, 6)}`;
    const result = await runOnboarding({ name, email, role: role || 'Employee', department: department || 'General' }, workflowId, 1);
    res.json({ success: true, workflowId, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── SLA AGENT ──────────────────────────────
// POST /api/sla/check
router.post('/sla/check', async (req, res) => {
  try {
    const workflowId = `sla_${uuidv4().slice(0, 6)}`;
    const result = await checkSLA(workflowId, 1);
    res.json({ success: true, workflowId, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── OVERDUE TASK CHECK ────────────────────
// POST /overdue/check
// Manually trigger overdue task check (for testing)
router.post('/overdue/check', authMiddleware, async (req, res) => {
  try {
    const { triggerOverdueCheck } = require('../services/overdueCheckService');
    await triggerOverdueCheck();
    res.json({ success: true, message: 'Overdue task check triggered' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── MEETING FOLDERS ────────────────────────
// GET /meetings
// Get all meetings with task summary
router.get('/meetings', authMiddleware, async (req, res) => {
  try {
    const result = await getAllMeetings();
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /meetings/:meetingId
// Get specific meeting with all its tasks
// Access control: Owner/Admin see all, Employee sees only assigned
router.get('/meetings/:meetingId', authMiddleware, async (req, res) => {
  try {
    const { meetingId } = req.params;
    const result = await getMeetingDetails(
      meetingId,
      req.user.role,
      req.user.email
    );
    
    if (!result.success) {
      return res.status(result.statusCode || 400).json({ error: result.error });
    }
    
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /meetings/folders/all
// Get all tasks organized by meeting folders
// Respects user role (admin sees all, employee sees own)
router.get('/meetings/folders/all', authMiddleware, async (req, res) => {
  try {
    const result = await getTasksByMeetingFolder(
      req.user.role,
      req.user.email
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /meetings/folders/:folderName/tasks
// Get tasks for a specific meeting folder
router.get('/meetings/folders/:folderName/tasks', authMiddleware, async (req, res) => {
  try {
    const { folderName } = req.params;
    const { Task } = require('../models');

    // Find all tasks with this meeting folder
    const tasks = await Task.find({
      meetingFolder: folderName
    }).lean();

    res.json({
      success: true,
      folderName,
      tasks: tasks || [],
      count: (tasks || []).length
    });
  } catch (err) {
    console.error('Error fetching tasks by meeting folder:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── TASKS ──────────────────────────────────
// GET /tasks
// Access control: Owner/Admin see all tasks, Employee sees only assigned
router.get('/tasks', authMiddleware, async (req, res) => {
  try {
    let tasks = await getAllTasks();
    
    // If user is employee, filter to only show assigned tasks
    if (req.user.role === 'employee') {
      const user = await User.findOne({ email: req.user.email });
      if (user) {
        tasks = tasks.filter(t => t.owner === user.name);
      }
    }
    
    res.json({ success: true, tasks, count: tasks.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update a task (e.g. assign owner from clarification)
// RESTRICTED: Only managers and employees can update task status
// Owners/Admins can only view tasks
router.patch('/tasks/:id', authMiddleware, async (req, res) => {
  try {
    const { role } = req.user;
    
    // Prevent admin/owner from performing tasks
    if (role === 'admin' || role === 'owner') {
      return res.status(403).json({ 
        success: false, 
        error: 'Admin and Owner roles can only view tasks, not perform them. Please contact a manager or team member to complete this task.' 
      });
    }

    const task = await Task.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json({ success: true, task });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/tasks/:id/perform
 * Perform/Complete a task (change status)
 * RESTRICTED: Only employees and managers can perform tasks
 */
router.post('/tasks/:id/perform', authMiddleware, async (req, res) => {
  try {
    const { role } = req.user;
    const { status, completionNote, completionFile } = req.body;
    
    // Only employees and managers can perform tasks
    if (role === 'admin' || role === 'owner') {
      return res.status(403).json({ 
        success: false, 
        error: 'Admins and Owners cannot perform tasks. They can only view and monitor work progress.',
        role: role,
        allowedRoles: ['employee', 'manager']
      });
    }

    // Validate task exists
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // Validate status change is allowed
    const allowedStatuses = ['IN_PROGRESS', 'COMPLETED', 'PENDING'];
    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({ 
        error: `Invalid status. Allowed: ${allowedStatuses.join(', ')}` 
      });
    }

    // Update task with performance details
    const updates = {
      status: status || task.status,
      updatedAt: new Date()
    };

    if (status === 'COMPLETED') {
      updates.completedAt = new Date();
    }

    if (completionNote) {
      updates.comments = [
        ...(task.comments || []),
        {
          comment: completionNote,
          commentedBy: req.user.name,
          commentedAt: new Date()
        }
      ];
    }

    if (completionFile) {
      updates.completionFile = {
        ...completionFile,
        uploadedBy: req.user.name,
        uploadedAt: new Date()
      };
    }

    const updatedTask = await Task.findByIdAndUpdate(req.params.id, updates, { new: true });

    res.json({ 
      success: true, 
      message: `Task status updated to ${status || 'unchanged'}`,
      task: updatedTask 
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Seed demo overdue tasks to test SLA
router.post('/tasks/seed-overdue', async (req, res) => {
  try {
    const overdue = [
      { title: 'Deploy authentication service', owner: 'Alice Chen', priority: 'CRITICAL',
        deadline: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), source: 'meeting', status: 'IN_PROGRESS' },
      { title: 'Write Q3 financial report', owner: 'Bob Smith', priority: 'HIGH',
        deadline: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), source: 'meeting', status: 'PENDING' },
      { title: 'Update API documentation', owner: 'UNASSIGNED', priority: 'MEDIUM',
        deadline: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), source: 'meeting', status: 'PENDING' }
    ];
    const tasks = await Task.insertMany(overdue);
    res.json({ success: true, seeded: tasks.length, tasks });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE all tasks (cleanup endpoint)
router.post('/tasks/cleanup/all', async (req, res) => {
  try {
    const result = await Task.deleteMany({});
    console.log(`🗑️  Deleted ${result.deletedCount} tasks from database`);
    res.json({ success: true, deletedCount: result.deletedCount, message: 'All tasks cleared' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── LOGS ───────────────────────────────────
router.get('/logs', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 100;
    const logs = await getRecentLogs(limit);
    res.json({ success: true, logs, count: logs.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/logs/:workflowId', async (req, res) => {
  try {
    const logs = await getWorkflowLogs(req.params.workflowId);
    res.json({ success: true, logs, count: logs.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── METRICS ────────────────────────────────
router.get('/metrics', async (req, res) => {
  try {
    const { Log, Task, User } = require('../models');
    const [totalTasks, totalUsers, totalLogs, escalations] = await Promise.all([
      Task.countDocuments(),
      User.countDocuments(),
      Log.countDocuments(),
      Log.countDocuments({ status: 'ESCALATED' })
    ]);
    const slaBreaches = await Task.countDocuments({ slaBreached: true });
    const completedTasks = await Task.countDocuments({ status: 'COMPLETED' });

    res.json({
      success: true,
      metrics: {
        totalTasks,
        completedTasks,
        slaBreaches,
        totalUsers,
        totalLogs,
        escalations,
        automationRate: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
        timeSaved: `${totalTasks * 15} minutes`
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── EMAIL TESTING ──────────────────────────
router.post('/email/test-welcome', async (req, res) => {
  try {
    const { email, name, role, department } = req.body;
    if (!email) return res.status(400).json({ error: 'email is required' });

    const { sendWelcomeEmail } = require('../services/communicationService');
    const result = await sendWelcomeEmail({
      to: email,
      name: name || 'Test User',
      role: role || 'Employee',
      department: department || 'Engineering',
      startDate: new Date().toLocaleDateString()
    });

    res.json({
      success: result.success,
      messageId: result.messageId,
      to: email,
      message: 'Welcome email sent successfully'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/email/test-task', async (req, res) => {
  try {
    const { email, taskTitle, priority, deadline } = req.body;
    if (!email || !taskTitle) {
      return res.status(400).json({ error: 'email and taskTitle are required' });
    }

    const { sendTaskAssignmentEmail } = require('../services/communicationService');
    const result = await sendTaskAssignmentEmail({
      to: email,
      ownerName: 'Developer',
      taskTitle: taskTitle || 'Test Task',
      description: 'This is a test task assignment',
      priority: priority || 'HIGH',
      deadline: deadline || new Date().toLocaleDateString(),
      status: 'PENDING'
    });

    res.json({
      success: result.success,
      messageId: result.messageId,
      to: email,
      message: 'Task assignment email sent successfully'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/email/test-sla', async (req, res) => {
  try {
    const { email, taskTitle, daysOverdue } = req.body;
    if (!email || !taskTitle) {
      return res.status(400).json({ error: 'email and taskTitle are required' });
    }

    const { sendSLABreachEmail } = require('../services/communicationService');
    const result = await sendSLABreachEmail({
      to: email,
      ownerName: 'Manager',
      taskTitle: taskTitle || 'Critical Task',
      description: 'This task has exceeded SLA deadline',
      deadline: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toLocaleDateString(),
      daysOverdue: daysOverdue || 3,
      priority: 'CRITICAL'
    });

    res.json({
      success: result.success,
      messageId: result.messageId,
      to: email,
      message: 'SLA breach alert email sent successfully'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/email/test-generic', async (req, res) => {
  try {
    const { email, subject, body } = req.body;
    if (!email || !subject) {
      return res.status(400).json({ error: 'email and subject are required' });
    }

    const { sendEmail } = require('../services/communicationService');
    const result = await sendEmail({
      to: email,
      subject: subject || 'Test Email',
      body: body || 'This is a test email'
    });

    res.json({
      success: result.success,
      messageId: result.messageId,
      to: email,
      message: 'Generic email sent successfully'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── NEW EMAIL FEATURES ─────────────────────
// Test meeting summary email
router.post('/email/test-meeting-summary', async (req, res) => {
  try {
    const { participants, meetingTitle, summary, tasks } = req.body;
    if (!participants || participants.length === 0) {
      return res.status(400).json({ error: 'participants array is required' });
    }

    const { sendMeetingSummaryEmail } = require('../services/communicationService');
    const result = await sendMeetingSummaryEmail({
      participants: Array.isArray(participants) ? participants : [participants],
      meetingTitle: meetingTitle || 'Team Meeting',
      summary: summary || 'Meeting summary goes here',
      tasks: tasks || [
        {
          title: 'Action Item 1',
          owner: 'John Smith',
          deadline: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
          priority: 'HIGH'
        }
      ]
    });

    res.json({
      success: result.success,
      messageId: result.messageId,
      to: result.to,
      message: 'Meeting summary email sent successfully'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Test clarification email for ambiguous action items
router.post('/email/test-clarification', async (req, res) => {
  try {
    const { participants, meetingTitle, ambiguousItems } = req.body;
    if (!participants || participants.length === 0) {
      return res.status(400).json({ error: 'participants array is required' });
    }

    const { sendClarificationEmail } = require('../services/communicationService');
    const result = await sendClarificationEmail({
      participants: Array.isArray(participants) ? participants : [participants],
      meetingTitle: meetingTitle || 'Team Meeting',
      ambiguousItems: ambiguousItems || [
        {
          title: 'Ambiguous Action Item',
          description: 'This task has no clear owner',
          clarificationQuestion: 'Who should be responsible for this task?'
        }
      ]
    });

    res.json({
      success: result.success,
      messageId: result.messageId,
      to: result.to,
      message: 'Clarification email sent successfully'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Test IT escalation email
router.post('/email/test-it-escalation', async (req, res) => {
  try {
    const { employeeName, employeeEmail, role, department, failedStep, errorDetails } = req.body;
    if (!employeeName || !employeeEmail || !failedStep) {
      return res.status(400).json({ error: 'employeeName, employeeEmail, and failedStep are required' });
    }

    const { sendITEscalationEmail } = require('../services/communicationService');
    const result = await sendITEscalationEmail({
      employeeName: employeeName || 'New Employee',
      employeeEmail: employeeEmail || 'employee@company.com',
      role: role || 'Employee',
      department: department || 'Engineering',
      failedStep: failedStep || 'Account Provisioning',
      errorDetails: errorDetails || 'System account creation failed',
      assignee: 'it-team@enterprise.ai'
    });

    res.json({
      success: result.success,
      messageId: result.messageId,
      to: result.to,
      message: 'IT escalation email sent successfully'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── TASK STATUS UPDATE ─────────────────────
// PUT /api/tasks/:id/status
// Update task status (e.g., PENDING → IN_PROGRESS → COMPLETED)
router.put('/tasks/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, reason } = req.body;

    if (!status) {
      return res.status(400).json({ error: 'status is required' });
    }

    // Validate status is in allowed enum
    const VALID_STATUSES = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'ESCALATED', 'REASSIGNED'];
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}`,
        validStatuses: VALID_STATUSES
      });
    }

    // Find and update task
    const task = await Task.findByIdAndUpdate(
      id,
      { status, updatedAt: new Date() },
      { new: true }
    );

    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // Log the status update
    const { logAction } = require('../services/loggerService');
    await logAction({
      agentName: 'TaskStatusUpdate',
      action: `📝 Task status updated: "${task.title}" — ${reason ? `Reason: ${reason}` : 'No reason provided'}`,
      status: 'SUCCESS',
      details: { taskId: id, taskTitle: task.title, oldStatus: task.status, newStatus: status }
    });

    res.json({
      success: true,
      message: `Task status updated to ${status}`,
      task
    });
  } catch (err) {
    console.error('Task status update error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── TASK UNASSIGN ──────────────────────────
// PUT /api/tasks/:id/unassign
// Owner can unassign themselves from a task
router.put('/tasks/:id/unassign', async (req, res) => {
  try {
    const { id } = req.params;
    const { ownerEmail, reason } = req.body;

    if (!ownerEmail) {
      return res.status(400).json({ error: 'ownerEmail is required to verify unassignment' });
    }

    // Find task
    const task = await Task.findById(id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // Verify the user trying to unassign is the current owner
    // Check if owner email matches
    const ownerUser = await User.findOne({ email: ownerEmail });
    if (!ownerUser) {
      return res.status(401).json({
        error: 'User not found. Verify your email address.',
        provided: ownerEmail
      });
    }

    // Check if user is the current owner (support both email and name matching)
    const isOwner = task.owner === ownerUser.name || 
                    task.owner === ownerUser.email || 
                    task.ownerEmail === ownerEmail;

    if (!isOwner && task.owner !== 'UNASSIGNED') {
      return res.status(403).json({
        error: 'You can only unassign yourself from a task.',
        currentOwner: task.owner,
        requestedBy: ownerUser.name
      });
    }

    // Store previous owner for audit trail
    const previousOwner = task.owner;

    // Unassign task - set owner to UNASSIGNED
    task.owner = 'UNASSIGNED';
    task.ownerEmail = null;
    task.status = 'PENDING'; // Reset to pending when unassigned
    task.clarificationNeeded = true; // Flag for clarification
    task.updatedAt = new Date();
    
    await task.save();

    // Log the unassignment
    const { logAction } = require('../services/loggerService');
    await logAction({
      agentName: 'TaskUnassign',
      action: `🔓 Task unassigned: "${task.title}" — Unassigned by ${ownerUser.name} ${reason ? `(${reason})` : ''}`,
      status: 'SUCCESS',
      details: {
        taskId: id,
        taskTitle: task.title,
        previousOwner: previousOwner,
        unassignedBy: ownerUser.email,
        reason: reason || 'No reason provided'
      }
    });

    // Optional: Send notification email to notify team/managers
    try {
      const { sendEmail } = require('../services/communicationService');
      await sendEmail({
        to: 'team-lead@enterprise.ai',
        subject: `Task Unassigned: ${task.title}`,
        body: `<p><strong>${ownerUser.name}</strong> has unassigned themselves from the task:</p>
               <p><strong>Task:</strong> ${task.title}</p>
               <p><strong>Priority:</strong> ${task.priority}</p>
               <p><strong>Deadline:</strong> ${task.deadline.toLocaleDateString()}</p>
               <p><strong>Reason:</strong> ${reason || 'Not specified'}</p>
               <p>This task is now unassigned and needs owner clarification.</p>`
      });
    } catch (emailErr) {
      console.warn('Failed to send unassignment notification email:', emailErr.message);
      // Don't fail the unassignment if email fails
    }

    res.json({
      success: true,
      message: `Task "${task.title}" has been unassigned`,
      task: {
        _id: task._id,
        title: task.title,
        owner: task.owner,
        status: task.status,
        clarificationNeeded: task.clarificationNeeded,
        previousOwner: previousOwner,
        unassignedBy: ownerUser.name,
        unassignedAt: new Date().toISOString()
      }
    });
  } catch (err) {
    console.error('Task unassign error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── TASK ASSIGN ────────────────────────────
// PUT /tasks/:id/assign
// Owner assigns an unassigned task to a team member
router.put('/tasks/:id/assign', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { assigneeEmail, assigneeName } = req.body;

    // Validate input
    if (!assigneeEmail && !assigneeName) {
      return res.status(400).json({ error: 'assigneeEmail or assigneeName is required' });
    }

    // Check authorization - only owner/admin can assign
    if (req.user.role !== 'owner' && req.user.role !== 'admin') {
      return res.status(403).json({
        error: 'Only owners or admins can assign tasks',
        yourRole: req.user.role
      });
    }

    // Find the task
    const task = await Task.findById(id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // Check if task is unassigned
    if (task.owner !== 'UNASSIGNED' && task.owner) {
      return res.status(400).json({
        error: 'Task is already assigned',
        currentOwner: task.owner,
        message: 'Can only assign unassigned tasks. Please unassign first if needed.'
      });
    }

    // Find the assignee user
    let assignee = null;
    if (assigneeEmail) {
      assignee = await User.findOne({ email: assigneeEmail });
    } else if (assigneeName) {
      assignee = await User.findOne({ name: assigneeName });
    }

    if (!assignee) {
      return res.status(404).json({
        error: 'Assignee user not found',
        searched: assigneeEmail || assigneeName
      });
    }

    // Check if assignee is in the same department (optional validation)
    const assigner = await User.findOne({ email: req.user.email });
    if (assigner && assignee.department && assigner.department && 
        assignee.department !== assigner.department) {
      // Allow but log a warning
      console.warn(`⚠️ Cross-department assignment: ${assigner.name} (${assigner.department}) → ${assignee.name} (${assignee.department})`);
    }

    // Update task with new owner
    const previousOwner = task.owner;
    task.owner = assignee.name;
    task.ownerEmail = assignee.email;
    task.status = 'PENDING'; // Reset to pending after assignment
    task.clarificationNeeded = false;
    task.assignedAt = new Date();
    task.updatedAt = new Date();

    await task.save();

    // Log the assignment
    const { logAction } = require('../services/loggerService');
    await logAction({
      agentName: 'TaskAssign',
      action: `✅ Task assigned: "${task.title}" → ${assignee.name}`,
      status: 'SUCCESS',
      details: {
        taskId: id,
        taskTitle: task.title,
        previousOwner: previousOwner,
        newOwner: assignee.name,
        newOwnerEmail: assignee.email,
        assignedBy: req.user.email
      }
    });

    // Send notification email to the new assignee
    try {
      const { sendTaskAssignmentEmail } = require('../services/communicationService');
      await sendTaskAssignmentEmail({
        recipientEmail: assignee.email,
        recipientName: assignee.name,
        taskTitle: task.title,
        taskDescription: task.description,
        deadline: task.deadline,
        priority: task.priority,
        assignedBy: assigner?.name || 'System'
      });
    } catch (emailErr) {
      console.warn('⚠️ Failed to send assignment notification email:', emailErr.message);
      // Don't fail the entire operation if email fails
    }

    res.json({
      success: true,
      message: `Task "${task.title}" has been assigned to ${assignee.name}`,
      task: {
        _id: task._id,
        title: task.title,
        owner: task.owner,
        ownerEmail: task.ownerEmail,
        status: task.status,
        assignedAt: task.assignedAt,
        assignedBy: req.user.email
      }
    });
  } catch (err) {
    console.error('Task assign error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── USERS/EMPLOYEES ────────────────────────
// GET /users/employees
// Fetch all employees for assignment
router.get('/users/employees', authMiddleware, async (req, res) => {
  try {
    const { User } = require('../models');
    const users = await User.find(
      { role: { $ne: 'admin' } },
      { _id: 1, name: 1, email: 1, role: 1, department: 1 }
    ).lean();
    
    console.log(`📋 Returning ${users.length} employees to frontend`);
    
    res.json({
      success: true,
      employees: users,
      count: users.length
    });
  } catch (err) {
    console.error('❌ Fetch employees error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// DEBUG: Check all users in database
router.get('/users/debug/all', async (req, res) => {
  try {
    const { User } = require('../models');
    const allUsers = await User.find({}, { name: 1, email: 1, role: 1 }).lean();
    console.log(`🔍 Total users in database: ${allUsers.length}`);
    allUsers.forEach(u => console.log(`   - ${u.name} (${u.role})`));
    res.json({
      success: true,
      totalUsers: allUsers.length,
      users: allUsers
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── TASK COMMENTS ──────────────────────────
// POST /tasks/:id/comment
// Add a comment to a task
router.post('/tasks/:id/comment', authMiddleware, async (req, res) => {
  try {
    const { comment, commentedBy } = req.body;
    
    if (!comment || !commentedBy) {
      return res.status(400).json({ success: false, error: 'Comment and commentedBy are required' });
    }

    const task = await Task.findByIdAndUpdate(
      req.params.id,
      {
        $push: {
          comments: {
            comment: comment,
            commentedBy: commentedBy,
            commentedAt: new Date()
          }
        }
      },
      { new: true }
    );

    if (!task) {
      return res.status(404).json({ success: false, error: 'Task not found' });
    }

    res.json({
      success: true,
      message: 'Comment added successfully',
      task: {
        _id: task._id,
        title: task.title,
        comments: task.comments
      }
    });
  } catch (err) {
    console.error('Comment error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── FILE UPLOADS ────────────────────────────
// POST /tasks/upload-completion
// Upload completion files for finished tasks
router.post('/tasks/upload-completion', authMiddleware, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file provided' });
    }

    const { taskId, uploadedBy, taskTitle } = req.body;
    
    if (!taskId) {
      // Clean up uploaded file
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({ success: false, error: 'Task ID is required' });
    }

    console.log(`File upload attempt: taskId=${taskId}, fileName=${req.file.originalname}, size=${req.file.size}`);

    // Update task to reflect file upload
    const task = await Task.findByIdAndUpdate(
      taskId,
      {
        completionFile: {
          fileName: req.file.originalname,
          filePath: req.file.path,
          uploadedBy,
          uploadedAt: new Date(),
          fileSize: req.file.size
        },
        completedAt: new Date()
      },
      { new: true }
    );

    if (!task) {
      // Clean up uploaded file if task not found
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(404).json({ success: false, error: `Task not found: ${taskId}` });
    }

    console.log(`File uploaded successfully: ${req.file.originalname} for task ${taskId}`);

    res.json({
      success: true,
      message: `File "${req.file.originalname}" uploaded successfully for task "${taskTitle}"`,
      task: {
        _id: task._id,
        title: task.title,
        completionFile: task.completionFile
      },
      file: {
        name: req.file.originalname,
        size: req.file.size,
        path: req.file.path
      }
    });
  } catch (err) {
    console.error('File upload error:', err);
    // Clean up uploaded file on error
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /tasks/download/:taskId
// Open/view completion file for a task
router.get('/tasks/download/:taskId', async (req, res) => {
  try {
    // Get token from query parameter or Authorization header
    let token = req.query.token;
    if (!token && req.headers.authorization) {
      token = req.headers.authorization.startsWith('Bearer ') 
        ? req.headers.authorization.slice(7) 
        : req.headers.authorization;
    }

    // Verify token if provided
    if (token) {
      const { verifyToken } = require('../services/authService');
      const result = verifyToken(token);
      if (!result.success) {
        return res.status(401).json({ error: 'Unauthorized - Invalid token' });
      }
    } else {
      return res.status(401).json({ error: 'Unauthorized - No token provided' });
    }

    const task = await Task.findById(req.params.taskId);
    
    if (!task || !task.completionFile) {
      return res.status(404).json({ error: 'File not found' });
    }

    const filePath = task.completionFile.filePath;
    const fileName = task.completionFile.fileName;
    
    // Check if file exists
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File not found on disk' });
    }

    // Determine MIME type based on file extension
    const ext = path.extname(fileName).toLowerCase();
    let mimeType = 'application/octet-stream';
    
    if (ext === '.pdf') mimeType = 'application/pdf';
    else if (['.jpg', '.jpeg'].includes(ext)) mimeType = 'image/jpeg';
    else if (ext === '.png') mimeType = 'image/png';
    else if (ext === '.gif') mimeType = 'image/gif';
    else if (ext === '.txt') mimeType = 'text/plain';
    else if (['.doc', '.docx'].includes(ext)) mimeType = 'application/msword';
    else if (ext === '.xlsx') mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    else if (ext === '.pptx') mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

    // Set headers to display inline instead of downloading
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    
    // Send file
    res.sendFile(filePath);
  } catch (err) {
    console.error('File open error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── SKILLS MANAGEMENT ENDPOINTS ───────────
router.use('/skills', skillsRoutes);

// ── PROJECTS MANAGEMENT ENDPOINTS ──────────
router.use('/projects', projectsRoutes);

// ── SEED DATA ENDPOINT (For Development) ───────────
// POST /api/seed/employees — Create test user/manager data
router.post('/seed/employees', async (req, res) => {
  try {
    // Check if users already exist (excluding system users)
    const existingCount = await User.countDocuments({ role: { $nin: ['admin', 'owner'] } });
    if (existingCount > 0) {
      return res.json({
        message: `Database already has ${existingCount} employees. Skipping seed.`,
        employees: existingCount
      });
    }

    // Create test users with skills and project management fields
    const testUsers = [
      {
        name: 'Alice Johnson',
        email: 'alice.johnson@company.com',
        role: 'Manager',
        department: 'Engineering',
        isOnboarded: true,
        onboardingStep: 6,
        skills: {
          primary: ['Project Management', 'Leadership', 'Agile'],
          secondary: ['Analysis', 'Strategy'],
          expertise: 'Senior'
        },
        assignedProjects: [],
        maxCapacity: 5,
        isAvailable: true
      },
      {
        name: 'Bob Smith',
        email: 'bob.smith@company.com',
        role: 'Manager',
        department: 'Engineering',
        isOnboarded: true,
        onboardingStep: 6,
        skills: {
          primary: ['Team Leadership', 'Scrum', 'Backend'],
          secondary: ['DevOps', 'Architecture'],
          expertise: 'Senior'
        },
        assignedProjects: [],
        maxCapacity: 5,
        isAvailable: true
      },
      {
        name: 'Carol Davis',
        email: 'carol.davis@company.com',
        role: 'Backend Developer',
        department: 'Engineering',
        isOnboarded: true,
        onboardingStep: 6,
        skills: {
          primary: ['Node.js', 'MongoDB', 'Express'],
          secondary: ['Docker', 'AWS'],
          expertise: 'Senior'
        },
        assignedProjects: [],
        maxCapacity: 5,
        isAvailable: true
      },
      {
        name: 'David Lee',
        email: 'david.lee@company.com',
        role: 'Frontend Developer',
        department: 'Engineering',
        isOnboarded: true,
        onboardingStep: 6,
        skills: {
          primary: ['React', 'TypeScript', 'CSS'],
          secondary: ['Vue.js', 'Testing'],
          expertise: 'Mid'
        },
        assignedProjects: [],
        maxCapacity: 5,
        isAvailable: true
      },
      {
        name: 'Eve Wilson',
        email: 'eve.wilson@company.com',
        role: 'Product Manager',
        department: 'Product',
        isOnboarded: true,
        onboardingStep: 6,
        skills: {
          primary: ['Product Strategy', 'User Research', 'Analytics'],
          secondary: ['Design', 'Development'],
          expertise: 'Senior'
        },
        assignedProjects: [],
        maxCapacity: 3,
        isAvailable: true
      }
    ];

    // Insert all test users
    const created = await User.insertMany(testUsers);

    res.status(201).json({
      success: true,
      message: `Created ${created.length} test users`,
      employees: created
    });
  } catch (err) {
    console.error('Error seeding users:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── EMPLOYEE MANAGEMENT ENDPOINTS ──────────
// GET /api/employees - Get list of all employees
router.get('/employees', authMiddleware, async (req, res) => {
  try {
    const users = await User.find(
      { role: { $ne: 'admin' } },
      { _id: 1, name: 1, email: 1, role: 1, department: 1, skills: 1 }
    ).lean();
    
    res.json({
      success: true,
      employees: users,
      count: users.length
    });
  } catch (err) {
    console.error('Error fetching employees:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── CERTIFICATIONS ENDPOINTS ───────────────
// GET /api/certifications - Get all available certifications
router.get('/certifications', async (req, res) => {
  try {
    // Predefined list of available certifications
    const availableCertifications = [
      {
        id: 1,
        name: 'AWS Solutions Architect',
        issuer: 'Amazon Web Services',
        expiryDate: '2026-12-31'
      },
      {
        id: 2,
        name: 'AWS Developer Associate',
        issuer: 'Amazon Web Services',
        expiryDate: '2025-10-15'
      },
      {
        id: 3,
        name: 'Azure Fundamentals',
        issuer: 'Microsoft',
        expiryDate: '2027-06-30'
      },
      {
        id: 4,
        name: 'Certified Kubernetes Administrator',
        issuer: 'Cloud Native Computing Foundation',
        expiryDate: '2025-09-14'
      },
      {
        id: 5,
        name: 'Google Cloud Associate',
        issuer: 'Google Cloud',
        expiryDate: '2026-03-20'
      },
      {
        id: 6,
        name: 'Certified Scrum Master',
        issuer: 'Scrum Alliance',
        expiryDate: '2025-11-10'
      },
      {
        id: 7,
        name: 'Project Management Professional',
        issuer: 'Project Management Institute',
        expiryDate: '2026-05-22'
      },
      {
        id: 8,
        name: 'Six Sigma Green Belt',
        issuer: 'IASSC',
        expiryDate: '2026-08-05'
      },
      {
        id: 9,
        name: 'ISO 27001 Security Auditor',
        issuer: 'International Organization for Standardization',
        expiryDate: '2027-01-12'
      },
      {
        id: 10,
        name: 'React Advanced Developer',
        issuer: 'Udacity',
        expiryDate: null
      }
    ];

    res.json({
      success: true,
      certifications: availableCertifications
    });
  } catch (err) {
    console.error('Error fetching certifications:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/employees/:id/certifications - Add certification to employee
router.post('/employees/:id/certifications', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, issuer, earnedDate, expiryDate } = req.body;

    // Find employee
    const employee = await User.findById(id);
    if (!employee) {
      return res.status(404).json({ success: false, error: 'Employee not found' });
    }

    // Add certification to employee
    if (!employee.certifications) {
      employee.certifications = [];
    }

    employee.certifications.push({
      name,
      issuer,
      earnedDate: new Date(earnedDate),
      expiryDate: expiryDate ? new Date(expiryDate) : null
    });

    await employee.save();

    res.json({
      success: true,
      message: 'Certification added successfully',
      employee
    });
  } catch (err) {
    console.error('Error adding certification:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
