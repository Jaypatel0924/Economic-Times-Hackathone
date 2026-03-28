/**
 * ═══════════════════════════════════════════════════════════════════════════
 * HIERARCHY API UTILITIES - Frontend API Integration
 * ═══════════════════════════════════════════════════════════════════════════
 * Wrapper functions for all hierarchical project management endpoints
 */

import api from './api';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PROJECT MANAGEMENT ENDPOINTS
 * ═══════════════════════════════════════════════════════════════════════════
 */

export const projectAPI = {
  // Create a new project
  createProject: (projectData) => 
    api.post('/projects', projectData),

  // Get available managers for project assignment
  getAvailableManagers: () =>
    api.get('/projects/managers/list'),

  // Assign manager to project (AI-based)
  assignManager: (projectId, adminId, preferredManagerId = null) =>
    api.post(`/projects/${projectId}/assign-manager`, {
      adminId,
      preferredManagerId
    }),

  // Get team member suggestions for project
  suggestTeamMembers: (projectId, targetSize = 5) =>
    api.get(`/projects/${projectId}/team/suggest`, {
      params: { targetSize }
    }),

  // Add team member to project
  addTeamMember: (projectId, userId, role, allocationPercentage, managerId) =>
    api.post(`/projects/${projectId}/team/add`, {
      userId,
      role,
      allocationPercentage,
      managerId
    }),

  // Get project hierarchy
  getProjectHierarchy: (projectId) =>
    api.get(`/projects/${projectId}/hierarchy`),

  // Get project audit trail
  getProjectAudit: (projectId) =>
    api.get(`/projects/${projectId}/audit`),

  // List all projects
  getAllProjects: () =>
    api.get('/projects'),

  // Get single project details
  getProjectDetails: (projectId) =>
    api.get(`/projects/${projectId}`),

  // Update project status
  updateProjectStatus: (projectId, status) =>
    api.put(`/projects/${projectId}/status`, { status })
};

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * TASK MANAGEMENT ENDPOINTS
 * ═══════════════════════════════════════════════════════════════════════════
 */

export const taskAPI = {
  // Create task in project
  createTask: (projectId, taskData, managerId) =>
    api.post(`/projects/${projectId}/tasks`, {
      ...taskData,
      managerId
    }),

  // Get assignment options for task
  getAssignmentOptions: (taskId) =>
    api.get(`/tasks/${taskId}/options`),

  // Assign task to employee
  assignTask: (taskId, managerId, assignToUserId = null, notes = '') =>
    api.post(`/tasks/${taskId}/assign`, {
      managerId,
      assignToUserId,
      notes
    }),

  // Update task status
  updateTaskStatus: (taskId, status, updatedBy) =>
    api.patch(`/tasks/${taskId}/status`, {
      status,
      updatedBy
    }),

  // Perform task - Update status (restricted to employees/managers only)
  performTask: (taskId, status, completionNote = '', completionFile = null) =>
    api.post(`/tasks/${taskId}/perform`, {
      status,
      completionNote,
      completionFile
    }),

  // Get task hierarchy
  getTaskHierarchy: (taskId) =>
    api.get(`/tasks/${taskId}/hierarchy`),

  // Get task audit trail
  getTaskAudit: (taskId) =>
    api.get(`/tasks/${taskId}/audit`)
};

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * HELPER FUNCTIONS
 * ═══════════════════════════════════════════════════════════════════════════
 */

export const hierarchyHelpers = {
  // Format score for display
  formatScore: (score) => {
    if (score >= 85) return { text: '🟢 Excellent', color: '#10b981' };
    if (score >= 70) return { text: '🟡 Good', color: '#f59e0b' };
    if (score >= 50) return { text: '🟠 Fair', color: '#f97316' };
    return { text: '🔴 Low', color: '#ef4444' };
  },

  // Format score breakdown
  formatScoreBreakdown: (breakdown) => {
    return {
      skillMatch: breakdown.skillMatch || 0,
      experience: breakdown.experience || breakdown.experienceScore || 0,
      workload: breakdown.workload || 0,
      availability: breakdown.availability || 0,
      management: breakdown.managementScore || 0
    };
  },

  // Get score percentage
  getScorePercentage: (score) => {
    return Math.min(100, Math.max(0, score));
  },

  // Format person object
  formatPerson: (person) => {
    return {
      id: person._id || person.id,
      name: person.name,
      email: person.email,
      role: person.role,
      expertise: person.expertise || person.skills?.expertise
    };
  }
};

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ERROR HANDLING
 * ═══════════════════════════════════════════════════════════════════════════
 */

export const handleAPIError = (error) => {
  if (error.response) {
    // Server responded with error status
    return {
      status: error.response.status,
      message: error.response.data.error || error.response.data.message || 'Server error',
      data: error.response.data
    };
  } else if (error.request) {
    // Request made but no response
    return {
      status: 0,
      message: 'No response from server'
    };
  } else {
    // Error in request setup
    return {
      status: 0,
      message: error.message || 'Request error'
    };
  }
};

export default {
  projectAPI,
  taskAPI,
  hierarchyHelpers,
  handleAPIError
};
