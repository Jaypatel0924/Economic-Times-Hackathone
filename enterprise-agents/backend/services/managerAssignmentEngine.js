/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MANAGER ASSIGNMENT ENGINE - AI-BASED MANAGER SELECTION
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Intelligently selects the best manager for a project based on:
 * - Skill match with project requirements
 * - Experience level
 * - Current workload
 * - Management score
 * - Availability
 */

const { UserHierarchy, ProjectHierarchy, AuditLog } = require('../models/projectHierarchyModels');

class ManagerAssignmentEngine {
  /**
   * MAIN FUNCTION: Assign best manager to a project
   * 
   * @param {ObjectId} projectId - Project to assign manager to
   * @param {ObjectId} adminId - Admin creating the project
   * @returns {Object} { success, manager, score, reasoning, alternatives, auditId }
   */
  async assignManagerToProject(projectId, adminId) {
    console.log(`\n🎯 MANAGER ASSIGNMENT ENGINE - Project ID: ${projectId}`);

    try {
      // Step 1: Get project and validate
      const project = await ProjectHierarchy.findById(projectId);
      if (!project) {
        return { success: false, error: 'Project not found' };
      }

      console.log(`📋 Project: ${project.name}`);
      console.log(`   Required Skills: ${project.requirements.requiredSkills.join(', ')}`);
      console.log(`   Min Experience: ${project.requirements.minExperienceLevel}`);

      // Step 2: Find eligible managers
      const eligibleManagers = await this.findEligibleManagers(project);

      if (eligibleManagers.length === 0) {
        console.log('❌ No eligible managers found');
        return {
          success: false,
          error: 'No eligible managers available',
          suggestions: [
            'Increase project deadline to find more available managers',
            'Lower minimum experience requirement',
            'Expand required skills'
          ]
        };
      }

      console.log(`✅ Found ${eligibleManagers.length} eligible managers`);

      // Step 3: Score each manager
      const scoredManagers = await this.scoreManagers(eligibleManagers, project);

      // Step 4: Select best manager
      const selectedManager = scoredManagers[0];
      const alternatives = scoredManagers.slice(1, 4);

      console.log(`\n✨ ASSIGNMENT DECISION:`);
      console.log(`   👤 Manager: ${selectedManager.user.name}`);
      console.log(`   📊 Score: ${selectedManager.score}/100`);

      // Step 5: Update project
      await ProjectHierarchy.findByIdAndUpdate(projectId, {
        'hierarchy.manager': selectedManager.user._id,
        'hierarchy.managerAssignmentDetails': {
          assignedAt: new Date(),
          assignmentScore: selectedManager.score,
          reasoning: selectedManager.reasoning,
          alternatives: alternatives.map(m => ({
            userId: m.user._id,
            name: m.user.name,
            score: m.score,
            reason: m.reason
          }))
        }
      });

      // Step 6: Log assignment in audit trail
      const auditLog = await AuditLog.create({
        action: 'MANAGER_ASSIGNED',
        performedBy: adminId,
        performedByName: 'Admin',
        performedByRole: 'Admin',
        entityType: 'Manager',
        entityId: selectedManager.user._id,
        entityName: selectedManager.user.name,
        projectId: projectId,
        projectName: project.name,
        details: {
          score: selectedManager.score,
          reasoning: selectedManager.reasoning,
          scoreBreakdown: selectedManager.breakdown,
          alternatives: alternatives.map(m => ({
            name: m.user.name,
            score: m.score
          }))
        },
        timestamp: new Date()
      });

      console.log(`✓ Manager assigned and logged\n`);

      return {
        success: true,
        manager: {
          _id: selectedManager.user._id,
          name: selectedManager.user.name,
          email: selectedManager.user.email,
          expertise: selectedManager.user.skills.expertise
        },
        score: selectedManager.score,
        scoreBreakdown: selectedManager.breakdown,
        reasoning: selectedManager.reasoning,
        alternatives: alternatives.map(m => ({
          id: m.user._id,
          name: m.user.name,
          score: m.score,
          reason: m.reason
        })),
        auditId: auditLog._id
      };

    } catch (error) {
      console.error('❌ Manager assignment error:', error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * Find eligible managers for a project
   */
  async findEligibleManagers(project) {
    const eligible = [];

    // Find all potential managers (role: Manager)
    const candidates = await UserHierarchy.find({ role: 'Manager' })
      .sort('-skills.expertise');

    for (const candidate of candidates) {
      // Check availability
      if (!candidate.isAvailable) {
        continue;
      }

      if (candidate.onLeaveUntil && candidate.onLeaveUntil > new Date()) {
        continue;
      }

      // Check capacity
      if (candidate.capacity.currentProjects >= candidate.capacity.maxProjects) {
        console.log(`   ⊘ ${candidate.name}: At capacity (${candidate.capacity.currentProjects}/${candidate.capacity.maxProjects})`);
        continue;
      }

      // Check experience
      const levelValue = { 'Junior': 1, 'Mid': 2, 'Senior': 3, 'Lead': 4 };
      const projectMinLevel = levelValue[project.requirements.minExperienceLevel] || 2;
      const candidateLevel = levelValue[candidate.skills.expertise] || 2;

      if (candidateLevel < projectMinLevel) {
        console.log(`   ⊘ ${candidate.name}: Insufficient experience (${candidate.skills.expertise}, need ${project.requirements.minExperienceLevel})`);
        continue;
      }

      console.log(`   ✓ ${candidate.name}: Eligible`);
      eligible.push(candidate);
    }

    return eligible;
  }

  /**
   * Score managers on multiple factors
   */
  async scoreManagers(managers, project) {
    const scored = managers.map(manager => {
      // 1. SKILL MATCH (0-100) - 30% weight
      const skillMatch = this.calculateSkillMatch(
        manager.skills,
        project.requirements.requiredSkills
      );

      // 2. EXPERIENCE SCORE (0-100) - 25% weight
      const levelValue = { 'Junior': 25, 'Mid': 50, 'Senior': 75, 'Lead': 100 };
      const experienceScore = levelValue[manager.skills.expertise] || 50;

      // 3. MANAGEMENT SCORE (0-100) - 25% weight
      const managementScore = manager.performanceMetrics.managementScore || 80;

      // 4. WORKLOAD SCORE (0-100) - 20% weight
      // Lower current projects = higher score
      const maxProjects = manager.capacity.maxProjects;
      const currentProjects = manager.capacity.currentProjects;
      const workloadScore = ((maxProjects - currentProjects) / maxProjects) * 100;

      // TOTAL SCORE
      const totalScore =
        (skillMatch * 0.30) +
        (experienceScore * 0.25) +
        (managementScore * 0.25) +
        (workloadScore * 0.20);

      const reason = this.generateManagerReason(
        manager,
        skillMatch,
        experienceScore,
        managementScore,
        workloadScore
      );

      return {
        user: manager,
        score: Math.round(totalScore),
        breakdown: {
          skillMatch: Math.round(skillMatch),
          experienceScore: Math.round(experienceScore),
          managementScore: Math.round(managementScore),
          workloadScore: Math.round(workloadScore)
        },
        reason
      };
    });

    // Sort by score (highest first)
    return scored.sort((a, b) => b.score - a.score);
  }

  /**
   * Calculate how well manager's skills match project requirements
   */
  calculateSkillMatch(managerSkills, requiredSkills) {
    if (!requiredSkills || requiredSkills.length === 0) {
      return 75; // Default if no specific skills
    }

    const allSkills = [...(managerSkills.primary || []), ...(managerSkills.secondary || [])];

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
   * Generate human-readable assignment reason
   */
  generateManagerReason(manager, skillMatch, experience, management, workload) {
    const parts = [];

    if (skillMatch >= 80) {
      parts.push(`strong skill alignment (${Math.round(skillMatch)}%)`);
    } else if (skillMatch >= 60) {
      parts.push(`good skill alignment (${Math.round(skillMatch)}%)`);
    }

    if (manager.skills.expertise === 'Senior' || manager.skills.expertise === 'Lead') {
      parts.push(`extensive experience (${manager.skills.expertise} level)`);
    }

    if (manager.performanceMetrics.managementScore >= 85) {
      parts.push(`proven management track record (${manager.performanceMetrics.managementScore}/100)`);
    }

    if (workload >= 60) {
      parts.push(`good availability (${manager.capacity.currentProjects}/${manager.capacity.maxProjects} projects)`);
    }

    return `Selected ${manager.name} due to: ${parts.join(', ')}`;
  }

  /**
   * Get manager assignment options for manual override
   */
  async getManagerOptions(projectId) {
    try {
      const project = await ProjectHierarchy.findById(projectId);
      if (!project) {
        return { success: false, error: 'Project not found' };
      }

      const candidates = await UserHierarchy.find({ role: 'Manager' })
        .sort('-skills.expertise');

      const options = [];
      for (const candidate of candidates) {
        const scored = await this.scoreManagers([candidate], project);
        options.push({
          id: candidate._id,
          name: candidate.name,
          expertise: candidate.skills.expertise,
          score: scored[0].score,
          availability: candidate.capacity.currentProjects,
          maxCapacity: candidate.capacity.maxProjects
        });
      }

      return {
        success: true,
        options: options.sort((a, b) => b.score - a.score).slice(0, 10)
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * TEAM COMPOSITION ENGINE - AI-BASED TEAM MEMBER SELECTION
 * ═══════════════════════════════════════════════════════════════════════════
 */

class TeamCompositionEngine {
  /**
   * Suggest team members for a project
   */
  async suggestTeamMembers(projectId, targetSize = 5) {
    try {
      const project = await ProjectHierarchy.findById(projectId);
      if (!project) {
        return { success: false, error: 'Project not found' };
      }

      // Find available employees with required skills
      const employees = await UserHierarchy.find({ role: 'Employee' })
        .sort('-skills.expertise');

      const scored = employees
        .map(emp => {
          const score = this.scoreTeamMember(emp, project);
          return {
            user: emp,
            score: score.total,
            breakdown: score.breakdown,
            recommendation: score.recommendation
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, targetSize * 2); // Get top 2x target, filter below

      // Filter for only viable candidates
      const viable = scored.filter(emp => emp.score >= 60);

      // Select top members
      const recommended = viable.slice(0, targetSize);

      return {
        success: true,
        projectId,
        recommended: recommended.map(r => ({
          id: r.user._id,
          name: r.user.name,
          email: r.user.email,
          role: r.user.role,
          expertise: r.user.skills.expertise,
          score: r.score,
          breakdown: r.breakdown,
          recommendation: r.recommendation
        })),
        totalCandidates: scored.length,
        viableCandidates: viable.length
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Score a team member for a project
   */
  scoreTeamMember(employee, project) {
    // Calculate skill match
    const skillMatch = this.calculateSkillMatch(
      employee.skills,
      project.requirements.requiredSkills
    );

    // Calculate experience score
    const levelValue = { 'Junior': 25, 'Mid': 50, 'Senior': 75, 'Lead': 100 };
    const experienceScore = levelValue[employee.skills.expertise] || 50;

    // Calculate workload score
    const taskCapacity = employee.capacity.maxTasksPerMonth - employee.capacity.currentTasks;
    const workloadScore = (taskCapacity / employee.capacity.maxTasksPerMonth) * 100;

    // Calculate availability
    const availabilityScore = employee.isAvailable ? 100 : 0;

    // TOTAL
    const total =
      (skillMatch * 0.4) +
      (experienceScore * 0.25) +
      (workloadScore * 0.20) +
      (availabilityScore * 0.15);

    const recommendation = this.getTeamMemberRecommendation(
      employee,
      skillMatch
    );

    return {
      total: Math.round(total),
      breakdown: {
        skillMatch: Math.round(skillMatch),
        experience: Math.round(experienceScore),
        workload: Math.round(workloadScore),
        availability: Math.round(availabilityScore)
      },
      recommendation
    };
  }

  calculateSkillMatch(employeeSkills, requiredSkills) {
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

  getTeamMemberRecommendation(employee, skillMatch) {
    if (skillMatch >= 80) {
      return 'Highly recommended';
    } else if (skillMatch >= 60) {
      return 'Recommended';
    } else if (skillMatch >= 40) {
      return 'Consider for growth opportunity';
    } else {
      return 'Not recommended';
    }
  }
}

module.exports = {
  ManagerAssignmentEngine,
  TeamCompositionEngine
};
