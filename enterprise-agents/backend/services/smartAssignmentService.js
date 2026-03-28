/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SMART TASK ASSIGNMENT SERVICE
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Intelligent task assignment system that:
 * - Matches tasks to relevant team members
 * - Considers workload and capacity
 * - Matches required skills and roles
 * - Provides detailed reasoning for decisions
 * - Handles edge cases (no availability, overload, etc.)
 */

const { User, Project, Task } = require('../models');
const { loggerService } = require('./loggerService');

class SmartAssignmentService {
  /**
   * MAIN FUNCTION: Assign a task to the best available person
   * 
   * @param {Object} task - Task to assign { title, description, requiredSkills, requiredRole, projectId, deadline, priority }
   * @param {String} workflowId - Workflow ID for tracking
   * @returns {Object} { success, assignedEmployee, reasoning, score, alternatives, escalationNeeded }
   */
  async assignTask(task, workflowId) {
    try {
      console.log(`\n🎯 SMART ASSIGNMENT ENGINE - Task: "${task.title}"`);

      // Step 1: Validate input
      const validation = this.validateTask(task);
      if (!validation.valid) {
        return {
          success: false,
          reason: validation.error,
          needsClarification: true,
          escalationNeeded: true
        };
      }

      // Step 2: Get the project and validate team exists
      const project = await Project.findById(task.projectId).populate('teamMembers.employeeId');
      if (!project || !project.teamMembers.length) {
        return {
          success: false,
          reason: 'Project not found or no team members assigned',
          escalationNeeded: true
        };
      }

      console.log(`📋 Project: ${project.name} | Team size: ${project.teamMembers.length}`);

      // Step 3: Filter eligible candidates
      const eligibleCandidates = await this.filterEligibleCandidates(
        project.teamMembers,
        task,
        project
      );

      if (eligibleCandidates.length === 0) {
        console.log('❌ No eligible candidates found');
        return await this.handleNoAvailableAssignment(task, project, workflowId);
      }

      console.log(`✅ Found ${eligibleCandidates.length} eligible candidates`);

      // Step 4: Score each candidate
      const scoredCandidates = await this.scoreCandidates(
        eligibleCandidates,
        task,
        project
      );

      // Sort by score (highest first)
      const rankedCandidates = scoredCandidates.sort((a, b) => b.totalScore - a.totalScore);

      // Step 5: Select the best
      const selectedEmployee = rankedCandidates[0].employee;
      const selectedScore = rankedCandidates[0].totalScore;
      const scoreBreakdown = rankedCandidates[0].breakdown;
      const alternativesConsidered = rankedCandidates.slice(1, 3).map(c => ({
        employeeName: c.employee.name,
        score: c.totalScore,
        reason: `Workload: ${c.employee.currentWorkload.assignedTasks}/${c.employee.maxCapacity}, Score: ${c.totalScore}/100`
      }));

      // Step 6: Generate reasoning
      const reasoning = this.generateReasoning(
        selectedEmployee,
        task,
        scoreBreakdown,
        rankedCandidates.slice(1)
      );

      console.log(`\n✨ ASSIGNMENT DECISION:`);
      console.log(`   👤 Assigned to: ${selectedEmployee.name}`);
      console.log(`   📊 Confidence: ${selectedScore}/100`);
      console.log(`   📝 ${reasoning}`);

      // Step 7: Update employee workload
      await User.findByIdAndUpdate(selectedEmployee._id, {
        $inc: { 'currentWorkload.assignedTasks': 1 }
      });

      // Log the decision
      await loggerService.logDecision({
        agentName: 'SmartAssignmentEngine',
        decision: 'TASK_ASSIGNMENT',
        taskId: task._id,
        assignedTo: selectedEmployee.name,
        reasoning,
        score: selectedScore,
        scoreBreakdown,
        alternatives: alternativesConsidered,
        workflowId
      });

      return {
        success: true,
        assignedEmployee: {
          _id: selectedEmployee._id,
          name: selectedEmployee.name,
          email: selectedEmployee.email
        },
        reasoning,
        score: selectedScore,
        scoreBreakdown,
        alternatives: alternativesConsidered,
        escalationNeeded: false
      };
    } catch (error) {
      console.error('❌ Assignment ERROR:', error.message);
      return {
        success: false,
        reason: error.message,
        escalationNeeded: true
      };
    }
  }

  /**
   * Validate that task has required fields
   */
  validateTask(task) {
    if (!task.title) return { valid: false, error: 'Task title is required' };
    if (!task.projectId) return { valid: false, error: 'Project ID is required' };
    if (!task.requiredSkills || task.requiredSkills.length === 0) {
      // If no specific skills, that's ok - we'll match on role
    }
    return { valid: true };
  }

  /**
   * Step 3: Filter candidates by:
   * - Must be on the project team
   * - Must be available (not on leave, etc)
   * - Must not exceed capacity
   * - Can have optional skill/role requirements
   */
  async filterEligibleCandidates(teamMembers, task, project) {
    const eligible = [];

    for (const member of teamMembers) {
      if (!member.isActive) continue; // Skip inactive members

      const employee = member.employeeId;
      if (!employee) continue;

      // Check availability
      if (!employee.isAvailable) {
        console.log(`  ⊘ ${employee.name}: Not available (on leave until ${employee.unavailableUntil})`);
        continue;
      }

      // Check capacity
      const currentLoad = employee.currentWorkload.assignedTasks;
      const maxCap = employee.maxCapacity;

      if (currentLoad >= maxCap) {
        console.log(`  ⊘ ${employee.name}: At capacity (${currentLoad}/${maxCap} tasks)`);
        continue;
      }

      // Check role match (if specified)
      if (task.requiredRole && task.requiredRole.length > 0) {
        if (!task.requiredRole.includes(employee.role)) {
          console.log(`  ⊘ ${employee.name}: Role mismatch (has ${employee.role}, need ${task.requiredRole.join('/')})`);
          continue;
        }
      }

      console.log(`  ✓ ${employee.name}: Eligible (${currentLoad}/${maxCap} tasks)`);
      eligible.push(employee);
    }

    return eligible;
  }

  /**
   * Step 4: Score each candidate on multiple factors
   */
  async scoreCandidates(candidates, task, project) {
    const weights = project.assignmentRules.assignmentWeighting || {
      skillMatch: 0.4,
      workload: 0.35,
      availability: 0.15,
      experience: 0.1
    };

    const scoredCandidates = candidates.map(employee => {
      // 1. SKILL MATCH SCORE (0-100)
      const skillMatchScore = this.calculateSkillMatchScore(
        employee.skills,
        task.requiredSkills
      );

      // 2. WORKLOAD SCORE (0-100)
      // Lower workload = higher score
      const maxLoad = employee.maxCapacity;
      const currentLoad = employee.currentWorkload.assignedTasks;
      const workloadScore = ((maxLoad - currentLoad) / maxLoad) * 100;

      // 3. AVAILABILITY SCORE (0-100)
      // How much capacity in hours/week?
      const hoursPerWeek = employee.workHoursPerWeek || 40;
      const tasksPerWeek = employee.currentWorkload.assignedTasks; // rough estimate
      const availabilityScore = Math.max(0, (1 - (tasksPerWeek / (hoursPerWeek / 8))) * 100);

      // 4. EXPERIENCE SCORE (0-100)
      // Quality score, past completions, expertise level
      const experienceScore = this.calculateExperienceScore(
        employee.performanceMetrics,
        employee.skills.expertise
      );

      // Calculate weighted total
      const totalScore =
        (skillMatchScore * weights.skillMatch) +
        (workloadScore * weights.workload) +
        (availabilityScore * weights.availability) +
        (experienceScore * weights.experience);

      return {
        employee,
        totalScore: Math.round(totalScore),
        breakdown: {
          skillMatchScore: Math.round(skillMatchScore),
          workloadScore: Math.round(workloadScore),
          availabilityScore: Math.round(availabilityScore),
          experienceScore: Math.round(experienceScore)
        }
      };
    });

    return scoredCandidates;
  }

  /**
   * Calculate skill match score (0-100)
   */
  calculateSkillMatchScore(employeeSkills, requiredSkills) {
    if (!requiredSkills || requiredSkills.length === 0) {
      return 75; // Default score if no specific skills needed
    }

    const allSkills = [...(employeeSkills.primary || []), ...(employeeSkills.secondary || [])];

    if (allSkills.length === 0) {
      return 50; // No skills listed
    }

    let matchCount = 0;
    for (const skill of requiredSkills) {
      if (allSkills.some(s => s.toLowerCase().includes(skill.toLowerCase()))) {
        matchCount++;
      }
    }

    return (matchCount / requiredSkills.length) * 100;
  }

  /**
   * Calculate experience score (0-100)
   */
  calculateExperienceScore(metrics, expertise) {
    let score = 0;

    // Base score on expertise level
    const expertiseMap = { 'Junior': 50, 'Mid': 70, 'Senior': 85, 'Lead': 95 };
    score = expertiseMap[expertise] || 70;

    // Adjust based on quality score
    if (metrics && metrics.qualityScore) {
      score = (score + metrics.qualityScore) / 2;
    }

    // Adjust based on on-time completion rate
    if (metrics && metrics.onTimeCompletionRate) {
      score = score * (metrics.onTimeCompletionRate / 100);
    }

    return Math.min(100, score);
  }

  /**
   * Generate human-readable explanation for the assignment
   */
  generateReasoning(employee, task, scoreBreakdown, alternatives) {
    const parts = [];

    // Primary match reason
    if (scoreBreakdown.skillMatchScore >= 80) {
      parts.push(`has required expertise (${scoreBreakdown.skillMatchScore}% skills match)`);
    } else if (scoreBreakdown.skillMatchScore >= 60) {
      parts.push(`has some relevant expertise (${scoreBreakdown.skillMatchScore}% skills match)`);
    }

    // Workload reason
    const workloadPercent = scoreBreakdown.workloadScore;
    if (workloadPercent >= 70) {
      parts.push(`has good availability (${employee.currentWorkload.assignedTasks}/${employee.maxCapacity} tasks)`);
    } else {
      parts.push(`has moderate availability (${employee.currentWorkload.assignedTasks}/${employee.maxCapacity} tasks)`);
    }

    // Experience reason
    if (employee.performanceMetrics && employee.performanceMetrics.onTimeCompletionRate >= 80) {
      parts.push(`has proven track record (${employee.performanceMetrics.onTimeCompletionRate}% on-time)`);
    }

    return `Assigned to ${employee.name} because they ${parts.join(', ')}`;
  }

  /**
   * Handle case where NO employee is available
   */
  async handleNoAvailableAssignment(task, project, workflowId) {
    console.log('\n⚠️  NO AVAILABLE CANDIDATES');

    const reasons = [];

    // Check what the blockers are
    for (const member of project.teamMembers) {
      if (!member.isActive) {
        reasons.push(`${member.employeeName}: Not active on project`);
      }
      if (member.employeeId && !member.employeeId.isAvailable) {
        reasons.push(`${member.employeeName}: Not available`);
      }
      if (member.employeeId && member.employeeId.currentWorkload.assignedTasks >= member.employeeId.maxCapacity) {
        reasons.push(`${member.employeeName}: At max capacity`);
      }
    }

    console.log('Reasons:');
    reasons.forEach(r => console.log(`  • ${r}`));

    // Log this situation
    await loggerService.logDecision({
      agentName: 'SmartAssignmentEngine',
      decision: 'ESCALATION_NO_AVAILABLE_ASSIGNEE',
      taskId: task._id,
      projectId: task.projectId,
      reasoning: `No available assignees: ${reasons.join('; ')}`,
      blockers: reasons,
      workflowId
    });

    return {
      success: false,
      reason: 'No available team members',
      suggestions: [
        'Add more team members to the project',
        'Wait for team members to complete current tasks',
        'Extend assignment deadline',
        'Escalate to project manager for manual assignment'
      ],
      blockers: reasons,
      escalationNeeded: true,
      escalationLevel: 'MANAGER'
    };
  }

  /**
   * Get assignment options (for manual override)
   * Returns top 5 best candidates with scores
   */
  async getAssignmentOptions(task, workflowId) {
    try {
      const project = await Project.findById(task.projectId).populate('teamMembers.employeeId');

      if (!project) {
        return { success: false, reason: 'Project not found' };
      }

      // Get all candidates (eligible and ineligible, with reasons)
      const allCandidates = [];

      for (const member of project.teamMembers) {
        if (!member.isActive) continue;

        const employee = member.employeeId;
        if (!employee) continue;

        const eligibility = {
          name: employee.name,
          email: employee.email,
          score: 0,
          isEligible: true,
          blockers: []
        };

        // Check blockers
        if (!employee.isAvailable) {
          eligibility.isEligible = false;
          eligibility.blockers.push('Not available');
        }

        if (employee.currentWorkload.assignedTasks >= employee.maxCapacity) {
          eligibility.isEligible = false;
          eligibility.blockers.push(`At capacity (${employee.currentWorkload.assignedTasks}/${employee.maxCapacity})`);
        }

        // Score even ineligible candidates (for override)
        const scored = await this.scoreCandidates([employee], task, project);
        eligibility.score = scored[0].totalScore;

        allCandidates.push(eligibility);
      }

      // Sort by score
      allCandidates.sort((a, b) => b.score - a.score);

      return {
        success: true,
        options: allCandidates.slice(0, 5),
        total: allCandidates.length
      };
    } catch (error) {
      return { success: false, reason: error.message };
    }
  }

  /**
   * Reassign a task to a different employee (for SLA recovery)
   */
  async reassignTask(taskId, newEmployeeId, reason) {
    try {
      const task = await Task.findById(taskId);
      if (!task) {
        return { success: false, reason: 'Task not found' };
      }

      const oldEmployee = task.ownerId;
      const newEmployee = await Employee.findById(newEmployeeId);

      if (!newEmployee) {
        return { success: false, reason: 'New employee not found' };
      }

      // Update task
      task.ownerId = newEmployeeId;
      task.owner = newEmployee.name;
      task.ownerEmail = newEmployee.email;
      task.reassignedTo = newEmployee.name;
      task.reassignedToId = newEmployeeId;
      task.status = 'REASSIGNED';
      await task.save();

      // Adjust workloads
      if (oldEmployee) {
        await Employee.findByIdAndUpdate(oldEmployee, {
          $inc: { 'currentWorkload.assignedTasks': -1 }
        });
      }

      await Employee.findByIdAndUpdate(newEmployeeId, {
        $inc: { 'currentWorkload.assignedTasks': 1 }
      });

      return {
        success: true,
        message: `Task reassigned from ${oldEmployee?.name || 'UNASSIGNED'} to ${newEmployee.name}`,
        reason
      };
    } catch (error) {
      return { success: false, reason: error.message };
    }
  }

  /**
   * Get workload summary for a project
   */
  async getProjectWorkloadSummary(projectId) {
    try {
      const project = await Project.findById(projectId).populate('teamMembers.employeeId');

      if (!project) {
        return { success: false, reason: 'Project not found' };
      }

      const workloadSummary = project.teamMembers.map(member => {
        const emp = member.employeeId;
        return {
          name: emp.name,
          email: emp.email,
          role: emp.role,
          currentLoad: emp.currentWorkload.assignedTasks,
          maxCapacity: emp.maxCapacity,
          utilizationPercent: Math.round((emp.currentWorkload.assignedTasks / emp.maxCapacity) * 100),
          isAvailable: emp.isAvailable && emp.currentWorkload.assignedTasks < emp.maxCapacity
        };
      });

      return {
        success: true,
        project: project.name,
        teamSize: project.teamMembers.length,
        workload: workloadSummary,
        avgUtilization: Math.round(
          workloadSummary.reduce((sum, w) => sum + w.utilizationPercent, 0) / workloadSummary.length
        )
      };
    } catch (error) {
      return { success: false, reason: error.message };
    }
  }
}

module.exports = new SmartAssignmentService();
