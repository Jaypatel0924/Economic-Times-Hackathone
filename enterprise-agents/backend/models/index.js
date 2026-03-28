// ============================================
// models/index.js - MongoDB Schemas
// ============================================
const mongoose = require('mongoose');

// ── UNIFIED USER MODEL ──────────────────────
// Merged User + Employee schemas
// Handles both authentication and project/task management
const userSchema = new mongoose.Schema({
  // ── AUTHENTICATION & ONBOARDING ──
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String }, // for authentication (optional if using external auth)
  role: { type: String, default: 'employee' }, // admin, manager, employee, owner, + specific roles
  department: { type: String, default: 'General' },
  buddy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // onboarding buddy
  isOnboarded: { type: Boolean, default: false },
  onboardingStep: { type: Number, default: 0 }, // tracks onboarding progress
  
  // ── SKILLS & EXPERTISE ──
  skills: {
    primary: [String], // e.g., ['React', 'TypeScript', 'Node.js']
    secondary: [String], // e.g., ['Docker', 'AWS']
    expertise: {
      type: String,
      enum: ['Junior', 'Mid', 'Senior', 'Lead'],
      default: 'Mid'
    }
  },
  
  // ── PROJECT ASSIGNMENT ──
  assignedProjects: [{
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
    projectName: String,
    role: String, // role within the project
    startDate: Date,
    endDate: Date,
    isActive: { type: Boolean, default: true }
  }],
  
  // ── WORKLOAD MANAGEMENT ──
  currentWorkload: {
    activeTasks: { type: Number, default: 0 }, // actively working on
    assignedTasks: { type: Number, default: 0 }, // total assigned (including pending)
    completedThisMonth: { type: Number, default: 0 }
  },
  
  // ── CAPACITY SETTINGS ──
  maxCapacity: { type: Number, default: 5 }, // max simultaneous tasks
  maxTasksPerMonth: { type: Number, default: 20 },
  workHoursPerWeek: { type: Number, default: 40 },
  
  // ── AVAILABILITY ──
  isAvailable: { type: Boolean, default: true },
  unavailableUntil: { type: Date }, // if on leave, etc
  
  // ── PERFORMANCE METRICS ──
  performanceMetrics: {
    avgCompletionTime: { type: Number }, // days
    onTimeCompletionRate: { type: Number, default: 0 }, // percentage
    qualityScore: { type: Number, default: 0, min: 0, max: 100 },
    tasksCompleted: { type: Number, default: 0 }
  },
  
  // ── MANAGER REFERENCE ──
  managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  
  // ── TIMESTAMPS ──
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

// ── PROJECT MODEL ───────────────────────────
// Teams, tasks, and project-specific settings
const projectSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  description: { type: String },
  status: {
    type: String,
    enum: ['Planning', 'Active', 'On Hold', 'Completed', 'Archived'],
    default: 'Active'
  },
  
  // Team composition
  teamMembers: [{
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    employeeName: String,
    role: String, // e.g., 'Lead Developer', 'QA', 'Backend'
    joinedDate: { type: Date, default: Date.now },
    isActive: { type: Boolean, default: true }
  }],
  
  // Project lead/manager
  projectLead: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  
  // Task tracking
  totalTasks: { type: Number, default: 0 },
  completedTasks: { type: Number, default: 0 },
  pendingTasks: { type: Number, default: 0 },
  
  // Assignment rules
  assignmentRules: {
    requireExactSkillMatch: { type: Boolean, default: false },
    prioritizeTeamMembers: { type: Boolean, default: true },
    allowCrossProjectAssignment: { type: Boolean, default: false },
    assignmentWeighting: {
      skillMatch: { type: Number, default: 0.4 },
      workload: { type: Number, default: 0.35 },
      availability: { type: Number, default: 0.15 },
      experience: { type: Number, default: 0.1 }
    }
  },
  
  startDate: { type: Date },
  endDate: { type: Date },
  
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

// ── TASK MODEL ──────────────────────────────
const taskSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String },
  owner: { type: String, default: 'UNASSIGNED' }, // name or "UNASSIGNED"
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // reference to User
  ownerEmail: { type: String },
  priority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], default: 'MEDIUM' },
  status: {
    type: String,
    enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'ESCALATED', 'REASSIGNED', 'UNASSIGNED'],
    default: 'PENDING'
  },
  deadline: { type: Date },
  source: { type: String, enum: ['meeting', 'onboarding', 'manual'], default: 'manual' },
  meetingId: { type: String }, // links back to the meeting ID
  meetingTitle: { type: String }, // meeting title for organization
  meetingDateTime: { type: Date }, // when the meeting occurred
  meetingFolder: { type: String }, // formatted folder name: "YYYY-MM-DD HH:mm - Meeting Title"
  slaBreached: { type: Boolean, default: false },
  reassignedTo: { type: String }, // if SLA agent reassigned
  reassignedToId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // User reference
  clarificationNeeded: { type: Boolean, default: false },
  clarificationQuestion: { type: String },
  
  // SMART ASSIGNMENT FIELDS
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' }, // which project this task belongs to
  projectName: { type: String }, // denormalized for easier queries
  requiredSkills: [String], // e.g., ['React', 'TypeScript']
  requiredRole: [String], // e.g., ['Frontend Developer', 'Senior Engineer']
  assignmentReasoning: {
    assignedBy: String, // 'OrchestratorAgent', 'SLAAgent', 'Manual'
    recommendedAssignee: String,
    assignmentScore: { type: Number, min: 0, max: 100 }, // confidence score
    scoreBreakdown: {
      skillMatchScore: { type: Number, default: 0 },
      workloadScore: { type: Number, default: 0 },
      availabilityScore: { type: Number, default: 0 },
      experienceScore: { type: Number, default: 0 }
    },
    reasoning: String, // "Assigned to Bob because he has React expertise, lowest current workload (2 tasks), and is part of Project X"
    alternativesConsidered: [{
      employeeName: String,
      score: Number,
      reason: String
    }],
    assignedAt: { type: Date },
    assignmentAttempts: { type: Number, default: 1 }
  },
  
  completionFile: {
    fileName: { type: String },
    filePath: { type: String },
    uploadedBy: { type: String },
    uploadedAt: { type: Date },
    fileSize: { type: Number }
  },
  comments: [
    {
      comment: { type: String },
      commentedBy: { type: String },
      commentedAt: { type: Date, default: Date.now }
    }
  ],
  completedAt: { type: Date },
  overdueEmailSent: { type: Boolean, default: false }, // Track if overdue email has been sent
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

// ── MEETING MODEL ───────────────────────────
// Organizes tasks by meeting
const meetingSchema = new mongoose.Schema({
  meetingId: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  description: { type: String },
  datetime: { type: Date, required: true },
  duration: { type: Number, default: 60 }, // in minutes
  location: { type: String }, // physical or virtual meeting location
  organizer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  attendees: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: String,
    email: String,
    status: { type: String, enum: ['invited', 'accepted', 'declined', 'tentative'], default: 'invited' }
  }],
  status: { type: String, enum: ['scheduled', 'in-progress', 'completed', 'cancelled'], default: 'scheduled' },
  folderName: { type: String }, // formatted: "YYYY-MM-DD HH:mm - title"
  transcript: { type: String },
  taskCount: { type: Number, default: 0 },
  completedCount: { type: Number, default: 0 },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

// Auto-update updatedAt on save
taskSchema.pre('save', function (next) {
  this.updatedAt = new Date();
  next();
});

// ── LOG MODEL ────────────────────────────────
// Tracks every agent action for the dashboard
const logSchema = new mongoose.Schema({
  agentName: {
    type: String,
    enum: ['MeetingAgent', 'OnboardingAgent', 'SLAAgent', 'ErrorHandlingAgent', 'OrchestratorAgent', 'TaskStatusUpdate', 'TaskUnassign'],
    required: true
  },
  action: { type: String, required: true },   // e.g. "Extracted 3 tasks from transcript"
  status: { type: String, enum: ['SUCCESS', 'FAILURE', 'RETRY', 'ESCALATED', 'INFO'], default: 'INFO' },
  details: { type: mongoose.Schema.Types.Mixed }, // any extra JSON payload
  workflowId: { type: String },  // groups logs by a single run
  step: { type: Number, default: 0 }, // step number in orchestrator flow
  timestamp: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);
const Task = mongoose.model('Task', taskSchema);
const Meeting = mongoose.model('Meeting', meetingSchema);
const Log  = mongoose.model('Log', logSchema);
const Project = mongoose.model('Project', projectSchema);

// ── WORKFLOW CONTEXT MODEL ──────────────────
// Stores workflow execution history and context
const workflowContextSchema = new mongoose.Schema({
  workflowId: { type: String, required: true, unique: true },
  orchestratorId: { type: String },
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date },
  status: { type: String, enum: ['IN_PROGRESS', 'COMPLETED', 'FAILED', 'ESCALATED'], default: 'IN_PROGRESS' },
  
  // Shared context between agents
  context: {
    inputSource: { type: String },
    transcript: { type: String },
    extractedData: { type: mongoose.Schema.Types.Mixed },
    taskIds: [{ type: String }],
    decisions: [{ 
      step: String,
      agent: String,
      decision: String,
      reasoning: String,
      timestamp: Date
    }],
    failures: [{ 
      step: String,
      agent: String,
      error: String,
      retryCount: { type: Number, default: 0 },
      timestamp: Date
    }]
  },
  
  metrics: {
    tasksCreated: { type: Number, default: 0 },
    tasksAssigned: { type: Number, default: 0 },
    tasksEscalated: { type: Number, default: 0 },
    errorsEncountered: { type: Number, default: 0 },
    executionTimeMs: { type: Number }
  },
  
  createdAt: { type: Date, default: Date.now }
});

// ── AGENT DECISION HISTORY MODEL ────────────
const agentDecisionSchema = new mongoose.Schema({
  agentName: { type: String, required: true },
  decision: { type: String, required: true },
  reasoning: { type: String },
  outcome: { type: String, enum: ['SUCCESS', 'FAILED', 'PENDING'] },
  taskIds: [String],
  workflowId: { type: String },
  timestamp: { type: Date, default: Date.now }
});

// ── AGENT MESSAGE QUEUE MODEL ──────────────
const agentMessageSchema = new mongoose.Schema({
  messageId: { type: String, required: true, unique: true },
  fromAgent: { type: String, required: true },
  toAgent: { type: String, required: true },
  messageType: { type: String, enum: ['REQUEST', 'RESPONSE', 'ALERT', 'QUERY'], default: 'REQUEST' },
  payload: { type: mongoose.Schema.Types.Mixed, required: true },
  status: { type: String, enum: ['SENT', 'RECEIVED', 'PROCESSED', 'FAILED'], default: 'SENT' },
  workflowId: { type: String },
  createdAt: { type: Date, default: Date.now, index: { expireAfterSeconds: 86400 } }
});

const WorkflowContext = mongoose.model('WorkflowContext', workflowContextSchema);
const AgentDecision = mongoose.model('AgentDecision', agentDecisionSchema);
const AgentMessage = mongoose.model('AgentMessage', agentMessageSchema);

module.exports = {
  User,
  Task,
  Meeting,
  Log,
  Project,
  WorkflowContext,
  AgentDecision,
  AgentMessage
};
