/**
 * ═══════════════════════════════════════════════════════════════════════════
 * HIERARCHICAL PROJECT MANAGEMENT API ROUTES
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Express.js API for:
 * - Creating projects
 * - Assigning managers (AI-based)
 * - Managing team composition
 * - Creating tasks
 * - Assigning tasks (AI-based + manual)
 * - Querying hierarchy and audit trails
 */

const express = require('express');
const router = express.Router();
const { ManagerAssignmentEngine, TeamCompositionEngine } = require('../services/managerAssignmentEngine');
const HierarchicalTaskAssignment = require('../services/hierarchicalTaskAssignment');
const { ProjectHierarchy, UserHierarchy, TaskHierarchy, AuditLog } = require('../models/projectHierarchyModels');

// Initialize engines
const managerEngine = new ManagerAssignmentEngine();
const teamEngine = new TeamCompositionEngine();
const taskEngine = new HierarchicalTaskAssignment();

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PROJECT MANAGEMENT ENDPOINTS
 * ═══════════════════════════════════════════════════════════════════════════
 */

/**
 * POST /api/projects
 * Create a new project with admin and owner
 *
 * BODY:
 * {
 *   name: "Project Name",
 *   description: "Project description",
 *   adminId: "admin_user_id",
 *   ownerId: "owner_user_id",
 *   requiredSkills: ["Skill1", "Skill2"],
 *   minExperienceLevel: "Senior", // Junior, Mid, Senior, Lead
 *   timeline: {
 *     startDate: "2024-01-01",
 *     endDate: "2024-06-01"
 *   }
 * }
 */
router.post('/projects', async (req, res) => {
  try {
    console.log('📝 Creating project:', req.body.name);

    const { name, description, adminId, ownerId, requiredSkills, minExperienceLevel, timeline } = req.body;

    // Validate admin and owner exist
    const admin = await UserHierarchy.findById(adminId);
    const owner = await UserHierarchy.findById(ownerId);

    if (!admin || admin.role !== 'Admin') {
      return res.status(400).json({ error: 'Invalid admin ID' });
    }

    if (!owner || owner.role !== 'Owner') {
      return res.status(400).json({ error: 'Invalid owner ID' });
    }

    // Create project
    const project = new ProjectHierarchy({
      name,
      description,
      hierarchy: {
        admin: adminId,
        owner: ownerId
      },
      requirements: {
        requiredSkills: requiredSkills || [],
        minExperienceLevel: minExperienceLevel || 'Mid'
      },
      timeline: {
        startDate: timeline?.startDate || new Date(),
        endDate: timeline?.endDate
      },
      status: 'created',
      progress: 0
    });

    await project.save();

    // Log in audit
    await AuditLog.create({
      action: 'PROJECT_CREATED',
      performedBy: adminId,
      performedByName: admin.name,
      performedByRole: 'Admin',
      entityType: 'Project',
      entityId: project._id,
      entityName: name,
      details: {
        owner: owner.name,
        requiredSkills,
        minExperienceLevel
      },
      timestamp: new Date()
    });

    console.log('✅ Project created:', project._id);

    res.json({
      success: true,
      projectId: project._id,
      name: project.name,
      message: 'Project created. Next: Assign manager using /api/projects/:id/assign-manager'
    });

  } catch (error) {
    console.error('❌ Project creation error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/projects/:id/assign-manager
 * Assign best manager to project (AI-based)
 *
 * BODY:
 * {
 *   adminId: "admin_user_id",
 *   preferredManagerId: "optional_manager_id" // For manual override
 * }
 */
router.post('/projects/:id/assign-manager', async (req, res) => {
  try {
    const projectId = req.params.id;
    const { adminId, preferredManagerId } = req.body;

    const project = await ProjectHierarchy.findById(projectId);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    let result;

    if (preferredManagerId) {
      // Manual assignment
      const manager = await UserHierarchy.findById(preferredManagerId);
      if (!manager || manager.role !== 'Manager') {
        return res.status(400).json({ error: 'Invalid manager ID' });
      }

      result = {
        success: true,
        manager: {
          _id: manager._id,
          name: manager.name,
          expertise: manager.skills.expertise
        },
        message: 'Manager assigned (manual override)'
      };

      await ProjectHierarchy.findByIdAndUpdate(projectId, {
        'hierarchy.manager': preferredManagerId,
        'hierarchy.managerAssignmentDetails.assignedAt': new Date()
      });

    } else {
      // AI-based assignment
      result = await managerEngine.assignManagerToProject(projectId, adminId);
    }

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json({
      ...result,
      message: 'Manager assigned. Next: Add team members using /api/projects/:id/team/add or get suggestions using /api/projects/:id/team/suggest'
    });

  } catch (error) {
    console.error('❌ Manager assignment error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/projects/:id/team/suggest
 * Get manager suggestions for team composition
 *
 * QUERY:
 * ?targetSize=5
 */
router.get('/projects/:id/team/suggest', async (req, res) => {
  try {
    const projectId = req.params.id;
    const targetSize = parseInt(req.query.targetSize) || 5;

    const result = await teamEngine.suggestTeamMembers(projectId, targetSize);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json({
      ...result,
      message: 'Team member suggestions. Add: POST /api/projects/:id/team/add with userId'
    });

  } catch (error) {
    console.error('❌ Team suggestion error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/projects/:id/team/add
 * Add employee to project team
 *
 * BODY:
 * {
 *   userId: "employee_id",
 *   role: "Developer", // Team role
 *   allocationPercentage: 80,
 *   managerId: "manager_id"
 * }
 */
router.post('/projects/:id/team/add', async (req, res) => {
  try {
    const projectId = req.params.id;
    const { userId, role, allocationPercentage, managerId } = req.body;

    const project = await ProjectHierarchy.findById(projectId);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const employee = await UserHierarchy.findById(userId);
    if (!employee || employee.role !== 'Employee') {
      return res.status(400).json({ error: 'Invalid employee ID' });
    }

    // Add to team
    const teamMember = {
      userId,
      role: role || 'Team Member',
      allocationPercentage: allocationPercentage || 100,
      startDate: new Date(),
      assignmentStatus: 'active'
    };

    project.hierarchy.teamMembers.push(teamMember);
    await project.save();

    // Log in audit
    await AuditLog.create({
      action: 'TEAM_MEMBER_ADDED',
      performedBy: managerId,
      performedByRole: 'Manager',
      entityType: 'TeamMember',
      entityId: userId,
      entityName: employee.name,
      projectId,
      projectName: project.name,
      details: {
        role,
        allocationPercentage,
        startDate: new Date()
      },
      timestamp: new Date()
    });

    console.log(`✅ Added ${employee.name} to project team`);

    res.json({
      success: true,
      message: `${employee.name} added to team`,
      projectId,
      teamMemberId: userId,
      teamSize: project.hierarchy.teamMembers.length
    });

  } catch (error) {
    console.error('❌ Team member addition error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * TASK MANAGEMENT ENDPOINTS
 * ═══════════════════════════════════════════════════════════════════════════
 */

/**
 * POST /api/projects/:id/tasks
 * Create a task in project
 *
 * BODY:
 * {
 *   title: "Task Title",
 *   description: "Task description",
 *   requiredSkills: ["Skill1", "Skill2"],
 *   priority: "High", // Low, Medium, High, Critical
 *   dueDate: "2024-03-01",
 *   estimatedHours: 20,
 *   managerId: "manager_id"
 * }
 */
router.post('/projects/:id/tasks', async (req, res) => {
  try {
    const projectId = req.params.id;
    const { title, description, requiredSkills, priority, dueDate, estimatedHours, managerId } = req.body;

    const result = await taskEngine.createTask(projectId, managerId, {
      title,
      description,
      requiredSkills,
      priority,
      dueDate,
      estimatedHours
    });

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json({
      ...result,
      message: 'Task created. Next: Assign task using /api/tasks/:id/assign'
    });

  } catch (error) {
    console.error('❌ Task creation error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/tasks/:id/options
 * Get assignment options (AI suggestions + manual options)
 */
router.get('/tasks/:id/options', async (req, res) => {
  try {
    const taskId = req.params.id;

    const result = await taskEngine.suggestAssignees(taskId);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json({
      ...result,
      message: 'Assignment options. Assign: POST /api/tasks/:id/assign with userId or let system auto-assign'
    });

  } catch (error) {
    console.error('❌ Assignment options error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/tasks/:id/assign
 * Assign task to team member
 *
 * BODY:
 * {
 *   managerId: "manager_id",
 *   assignToUserId: "optional_employee_id", // If not provided, AI auto-assigns
 *   notes: "optional assignment notes"
 * }
 */
router.post('/tasks/:id/assign', async (req, res) => {
  try {
    const taskId = req.params.id;
    const { managerId, assignToUserId, notes } = req.body;

    const result = await taskEngine.assignTask(taskId, managerId, {
      assignToUserId,
      notes
    });

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json({
      ...result,
      message: 'Task assigned'
    });

  } catch (error) {
    console.error('❌ Task assignment error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * PATCH /api/tasks/:id/status
 * Update task status
 *
 * BODY:
 * {
 *   status: "in-progress", // pending, in-progress, review, completed, blocked
 *   updatedBy: "user_id"
 * }
 */
router.patch('/tasks/:id/status', async (req, res) => {
  try {
    const taskId = req.params.id;
    const { status, updatedBy } = req.body;

    const result = await taskEngine.updateTaskStatus(taskId, status, updatedBy);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json({
      success: true,
      taskId,
      status,
      message: `Task status updated to ${status}`
    });

  } catch (error) {
    console.error('❌ Status update error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * HIERARCHY & AUDIT ENDPOINTS
 * ═══════════════════════════════════════════════════════════════════════════
 */

/**
 * GET /api/projects/:id/hierarchy
 * Get complete project hierarchy
 */
router.get('/projects/:id/hierarchy', async (req, res) => {
  try {
    const projectId = req.params.id;

    const project = await ProjectHierarchy.findById(projectId)
      .populate('hierarchy.admin', 'name')
      .populate('hierarchy.owner', 'name')
      .populate('hierarchy.manager', 'name')
      .populate('hierarchy.teamMembers.userId', 'name role');

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const response = {
      success: true,
      projectId: project._id,
      name: project.name,
      status: project.status,
      progress: project.progress,
      hierarchy: {
        admin: {
          id: project.hierarchy.admin?._id,
          name: project.hierarchy.admin?.name
        },
        owner: {
          id: project.hierarchy.owner?._id,
          name: project.hierarchy.owner?.name
        },
        manager: {
          id: project.hierarchy.manager?._id,
          name: project.hierarchy.manager?.name
        },
        teamMembers: project.hierarchy.teamMembers.map(tm => ({
          userId: tm.userId._id,
          name: tm.userId.name,
          role: tm.role,
          allocationPercentage: tm.allocationPercentage,
          startDate: tm.startDate
        }))
      },
      timeline: project.timeline,
      requirements: project.requirements
    };

    res.json(response);

  } catch (error) {
    console.error('❌ Hierarchy fetch error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/tasks/:id/hierarchy
 * Get task hierarchy and ownership chain
 */
router.get('/tasks/:id/hierarchy', async (req, res) => {
  try {
    const taskId = req.params.id;

    const result = await taskEngine.getTaskHierarchy(taskId);

    if (!result.success) {
      return res.status(404).json(result);
    }

    res.json(result);

  } catch (error) {
    console.error('❌ Task hierarchy fetch error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/tasks/:id/audit
 * Get complete audit trail for task
 */
router.get('/tasks/:id/audit', async (req, res) => {
  try {
    const taskId = req.params.id;

    const result = await taskEngine.getTaskAuditTrail(taskId);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json(result);

  } catch (error) {
    console.error('❌ Audit trail fetch error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/projects/:id/audit
 * Get complete audit trail for project
 */
router.get('/projects/:id/audit', async (req, res) => {
  try {
    const projectId = req.params.id;

    const logs = await AuditLog.find({ projectId })
      .sort('-timestamp')
      .limit(100);

    res.json({
      success: true,
      projectId,
      auditTrail: logs.map(log => ({
        id: log._id,
        action: log.action,
        performer: log.performedByName,
        entityName: log.entityName,
        entityType: log.entityType,
        timestamp: log.timestamp,
        details: log.details
      }))
    });

  } catch (error) {
    console.error('❌ Audit trail fetch error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/projects
 * List all projects with hierarchy summary
 */
router.get('/projects', async (req, res) => {
  try {
    const projects = await ProjectHierarchy.find()
      .populate('hierarchy.manager', 'name')
      .sort('-createdAt');

    res.json({
      success: true,
      count: projects.length,
      projects: projects.map(p => ({
        id: p._id,
        name: p.name,
        status: p.status,
        progress: p.progress,
        manager: p.hierarchy.manager?.name || 'Unassigned',
        teamSize: p.hierarchy.teamMembers.length,
        createdAt: p.createdAt
      }))
    });

  } catch (error) {
    console.error('❌ Projects fetch error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
