import React, { useState, useEffect } from 'react';
import { taskAPI, handleAPIError, hierarchyHelpers } from '../../utils/hierarchyApi';
import './HierarchyStyles.css';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * TASK MANAGEMENT COMPONENT
 * ═══════════════════════════════════════════════════════════════════════════
 * Create tasks and assign them to team members with AI suggestions
 */

const TaskManagement = ({ projectId, managerId, teamMembers }) => {
  const [view, setView] = useState('create'); // 'create' or 'task-list'
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    requiredSkills: [],
    priority: 'Medium',
    dueDate: '',
    estimatedHours: ''
  });

  const [skillInput, setSkillInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [createdTask, setCreatedTask] = useState(null);
  const [assignmentOptions, setAssignmentOptions] = useState(null);
  const [selectedAssignee, setSelectedAssignee] = useState(null);

  // Handle form input
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // Add skill
  const handleAddSkill = () => {
    if (skillInput.trim() && !formData.requiredSkills.includes(skillInput)) {
      setFormData(prev => ({
        ...prev,
        requiredSkills: [...prev.requiredSkills, skillInput.trim()]
      }));
      setSkillInput('');
    }
  };

  // Remove skill
  const handleRemoveSkill = (skill) => {
    setFormData(prev => ({
      ...prev,
      requiredSkills: prev.requiredSkills.filter(s => s !== skill)
    }));
  };

  // Create task
  const handleCreateTask = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await taskAPI.createTask(
        projectId,
        {
          title: formData.title,
          description: formData.description,
          requiredSkills: formData.requiredSkills,
          priority: formData.priority,
          dueDate: formData.dueDate,
          estimatedHours: parseInt(formData.estimatedHours)
        },
        managerId
      );

      setSuccess(`✅ Task "${formData.title}" created!`);
      setCreatedTask(response.data);
      setView('assign');

      // Load assignment options
      loadAssignmentOptions(response.data.taskId);

      // Reset form
      setFormData({
        title: '',
        description: '',
        requiredSkills: [],
        priority: 'Medium',
        dueDate: '',
        estimatedHours: ''
      });
    } catch (err) {
      const apiError = handleAPIError(err);
      setError(`❌ ${apiError.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Load assignment options
  const loadAssignmentOptions = async (taskId) => {
    try {
      const response = await taskAPI.getAssignmentOptions(taskId);
      setAssignmentOptions(response.data);
      if (response.data.bestMatch) {
        setSelectedAssignee(response.data.bestMatch);
      }
    } catch (err) {
      console.error('Failed to load options:', err);
    }
  };

  // Assign task
  const handleAssignTask = async () => {
    if (!createdTask || !selectedAssignee) return;

    setLoading(true);
    setError(null);

    try {
      await taskAPI.assignTask(
        createdTask.taskId,
        managerId,
        selectedAssignee.userId,
        `Assigned to ${selectedAssignee.name}`
      );

      setSuccess(`✅ Task assigned to ${selectedAssignee.name}!`);

      // Reset
      setTimeout(() => {
        setCreatedTask(null);
        setAssignmentOptions(null);
        setSelectedAssignee(null);
        setView('create');
      }, 1500);
    } catch (err) {
      const apiError = handleAPIError(err);
      setError(`❌ ${apiError.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Priority colors
  const getPriorityColor = (priority) => {
    const colors = {
      'Low': '#10b981',
      'Medium': '#3b82f6',
      'High': '#f59e0b',
      'Critical': '#ef4444'
    };
    return colors[priority] || '#6b7280';
  };

  return (
    <div className="card task-management-card">
      <h3>✅ Task Management</h3>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* View Toggle */}
      <div className="view-toggle">
        <button
          className={`toggle-btn ${view === 'create' ? 'active' : ''}`}
          onClick={() => setView('create')}
        >
          ➕ Create Task
        </button>
        <button
          className={`toggle-btn ${view === 'task-list' ? 'active' : ''}`}
          onClick={() => setView('task-list')}
        >
          📋 Task List
        </button>
      </div>

      {/* CREATE TASK */}
      {view === 'create' && !createdTask && (
        <form onSubmit={handleCreateTask} className="task-form">
          <div className="form-group">
            <label htmlFor="title">Task Title *</label>
            <input
              id="title"
              type="text"
              name="title"
              value={formData.title}
              onChange={handleInputChange}
              placeholder="e.g., Build user authentication"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="description">Description</label>
            <textarea
              id="description"
              name="description"
              value={formData.description}
              onChange={handleInputChange}
              placeholder="Task details"
              rows="3"
            />
          </div>

          {/* Skills */}
          <div className="form-group">
            <label htmlFor="skillInput">Required Skills</label>
            <div className="skill-input-group">
              <input
                id="skillInput"
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSkill();
                  }
                }}
                placeholder="Type skill and press Enter"
              />
              <button
                type="button"
                onClick={handleAddSkill}
                className="btn btn-small"
              >
                Add
              </button>
            </div>

            <div className="skills-display">
              {formData.requiredSkills.map((skill) => (
                <span key={skill} className="skill-badge">
                  {skill}
                  <button
                    type="button"
                    onClick={() => handleRemoveSkill(skill)}
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Priority & Dates */}
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="priority">Priority *</label>
              <select
                id="priority"
                name="priority"
                value={formData.priority}
                onChange={handleInputChange}
              >
                <option value="Low">🟢 Low</option>
                <option value="Medium">🟡 Medium</option>
                <option value="High">🟠 High</option>
                <option value="Critical">🔴 Critical</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="dueDate">Due Date *</label>
              <input
                id="dueDate"
                type="date"
                name="dueDate"
                value={formData.dueDate}
                onChange={handleInputChange}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="estimatedHours">Est. Hours *</label>
              <input
                id="estimatedHours"
                type="number"
                name="estimatedHours"
                value={formData.estimatedHours}
                onChange={handleInputChange}
                placeholder="40"
                min="0"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !formData.title || !formData.dueDate}
            className="btn btn-primary btn-large"
          >
            {loading ? '⏳ Creating...' : '✅ Create Task'}
          </button>
        </form>
      )}

      {/* ASSIGN TASK */}
      {createdTask && (
        <div className="assignment-section">
          <h4>Task Created! Now Assign It</h4>
          <div className="task-summary">
            <p><strong>{createdTask.title}</strong></p>
            <p className="text-muted">{createdTask.title}</p>
          </div>

          {assignmentOptions ? (
            <>
              <h5>AI-Recommended Assignees</h5>
              <div className="assignee-options">
                {assignmentOptions.suggestions.slice(0, 5).map((option, idx) => (
                  <div
                    key={idx}
                    className={`assignee-card ${selectedAssignee?.userId === option.userId ? 'selected' : ''}`}
                    onClick={() => setSelectedAssignee(option)}
                  >
                    <div className="assignee-header">
                      <h5>{option.name}</h5>
                      <span className="score">{option.score}/100</span>
                    </div>
                    <p className="text-muted">{option.email}</p>
                    <p className="recommendation">{option.reason}</p>
                  </div>
                ))}
              </div>

              <div className="assignment-actions">
                <button
                  onClick={handleAssignTask}
                  disabled={loading}
                  className="btn btn-success btn-large"
                >
                  {loading ? '⏳ Assigning...' : `✅ Assign to ${selectedAssignee?.name}`}
                </button>
                <button
                  onClick={() => setCreatedTask(null)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <p>⏳ Loading assignment options...</p>
          )}
        </div>
      )}

      {/* TASK LIST */}
      {view === 'task-list' && (
        <div className="task-list-section">
          <p className="text-muted">Task list view would load from database</p>
          <p className="text-small">This would display all tasks created in this project with their status</p>
        </div>
      )}
    </div>
  );
};

export default TaskManagement;
