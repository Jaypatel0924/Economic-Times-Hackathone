// ============================================
// routes/skillsRoutes.js — Skills Management API
// ============================================
const express = require('express');
const router = express.Router();

// Note: skillsManagementSystem module was removed as it was redundant
// Skill matching is handled by smartAssignmentService instead

// In-memory storage (in production, use a real database)
const employeeSkills = {};

/**
 * GET /api/skills/employees/:employeeId
 * Retrieve all skills for an employee
 */
router.get('/employees/:employeeId', (req, res) => {
  const { employeeId } = req.params;
  try {
    const skills = employeeSkills[employeeId] || {
      employeeId,
      skills: [],
      endorsements: {},
      certifications: [],
      lastUpdated: null
    };
    res.json(skills);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve skills', details: err.message });
  }
});

/**
 * POST /api/skills/employees/:employeeId
 * Add a skill to an employee
 */
router.post('/employees/:employeeId', (req, res) => {
  const { employeeId } = req.params;
  const { skillName, proficiency, category, yearsExperience } = req.body;

  try {
    if (!employeeSkills[employeeId]) {
      employeeSkills[employeeId] = {
        employeeId,
        skills: [],
        endorsements: {},
        certifications: [],
        lastUpdated: new Date()
      };
    }

    const skillEntry = {
      id: Date.now().toString(),
      skillName,
      proficiency: parseInt(proficiency) || 1,
      category,
      yearsExperience: parseInt(yearsExperience) || 0,
      verified: false,
      addedDate: new Date(),
      lastUsed: new Date()
    };

    employeeSkills[employeeId].skills.push(skillEntry);
    employeeSkills[employeeId].endorsements[skillEntry.id] = [];
    employeeSkills[employeeId].lastUpdated = new Date();

    res.json({
      success: true,
      message: `Skill "${skillName}" added successfully`,
      skill: skillEntry,
      totalSkills: employeeSkills[employeeId].skills.length
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add skill', details: err.message });
  }
});

/**
 * PUT /api/skills/employees/:employeeId/:skillId
 * Update skill proficiency level
 */
router.put('/employees/:employeeId/:skillId', (req, res) => {
  const { employeeId, skillId } = req.params;
  const { proficiency } = req.body;

  try {
    if (!employeeSkills[employeeId]) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const skill = employeeSkills[employeeId].skills.find(s => s.id === skillId);
    if (!skill) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    skill.proficiency = parseInt(proficiency) || 1;
    skill.lastUsed = new Date();
    employeeSkills[employeeId].lastUpdated = new Date();

    res.json({
      success: true,
      message: `Skill proficiency updated to level ${proficiency}`,
      skill
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update skill', details: err.message });
  }
});

/**
 * DELETE /api/skills/employees/:employeeId/:skillId
 * Remove a skill from an employee
 */
router.delete('/employees/:employeeId/:skillId', (req, res) => {
  const { employeeId, skillId } = req.params;

  try {
    if (!employeeSkills[employeeId]) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const initialLength = employeeSkills[employeeId].skills.length;
    employeeSkills[employeeId].skills = employeeSkills[employeeId].skills.filter(s => s.id !== skillId);

    if (employeeSkills[employeeId].skills.length === initialLength) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    delete employeeSkills[employeeId].endorsements[skillId];
    employeeSkills[employeeId].lastUpdated = new Date();

    res.json({
      success: true,
      message: 'Skill removed successfully',
      remainingSkills: employeeSkills[employeeId].skills.length
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete skill', details: err.message });
  }
});

/**
 * POST /api/skills/employees/:employeeId/:skillId/verify
 * Manager verification of a skill
 */
router.post('/employees/:employeeId/:skillId/verify', (req, res) => {
  const { employeeId, skillId } = req.params;

  try {
    if (!employeeSkills[employeeId]) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const skill = employeeSkills[employeeId].skills.find(s => s.id === skillId);
    if (!skill) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    skill.verified = true;
    employeeSkills[employeeId].lastUpdated = new Date();

    res.json({
      success: true,
      message: `Skill "${skill.skillName}" verified by manager`,
      skill
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to verify skill', details: err.message });
  }
});

/**
 * POST /api/skills/employees/:employeeId/:skillId/endorse
 * Peer endorsement of a skill
 */
router.post('/employees/:employeeId/:skillId/endorse', (req, res) => {
  const { employeeId, skillId } = req.params;
  const { endorsedBy } = req.body;

  try {
    if (!employeeSkills[employeeId]) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const skill = employeeSkills[employeeId].skills.find(s => s.id === skillId);
    if (!skill) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    if (!employeeSkills[employeeId].endorsements[skillId]) {
      employeeSkills[employeeId].endorsements[skillId] = [];
    }

    if (!employeeSkills[employeeId].endorsements[skillId].includes(endorsedBy)) {
      employeeSkills[employeeId].endorsements[skillId].push(endorsedBy);
    }

    employeeSkills[employeeId].lastUpdated = new Date();

    res.json({
      success: true,
      message: 'Skill endorsed successfully',
      endorsementCount: employeeSkills[employeeId].endorsements[skillId].length,
      skill
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to endorse skill', details: err.message });
  }
});

/**
 * POST /api/skills/employees/:employeeId/certifications
 * Add a certification
 */
router.post('/employees/:employeeId/certifications', (req, res) => {
  const { employeeId } = req.params;
  const { certificationName, issuer, issueDate, expiryDate, credentialId } = req.body;

  try {
    if (!employeeSkills[employeeId]) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const certification = {
      id: Date.now().toString(),
      certificationName,
      issuer,
      issueDate,
      expiryDate,
      credentialId,
      addedDate: new Date()
    };

    employeeSkills[employeeId].certifications.push(certification);
    employeeSkills[employeeId].lastUpdated = new Date();

    res.json({
      success: true,
      message: 'Certification added successfully',
      certification,
      totalCertifications: employeeSkills[employeeId].certifications.length
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add certification', details: err.message });
  }
});

/**
 * POST /api/skills/match
 * Calculate skill match score between employee and required skills
 * NOTE: Functionality replaced by smartAssignmentService.calculateSkillMatchScore
 */
router.post('/match', (req, res) => {
  res.json({
    success: false,
    error: 'Skill matching is now handled by the smartAssignmentService. Use /api/smart-assign endpoint instead.'
  });
});

/**
 * POST /api/skills/team-gap-analysis
 * Analyze skill gaps across a team
 * NOTE: Functionality replaced by team analysis in smartAssignmentService
 */
router.post('/team-gap-analysis', (req, res) => {
  res.json({
    success: false,
    error: 'Team gap analysis is now handled by smartAssignmentService. Use /api/assignments/gap-analysis endpoint instead.'
  });
});

/**
 * POST /api/skills/employees/:employeeId/log-usage
 * Log skill usage in a project/task
 */
router.post('/employees/:employeeId/log-usage', (req, res) => {
  const { employeeId } = req.params;
  const { skillName, taskId, projectId, difficulty } = req.body;

  try {
    if (!employeeSkills[employeeId]) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const logEntry = {
      id: Date.now().toString(),
      skillName,
      taskId,
      projectId,
      difficulty,
      loggedDate: new Date()
    };

    // Track skill development
    const skill = employeeSkills[employeeId].skills.find(s => s.skillName === skillName);
    if (skill) {
      skill.lastUsed = new Date();
    }

    employeeSkills[employeeId].lastUpdated = new Date();

    res.json({
      success: true,
      message: 'Skill usage logged successfully',
      logEntry
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to log skill usage', details: err.message });
  }
});

/**
 * GET /api/skills/summary/:employeeId
 * Get a summary of employee skills
 */
router.get('/summary/:employeeId', (req, res) => {
  const { employeeId } = req.params;

  try {
    if (!employeeSkills[employeeId]) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const profile = employeeSkills[employeeId];
    const verifiedCount = profile.skills.filter(s => s.verified).length;
    const expertCount = profile.skills.filter(s => s.proficiency === 4).length;
    const totalEndorsements = Object.values(profile.endorsements).reduce((sum, arr) => sum + arr.length, 0);

    res.json({
      success: true,
      employeeId,
      summary: {
        totalSkills: profile.skills.length,
        verifiedSkills: verifiedCount,
        expertSkills: expertCount,
        totalCertifications: profile.certifications.length,
        totalEndorsements,
        lastUpdated: profile.lastUpdated,
        skillsByCategory: profile.skills.reduce((acc, skill) => {
          if (!acc[skill.category]) acc[skill.category] = 0;
          acc[skill.category]++;
          return acc;
        }, {})
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve summary', details: err.message });
  }
});

module.exports = router;
