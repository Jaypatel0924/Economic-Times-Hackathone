// ============================================
// routes/projectsRoutes.js — Project Management API
// ============================================
// Fetches REAL data from MongoDB database
// ============================================
const express = require('express');
const router = express.Router();
const { Project, User, Task } = require('../models');

/**
 * GET /api/projects
 * Retrieve all projects from database
 */
router.get('/', async (req, res) => {
  try {
    const projects = await Project.find()
      .populate('projectLead', 'name email role')
      .populate('manager', 'name email role')
      .populate('teamMembers.employeeId', 'name email role')
      .exec();

    // Return actual projects from database (empty array if none exist)
    res.json(projects || []);
  } catch (err) {
    console.error('Error fetching projects:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/projects/:projectId
 * Get single project details from database
 */
router.get('/:projectId', async (req, res) => {
  try {
    const { projectId } = req.params;

    const project = await Project.findById(projectId)
      .populate('projectLead', 'name email role')
      .populate('manager', 'name email role')
      .populate('teamMembers.employeeId', 'name email role skills')
      .exec();

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    res.json(project);
  } catch (err) {
    console.error('Error fetching project:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/projects
 * Create a new project in database
 */
router.post('/', async (req, res) => {
  try {
    const { name, description, startDate, endDate, projectLead, manager } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Project name is required' });
    }

    const newProject = new Project({
      name,
      description: description || '',
      status: 'Planning',
      startDate: startDate ? new Date(startDate) : new Date(),
      endDate: endDate ? new Date(endDate) : null,
      projectLead: projectLead || null,
      manager: manager || null,
      teamMembers: [],
      totalTasks: 0,
      completedTasks: 0,
      pendingTasks: 0
    });

    await newProject.save();

    res.status(201).json({
      success: true,
      message: 'Project created successfully',
      project: newProject
    });
  } catch (err) {
    console.error('Error creating project:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/projects/:projectId/assign-manager
 * Assign project manager from actual database employees
 */
router.post('/:projectId/assign-manager', async (req, res) => {
  try {
    const { projectId } = req.params;
    const { managerId } = req.body;

    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Verify manager exists in database
    const manager = await User.findById(managerId);
    if (!manager) {
      return res.status(404).json({ error: 'Manager user not found' });
    }

    project.manager = managerId;
    await project.save();

    const expanded = await project.populate('manager', 'name email role').execPopulate();

    res.json({
      success: true,
      message: 'Manager assigned successfully',
      project: expanded
    });
  } catch (err) {
    console.error('Error assigning manager:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/projects/managers/list
 * Get all available MANAGERS from database (only employees with role: "Manager")
 */
router.get('/managers/list', async (req, res) => {
  try {
    // Query ONLY users with role "Manager"
    const managers = await User.find({ role: 'Manager' })
      .select('name email role skills assignedProjects')
      .exec();

    res.json({
      success: true,
      managers: managers.map(emp => ({
        id: emp._id,
        name: emp.name,
        email: emp.email,
        role: emp.role,
        skills: emp.skills?.primary || [],
        expertise: emp.skills?.expertise || 'Mid-level',
        currentProjects: emp.assignedProjects?.filter(p => p.isActive).length || 0,
        available: (emp.assignedProjects?.filter(p => p.isActive).length || 0) < 5
      })),
      total: managers.length
    });
  } catch (err) {
    console.error('Error fetching managers:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/projects/:projectId/team/suggest
 * Get suggested team members from actual database employees
 */
router.get('/:projectId/team/suggest', async (req, res) => {
  try {
    const { targetSize = 5 } = req.query;
    const { projectId } = req.params;

    // Get actual project
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Get users not yet assigned to this project
    const assignedIds = project?.teamMembers?.map(m => m.employeeId) || [];

    const suggestions = await User.find({
      _id: { $nin: assignedIds }
    })
      .select('name email role skills expertise assignedProjects')
      .limit(parseInt(targetSize))
      .exec();

    res.json({
      success: true,
      suggestions: suggestions.map(emp => ({
        id: emp._id,
        name: emp.name,
        email: emp.email,
        role: emp.role,
        skills: emp.skills?.primary || [],
        expertise: emp.skills?.expertise || 'Mid',
        currentProjects: emp.assignedProjects?.filter(p => p.isActive).length || 0,
        available: (emp.assignedProjects?.filter(p => p.isActive).length || 0) < 3
      })),
      total: suggestions.length
    });
  } catch (err) {
    console.error('Error suggesting team members:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/projects/:projectId/team/add
 * Add actual employee to project team
 */
router.post('/:projectId/team/add', async (req, res) => {
  try {
    const { projectId } = req.params;
    const { employeeId, role, allocationPercentage } = req.body;

    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Verify user exists
    const employee = await User.findById(employeeId);
    if (!employee) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check if already on team
    if (project.teamMembers.some(m => m.employeeId.toString() === employeeId)) {
      return res.status(400).json({ error: 'Employee already on project team' });
    }

    // Add to project
    project.teamMembers.push({
      employeeId,
      employeeName: employee.name,
      role: role || 'Team Member',
      joinedDate: new Date(),
      isActive: true
    });

    // Add project to employee's assignments
    employee.assignedProjects.push({
      projectId,
      projectName: project.name,
      role: role || 'Team Member',
      startDate: new Date(),
      isActive: true
    });

    await project.save();
    await employee.save();

    res.json({
      success: true,
      message: 'Team member added successfully',
      employee: {
        id: employee._id,
        name: employee.name,
        role: employee.role,
        email: employee.email
      },
      project
    });
  } catch (err) {
    console.error('Error adding team member:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/projects/:projectId/hierarchy
 * Get REAL project hierarchy from database
 */
router.get('/:projectId/hierarchy', async (req, res) => {
  try {
    const { projectId } = req.params;

    const project = await Project.findById(projectId)
      .populate('manager', 'name email role')
      .populate('projectLead', 'name email role')
      .populate('teamMembers.employeeId', 'name email role skills')
      .exec();

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Get admin/owner from actual database
    const admin = await User.findOne({ role: 'admin' });
    const owner = await User.findOne({ role: 'owner' });

    const hierarchy = {
      projectId: project._id,
      projectName: project.name,
      name: project.name,
      description: project.description,
      status: project.status,
      progress: project.progressPercentage || 0,
      startDate: project.startDate,
      endDate: project.endDate,
      hierarchy: {
        admin: admin ? {
          id: admin._id,
          name: admin.name,
          email: admin.email
        } : {
          id: null,
          name: 'System Admin',
          email: 'No admin assigned'
        },
        owner: owner ? {
          id: owner._id,
          name: owner.name,
          email: owner.email
        } : {
          id: null,
          name: 'Organization Owner',
          email: 'No owner assigned'
        },
        manager: project.manager ? {
          id: project.manager._id,
          name: project.manager.name,
          email: project.manager.email,
          role: project.manager.role
        } : {
          id: null,
          name: 'Not Assigned',
          email: null,
          role: 'Manager'
        },
        teamMembers: project.teamMembers.map(member => ({
          id: member.employeeId._id,
          name: member.employeeName || member.employeeId.name,
          role: member.role,
          allocationPercentage: member.allocation || 100,
          email: member.employeeId.email,
          skills: member.employeeId.skills?.primary || [],
          expertise: member.employeeId.skills?.expertise || 'Unknown'
        }))
      }
    };

    res.json(hierarchy);
  } catch (err) {
    console.error('Error fetching hierarchy:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/projects/:projectId/audit
 * Get project audit trail from ACTUAL task assignments and changes
 */
router.get('/:projectId/audit', async (req, res) => {
  try {
    const { projectId } = req.params;

    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Get tasks related to this project
    const tasks = await Task.find()
      .select('title owner ownerId status createdAt updatedAt priority')
      .limit(20)
      .sort({ createdAt: -1 })
      .populate('ownerId', 'name email role')
      .exec();

    // Build audit trail from actual task data
    const auditTrail = tasks.map(task => ({
      timestamp: task.createdAt,
      action: `Task: ${task.title}`,
      performer: task.owner || task.ownerId?.name || 'Unassigned',
      entityName: task.title,
      details: {
        description: `Assigned to ${task.owner || 'Unassigned'} - Status: ${task.status}`,
        priority: task.priority,
        status: task.status,
        lastUpdated: task.updatedAt
      }
    }));

    // If no tasks, show project creation as first audit entry
    if (auditTrail.length === 0) {
      auditTrail.push({
        timestamp: project.createdAt,
        action: 'Project created',
        performer: 'System',
        entityName: project.name,
        details: {
          description: `Project "${project.name}" initialized in system`,
          status: project.status
        }
      });
    }

    res.json({
      auditTrail,
      total: auditTrail.length
    });
  } catch (err) {
    console.error('Error fetching audit trail:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/projects/:projectId/status
 * Update project status
 */
router.put('/:projectId/status', async (req, res) => {
  try {
    const { projectId } = req.params;
    const { status } = req.body;

    // Validate status value
    const validStatuses = ['Planning', 'In Progress', 'On Hold', 'Completed', 'Cancelled'];
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ 
        error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` 
      });
    }

    // If marking as "Completed", check that all tasks are complete
    if (status === 'Completed') {
      // Find all tasks for this project
      const incompleteTasks = await Task.find({
        projectId: projectId,
        status: { $ne: 'COMPLETED' }
      });

      if (incompleteTasks && incompleteTasks.length > 0) {
        return res.status(400).json({ 
          success: false,
          error: `Cannot mark project as Completed. There are ${incompleteTasks.length} incomplete task(s) remaining.`,
          remainingTasks: incompleteTasks.length,
          taskDetails: incompleteTasks.map(t => ({
            id: t._id,
            title: t.title,
            status: t.status
          }))
        });
      }
    }

    const project = await Project.findByIdAndUpdate(
      projectId,
      { status, updatedAt: new Date() },
      { new: true }
    );

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    res.json({
      success: true,
      message: `Project status updated to "${status}"`,
      project: {
        id: project._id,
        name: project.name,
        status: project.status,
        updatedAt: project.updatedAt
      }
    });
  } catch (err) {
    console.error('Error updating project status:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
