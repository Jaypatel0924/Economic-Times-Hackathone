/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ENTERPRISE PROJECT HIERARCHY SYSTEM - SCHEMA DEFINITIONS
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * System Architecture:
 * Admin → Owner → Manager → Employees → Tasks
 * 
 * This file defines MongoDB schemas for hierarchical project management
 * with complete audit trails and AI-based assignment logic.
 */

const mongoose = require('mongoose');

/**
 * ╔═══════════════════════════════════════════════════════════════════════╗
 * ║                   ENHANCED USER MODEL WITH HIERARCHY                  ║
 * ╚═══════════════════════════════════════════════════════════════════════╝
 */

const userHierarchySchema = new mongoose.Schema({
  // Basic info
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String },

  // Role in the system (hierarchical)
  role: {
    type: String,
    enum: ['Admin', 'Owner', 'Manager', 'Employee', 'Viewer'],
    required: true,
    default: 'Employee'
  },

  // Hierarchical relationships
  hierarchy: {
    // If role is Manager, Owner, or Admin
    managesProjects: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Project' }],
    // If role is Manager, employees managed
    managesEmployees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // If role is not Admin/Owner, who is their manager?
    manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    // If role is not Admin, who is the owner of their projects?
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },

  // Skills and experience
  skills: {
    primary: [String],
    secondary: [String],
    expertise: {
      type: String,
      enum: ['Junior', 'Mid', 'Senior', 'Lead'],
      default: 'Mid'
    },
    yearsOfExperience: { type: Number, default: 0 }
  },

  // Capacity and availability
  capacity: {
    maxProjects: { type: Number, default: 5 },
    maxTasksPerMonth: { type: Number, default: 30 },
    currentProjects: { type: Number, default: 0 },
    currentTasks: { type: Number, default: 0 },
    hoursPerWeek: { type: Number, default: 40 }
  },

  // Availability
  isAvailable: { type: Boolean, default: true },
  onLeaveUntil: { type: Date },

  // Department and location
  department: { type: String },
  location: { type: String },

  // Performance metrics (for assignment scoring)
  performanceMetrics: {
    projectsCompleted: { type: Number, default: 0 },
    tasksCompleted: { type: Number, default: 0 },
    onTimeCompletionRate: { type: Number, default: 100 }, // percentage
    qualityScore: { type: Number, default: 85, min: 0, max: 100 },
    managementScore: { type: Number, default: 85, min: 0, max: 100 } // for managers
  },

  // Timestamps
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

/**
 * ╔═══════════════════════════════════════════════════════════════════════╗
 * ║                     HIERARCHICAL PROJECT MODEL                        ║
 * ╚═══════════════════════════════════════════════════════════════════════╝
 */

const projectHierarchySchema = new mongoose.Schema({
  // Project basic info
  name: { type: String, required: true, unique: true },
  description: { type: String },
  
  // Project hierarchy
  hierarchy: {
    // Created by (Admin or Owner)
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Project owner (usually client or executive)
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Assigned manager (auto-assigned by AI)
    manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    // Manager assignment details
    managerAssignmentDetails: {
      assignedAt: { type: Date },
      assignmentScore: { type: Number, min: 0, max: 100 },
      reasoning: String,
      alternatives: [{ 
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        name: String,
        score: Number,
        reason: String
      }]
    }
  },

  // Project requirements and scope
  requirements: {
    requiredSkills: [String], // e.g., ['Node.js', 'React', 'MongoDB']
    requiredRoles: [String], // e.g., ['Backend Developer', 'Frontend Developer']
    estimatedTeamSize: { type: Number, default: 5 },
    minExperienceLevel: {
      type: String,
      enum: ['Junior', 'Mid', 'Senior', 'Lead'],
      default: 'Mid'
    }
  },

  // Team composition
  team: {
    totalMembers: { type: Number, default: 0 },
    members: [{
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      name: String,
      email: String,
      role: String, // e.g., 'Lead Backend', 'Frontend Developer'
      skillsUsed: [String],
      assignedTasks: { type: Number, default: 0 },
      joinedDate: { type: Date, default: Date.now },
      isActive: { type: Boolean, default: true }
    }]
  },

  // Timeline
  timeline: {
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    actualStartDate: { type: Date },
    actualEndDate: { type: Date }
  },

  // Status and progress
  status: {
    type: String,
    enum: ['Planning', 'Active', 'On Hold', 'Completed', 'Cancelled'],
    default: 'Planning'
  },

  progress: {
    totalTasks: { type: Number, default: 0 },
    completedTasks: { type: Number, default: 0 },
    inProgressTasks: { type: Number, default: 0 },
    pendingTasks: { type: Number, default: 0 },
    percentComplete: { type: Number, default: 0, min: 0, max: 100 }
  },

  // Configuration
  config: {
    autoAssignTasks: { type: Boolean, default: true },
    requireManagerApproval: { type: Boolean, default: true },
    enableAuditLog: { type: Boolean, default: true },
    skillMatchThreshold: { type: Number, default: 0.6 }, // 60% match minimum
    workloadBalancing: { type: Boolean, default: true }
  },

  // Budget and resources
  budget: {
    allocated: { type: Number },
    spent: { type: Number, default: 0 },
    currency: { type: String, default: 'USD' }
  },

  // Metadata
  tags: [String],
  priority: {
    type: String,
    enum: ['Low', 'Medium', 'High', 'Critical'],
    default: 'Medium'
  },

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

/**
 * ╔═══════════════════════════════════════════════════════════════════════╗
 * ║                    TEAM ASSIGNMENT MODEL                              ║
 * ╚═══════════════════════════════════════════════════════════════════════╝
 */

const teamAssignmentSchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  projectName: String,

  // Employee being assigned
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  employeeName: String,
  employeeEmail: String,
  assignedRole: String, // Role in this specific project

  // Assignment details
  assignmentDate: { type: Date, default: Date.now },
  startDate: { type: Date },
  endDate: { type: Date },
  allocationPercentage: { type: Number, default: 100 }, // % of time on this project

  // Assignment reasoning (for audit trail)
  assignmentReasoning: {
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reason: String,
    skillMatch: { type: Number, min: 0, max: 100 },
    workloadScore: { type: Number, min: 0, max: 100 },
    overallScore: { type: Number, min: 0, max: 100 },
    alternatives: [{ 
      employeeId: mongoose.Schema.Types.ObjectId,
      name: String,
      score: Number,
      reason: String
    }],
    methodology: String // 'auto', 'manager_override', 'manual'
  },

  // Status
  status: {
    type: String,
    enum: ['Proposed', 'Accepted', 'Active', 'Completed', 'Rejected'],
    default: 'Proposed'
  },

  // Performance on this project
  performance: {
    tasksCompleted: { type: Number, default: 0 },
    tasksInProgress: { type: Number, default: 0 },
    tasksOverdue: { type: Number, default: 0 },
    qualityRating: { type: Number, min: 0, max: 100 },
    feedback: String
  },

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

/**
 * ╔═══════════════════════════════════════════════════════════════════════╗
 * ║                    ENHANCED TASK MODEL                                ║
 * ╚═══════════════════════════════════════════════════════════════════════╝
 */

const taskHierarchySchema = new mongoose.Schema({
  // Task identification
  title: { type: String, required: true },
  description: { type: String },
  
  // Hierarchical relationship
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  projectName: String,
  
  // Task ownership and assignment
  ownership: {
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    assignedToName: String,
    assignedToEmail: String,
    manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // Project manager
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },

  // Task requirements
  requirements: {
    requiredSkills: [String],
    requiredRoles: [String],
    estimatedHours: { type: Number },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Medium'
    }
  },

  // Timeline
  deadline: { type: Date },
  deadlineType: {
    type: String,
    enum: ['Fixed', 'Flexible', 'ASAP'],
    default: 'Flexible'
  },
  createdAt: { type: Date, default: Date.now },
  startedAt: { type: Date },
  completedAt: { type: Date },
  dueDate: { type: Date },

  // Status
  status: {
    type: String,
    enum: ['Unassigned', 'Assigned', 'In Progress', 'Review', 'Completed', 'Blocked', 'Cancelled'],
    default: 'Unassigned'
  },

  // Assignment reasoning (for audit trail)
  assignmentReasoning: {
    assignmentDate: { type: Date },
    assignmentScore: { type: Number, min: 0, max: 100 },
    scoreBreakdown: {
      skillMatch: { type: Number, min: 0, max: 100 },
      workloadScore: { type: Number, min: 0, max: 100 },
      availabilityScore: { type: Number, min: 0, max: 100 },
      experienceScore: { type: Number, min: 0, max: 100 }
    },
    reasoning: String,
    alternatives: [{ 
      employeeName: String,
      employeeId: mongoose.Schema.Types.ObjectId,
      score: Number,
      reason: String
    }],
    assignmentMethod: {
      type: String,
      enum: ['AI_Auto', 'Manager_Auto', 'Manager_Override', 'Manual'],
      default: 'AI_Auto'
    }
  },

  // Blockers and dependencies
  blockedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],
  blocks: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Task' }],

  // Tracking
  estimatedHours: { type: Number },
  actualHours: { type: Number },
  hoursLogged: { type: Number, default: 0 },

  // Metadata
  tags: [String],
  source: {
    type: String,
    enum: ['Meeting', 'manual', 'api', 'migration'],
    default: 'manual'
  },
  sourceReference: String, // meeting ID, etc.

  // Comments and history
  comments: [{
    commentedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    commentedByName: String,
    comment: String,
    commentedAt: { type: Date, default: Date.now }
  }],

  updatedAt: { type: Date, default: Date.now }
});

/**
 * ╔═══════════════════════════════════════════════════════════════════════╗
 * ║                    AUDIT LOG MODEL                                    ║
 * ╚═══════════════════════════════════════════════════════════════════════╝
 */

const auditLogSchema = new mongoose.Schema({
  // What happened
  action: {
    type: String,
    enum: [
      'PROJECT_CREATED',
      'MANAGER_ASSIGNED',
      'TEAM_MEMBER_ADDED',
      'TEAM_MEMBER_REMOVED',
      'TASK_CREATED',
      'TASK_ASSIGNED',
      'TASK_REASSIGNED',
      'TASK_COMPLETED',
      'PROJECT_STATUS_CHANGED',
      'MANAGER_OVERRIDE',
      'APPROVAL_GRANTED',
      'APPROVAL_DENIED'
    ],
    required: true
  },

  // Who did it
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  performedByName: String,
  performedByRole: String,

  // What entity
  entityType: {
    type: String,
    enum: ['Project', 'Manager', 'TeamMember', 'Task', 'Assignment'],
    required: true
  },
  entityId: mongoose.Schema.Types.ObjectId,
  entityName: String,

  // Context
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  projectName: String,
  taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  userName: String,

  // Details
  details: {
    before: mongoose.Schema.Types.Mixed,
    after: mongoose.Schema.Types.Mixed,
    reason: String,
    score: Number,
    reasoning: String,
    alternatives: [{ 
      name: String,
      score: Number
    }]
  },

  // IP and device info (optional security tracking)
  ipAddress: String,
  userAgent: String,

  // Timestamp
  timestamp: { type: Date, default: Date.now },
  
  // Compliance
  complianceFlag: { type: Boolean, default: false },
  complianceReason: String
});

/**
 * ╔═══════════════════════════════════════════════════════════════════════╗
 * ║                    MODELS AND EXPORTS                                 ║
 * ╚═══════════════════════════════════════════════════════════════════════╝
 */

// Create models
const UserHierarchy = mongoose.model('UserHierarchy', userHierarchySchema);
const ProjectHierarchy = mongoose.model('ProjectHierarchy', projectHierarchySchema);
const TeamAssignment = mongoose.model('TeamAssignment', teamAssignmentSchema);
const TaskHierarchy = mongoose.model('TaskHierarchy', taskHierarchySchema);
const AuditLog = mongoose.model('AuditLog', auditLogSchema);

// Export all models
module.exports = {
  UserHierarchy,
  ProjectHierarchy,
  TeamAssignment,
  TaskHierarchy,
  AuditLog,
  
  // Export schemas for reference or extensions
  schemas: {
    userHierarchySchema,
    projectHierarchySchema,
    teamAssignmentSchema,
    taskHierarchySchema,
    auditLogSchema
  }
};

/**
 * ═══════════════════════════════════════════════════════════════════════
 * HIERARCHY REFERENCE
 * ═══════════════════════════════════════════════════════════════════════
 * 
 * Admin/Owner creates Project
 *   ↓
 * System assigns Manager (AI-based on skills + experience + workload)
 *   ↓
 * Manager selects or system suggests Team Members
 *   ↓
 * Meeting transcript extracted into Tasks
 *   ↓
 * System auto-assigns tasks (AI-based) or Manager assigns
 *   ↓
 * All assignments logged with reasoning in AuditLog
 * 
 * Each level in hierarchy:
 * - Has different permissions
 * - Tracks relationships to other entities
 * - Records assignment reasoning
 * - Maintains performance metrics
 * 
 * ═══════════════════════════════════════════════════════════════════════
 */
