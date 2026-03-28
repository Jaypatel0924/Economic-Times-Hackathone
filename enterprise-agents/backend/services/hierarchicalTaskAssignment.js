/**
 * ═══════════════════════════════════════════════════════════════════════════
 * HIERARCHICAL TASK ASSIGNMENT ENGINE
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Assigns tasks within project hierarchy:
 * 1. Manager assigns to team members
 * 2. System suggests based on skills/capacity
 * 3. Tracks ownership chain (Admin → Owner → Manager → Employee)
 * 4. Logs all decisions in audit trail
 */

const { TaskHierarchy, UserHierarchy, ProjectHierarchy, AuditLog, TeamAssignment } = require('../models/projectHierarchyModels');

class HierarchicalTaskAssignment {
  /**
   * MAIN FUNCTION: Assign task to employee with AI suggestions
   */
  async assignTask(taskId, managerId, options = {}) {
    console.log(`\n📋 HIERARCHICAL TASK ASSIGNMENT - Task ID: ${taskId}`);

    try {
      const task = await TaskHierarchy.findById(taskId)
        .populate('projectId')
        .populate('assignedTo');

      if (!task) {
        return { success: false, error: 'Task not found' };
      }

      console.log(`   Task: "${task.title}"`);
      console.log(`   Required Skills: ${task.requiredSkills.join(', ')}`);

      // Get project info for team context
      const project = await ProjectHierarchy.findById(task.projectId)
        .populate('hierarchy.teamMembers.userId');

      if (!project) {
        return { success: false, error: 'Project not found' };
      }

      console.log(`   Project: ${project.name}`);
      console.log(`   Team Members: ${project.hierarchy.teamMembers.length}`);

      // Option 1: Manual assignment
      if (options.assignToUserId) {
        return await this.assignToSpecificEmployee(
          task,
          project,
          options.assignToUserId,
          managerId,
          options.notes
        );
      }

      // Option 2: AI-suggest and auto-assign
      return await this.suggestAndAssign(task, project, managerId);

    } catch (error) {
      console.error('❌ Task assignment error:', error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * Suggest best team members for a task
   */
  async suggestAssignees(taskId) {
    try {
      const task = await TaskHierarchy.findById(taskId)
        .populate('projectId');

      if (!task) {
        return { success: false, error: 'Task not found' };
      }

      const project = await ProjectHierarchy.findById(task.projectId)
        .populate('hierarchy.teamMembers.userId');

      if (!project) {
        return { success: false, error: 'Project not found' };
      }

      // Score all team members
      const scored = await Promise.all(
        project.hierarchy.teamMembers.map(async (tm) => {
          const employee = await UserHierarchy.findById(tm.userId);
          const score = this.scoreEmployeeForTask(employee, task);
          return {
            userId: employee._id,
            name: employee.name,
            email: employee.email,
            role: employee.role,
            expertise: employee.skills.expertise,
            score: score.total,
            breakdown: score.breakdown,
            reason: score.reason
          };
        })
      );

      return {
        success: true,
        taskId,
        suggestions: scored.sort((a, b) => b.score - a.score),
        bestMatch: scored.sort((a, b) => b.score - a.score)[0]
      };

    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Assign task to specific employee
   */
  async assignToSpecificEmployee(task, project, employeeId, managerId, notes = '') {
    try {
      // Get employee
      const employee = await UserHierarchy.findById(employeeId);
      if (!employee) {
        return { success: false, error: 'Employee not found' };
      }

      // Check capacity
      if (employee.capacity.currentTasks >= employee.capacity.maxTasksPerMonth) {
        return {
          success: false,
          error: `${employee.name} is at capacity (${employee.capacity.currentTasks}/${employee.capacity.maxTasksPerMonth})`
        };
      }

      const score = this.scoreEmployeeForTask(employee, task);

      // Update task
      await TaskHierarchy.findByIdAndUpdate(taskId, {
        assignedTo: employeeId,
        assignmentDate: new Date(),
        status: 'assigned',
        assignmentReasoning: {
          score: score.total,
          scoreBreakdown: score.breakdown,
          methodology: 'Manager override',
          managerNotes: notes
        }
      });

      // Log in audit
      await AuditLog.create({
        action: 'TASK_ASSIGNED',
        performedBy: managerId,
        performedByRole: 'Manager',
        entityType: 'Task',
        entityId: task._id,
        entityName: task.title,
        assignedTo: employeeId,
        assignedToName: employee.name,
        projectId: project._id,
        projectName: project.name,
        details: {
          score: score.total,
          scoreBreakdown: score.breakdown,
          assignmentType: 'Manager override',
          managerNotes: notes
        },
        timestamp: new Date()
      });

      // Update employee capacity
      await UserHierarchy.findByIdAndUpdate(employeeId, {
        'capacity.currentTasks': employee.capacity.currentTasks + 1
      });

      console.log(`\n✅ ASSIGNMENT COMPLETE`);
      console.log(`   Assigned to: ${employee.name}`);
      console.log(`   New capacity: ${employee.capacity.currentTasks + 1}/${employee.capacity.maxTasksPerMonth}`);
      console.log(`   Score: ${score.total}/100`);

      return {
        success: true,
        task: {
          id: task._id,
          title: task.title,
          assignedTo: employee.name
        },
        assignment: {
          score: score.total,
          scoreBreakdown: score.breakdown,
          reason: score.reason
        }
      };

    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * AI-suggest best team member and auto-assign
   */
  async suggestAndAssign(task, project, managerId) {
    try {
      // Get suggestions
      const suggestions = await this.suggestAssignees(task._id);

      if (!suggestions.success || !suggestions.bestMatch) {
        return {
          success: false,
          error: 'No suitable team members available',
          suggestions: suggestions.suggestions || []
        };
      }

      const bestMatch = suggestions.bestMatch;

      // Assign to best match
      return await this.assignToSpecificEmployee(
        task,
        project,
        bestMatch.userId,
        managerId,
        `Auto-assigned by AI (Score: ${bestMatch.score}/100). Reason: ${bestMatch.reason}`
      );

    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Score employee fit for task
   */
  scoreEmployeeForTask(employee, task) {
    // 1. SKILL MATCH (0-100) - 40% weight
    const skillMatch = this.calculateTaskSkillMatch(
      employee.skills,
      task.requiredSkills
    );

    // 2. WORKLOAD SCORE (0-100) - 35% weight
    const taskCapacity = employee.capacity.maxTasksPerMonth - employee.capacity.currentTasks;
    const workloadScore = (taskCapacity / employee.capacity.maxTasksPerMonth) * 100;

    // 3. AVAILABILITY (0-100) - 15% weight
    const availabilityScore = employee.isAvailable ? 100 : 0;

    // 4. EXPERIENCE (0-100) - 10% weight
    const levelValue = { 'Junior': 25, 'Mid': 50, 'Senior': 75, 'Lead': 100 };
    const experienceScore = levelValue[employee.skills.expertise] || 50;

    const total =
      (skillMatch * 0.40) +
      (workloadScore * 0.35) +
      (availabilityScore * 0.15) +
      (experienceScore * 0.10);

    const reason = this.getTaskAssignmentReason(
      employee,
      skillMatch,
      workloadScore
    );

    return {
      total: Math.round(total),
      breakdown: {
        skillMatch: Math.round(skillMatch),
        workload: Math.round(workloadScore),
        availability: Math.round(availabilityScore),
        experience: Math.round(experienceScore)
      },
      reason
    };
  }

  calculateTaskSkillMatch(employeeSkills, requiredSkills) {
    if (!requiredSkills || requiredSkills.length === 0) {
      return 75;
    }

    const allSkills = [...(employeeSkills.primary || []), ...(employeeSkills.secondary || [])];

    if (allSkills.length === 0) {
      return 50;
    }

    let matchCount = 0;
    for (const skill of requiredSkills) {
      if (allSkills.some(s => s.toLowerCase().includes(skill.toLowerCase()))) {
        matchCount++;
      }
    }

    return (matchCount / requiredSkills.length) * 100;
  }

  getTaskAssignmentReason(employee, skillMatch, workload) {
    const parts = [];

    if (skillMatch >= 80) {
      parts.push(`has required skills`);
    } else if (skillMatch >= 60) {
      parts.push(`has most required skills`);
    }

    if (workload >= 70) {
      parts.push(`has good capacity`);
    }

    if (employee.skills.expertise === 'Senior' || employee.skills.expertise === 'Lead') {
      parts.push(`experienced professional`);
    }

    return `Selected ${employee.name} because they ${parts.join(', ')}`;
  }

  /**
   * Create task in project hierarchy
   */
  async createTask(projectId, managerId, taskData) {
    try {
      const project = await ProjectHierarchy.findById(projectId);
      if (!project) {
        return { success: false, error: 'Project not found' };
      }

      const task = new TaskHierarchy({
        projectId,
        title: taskData.title,
        description: taskData.description,
        requiredSkills: taskData.requiredSkills || [],
        priority: taskData.priority || 'Medium',
        dueDate: taskData.dueDate,
        estimatedHours: taskData.estimatedHours,
        status: 'pending',
        ownership: {
          createdBy: managerId,
          createdByRole: 'Manager',
          currentOwner: managerId,
          ownershipChain: [
            { role: 'Admin', userId: project.hierarchy.admin },
            { role: 'Owner', userId: project.hierarchy.owner },
            { role: 'Manager', userId: managerId }
          ]
        }
      });

      await task.save();

      // Log in audit
      await AuditLog.create({
        action: 'TASK_CREATED',
        performedBy: managerId,
        performedByRole: 'Manager',
        entityType: 'Task',
        entityId: task._id,
        entityName: task.title,
        projectId,
        projectName: project.name,
        details: {
          title: taskData.title,
          priority: taskData.priority,
          requiredSkills: taskData.requiredSkills,
          estimatedHours: taskData.estimatedHours
        },
        timestamp: new Date()
      });

      console.log(`\n✅ Task created: ${task.title}`);
      return {
        success: true,
        taskId: task._id,
        title: task.title
      };

    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Get task hierarchy/ownership chain
   */
  async getTaskHierarchy(taskId) {
    try {
      const task = await TaskHierarchy.findById(taskId)
        .populate('projectId')
        .populate('ownership.createdBy', 'name email')
        .populate('ownership.currentOwner', 'name email')
        .populate('assignedTo', 'name email');

      if (!task) {
        return { success: false, error: 'Task not found' };
      }

      return {
        success: true,
        task: {
          id: task._id,
          title: task.title,
          description: task.description,
          status: task.status,
          project: task.projectId?.name,
          priority: task.priority,
          ownership: {
            createdBy: task.ownership.createdBy?.name,
            currentOwner: task.ownership.currentOwner?.name,
            chain: task.ownership.ownershipChain.map(c => ({
              role: c.role,
              name: c.userId?.name || 'Unknown'
            }))
          },
          assignedTo: task.assignedTo?.name || 'Unassigned',
          createdAt: task.createdAt,
          updatedAt: task.updatedAt
        }
      };

    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Update task status in hierarchy
   */
  async updateTaskStatus(taskId, newStatus, updatedBy) {
    try {
      const task = await TaskHierarchy.findByIdAndUpdate(taskId, {
        status: newStatus,
        updatedAt: new Date()
      }, { new: true });

      await AuditLog.create({
        action: 'TASK_STATUS_UPDATED',
        performedBy: updatedBy,
        entityType: 'Task',
        entityId: taskId,
        entityName: task.title,
        details: {
          oldStatus: task.status,
          newStatus: newStatus
        },
        timestamp: new Date()
      });

      return { success: true, status: newStatus };

    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Get complete audit trail for task
   */
  async getTaskAuditTrail(taskId) {
    try {
      const logs = await AuditLog.find({
        $or: [
          { entityId: taskId },
          { 'details.taskId': taskId }
        ]
      }).sort('-timestamp');

      return {
        success: true,
        taskId,
        auditTrail: logs.map(log => ({
          action: log.action,
          performer: log.performedByName,
          timestamp: log.timestamp,
          details: log.details
        }))
      };

    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}

module.exports = HierarchicalTaskAssignment;
