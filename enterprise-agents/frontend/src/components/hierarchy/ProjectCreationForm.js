import React, { useState, useEffect } from 'react';
import { projectAPI, handleAPIError, hierarchyHelpers } from '../../utils/hierarchyApi';
import './HierarchyStyles.css';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PROJECT CREATION FORM COMPONENT
 * ═══════════════════════════════════════════════════════════════════════════
 * Admin creates new project with initial parameters
 */

const ProjectCreationForm = ({ onProjectCreated, adminId }) => {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    requiredSkills: [],
    minExperienceLevel: 'Mid',
    startDate: new Date().toISOString().split('T')[0],
    endDate: ''
  });

  const [skillInput, setSkillInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Handle form input changes
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // Add skill to required skills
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

  // Submit form
  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const payload = {
        name: formData.name,
        description: formData.description,
        adminId,
        requiredSkills: formData.requiredSkills,
        minExperienceLevel: formData.minExperienceLevel,
        timeline: {
          startDate: formData.startDate,
          endDate: formData.endDate || null
        }
      };

      const response = await projectAPI.createProject(payload);

      setSuccess(`✅ Project "${formData.name}" created successfully!`);
      onProjectCreated(response.data);

      // Reset form
      setFormData({
        name: '',
        description: '',
        requiredSkills: [],
        minExperienceLevel: 'Mid',
        startDate: new Date().toISOString().split('T')[0],
        endDate: ''
      });
    } catch (err) {
      const apiError = handleAPIError(err);
      setError(`❌ ${apiError.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="form-container project-creation-form">
      <h2>📋 Create New Project</h2>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <form onSubmit={handleSubmit}>
        {/* Project Name */}
        <div className="form-group">
          <label htmlFor="name">Project Name *</label>
          <input
            id="name"
            type="text"
            name="name"
            value={formData.name}
            onChange={handleInputChange}
            placeholder="e.g., Enterprise Dashboard Redesign"
            required
          />
        </div>

        {/* Description */}
        <div className="form-group">
          <label htmlFor="description">Description</label>
          <textarea
            id="description"
            name="description"
            value={formData.description}
            onChange={handleInputChange}
            placeholder="Project details and objectives"
            rows="3"
          />
        </div>

        {/* Required Skills */}
        <div className="form-group">
          <label htmlFor="skillInput">Required Skills *</label>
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
              Add Skill
            </button>
          </div>

          {/* Skills Display */}
          <div className="skills-display">
            {formData.requiredSkills.map((skill) => (
              <span key={skill} className="skill-badge">
                {skill}
                <button
                  type="button"
                  onClick={() => handleRemoveSkill(skill)}
                  aria-label={`Remove ${skill}`}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>

          {formData.requiredSkills.length === 0 && skillInput === '' && (
            <p className="text-muted">No skills added yet</p>
          )}
        </div>

        {/* Experience Level */}
        <div className="form-group">
          <label htmlFor="minExperienceLevel">Minimum Experience Level *</label>
          <select
            id="minExperienceLevel"
            name="minExperienceLevel"
            value={formData.minExperienceLevel}
            onChange={handleInputChange}
          >
            <option value="Junior">Junior</option>
            <option value="Mid">Mid (Default)</option>
            <option value="Senior">Senior</option>
            <option value="Lead">Lead</option>
          </select>
        </div>

        {/* Dates */}
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="startDate">Start Date *</label>
            <input
              id="startDate"
              type="date"
              name="startDate"
              value={formData.startDate}
              onChange={handleInputChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="endDate">End Date</label>
            <input
              id="endDate"
              type="date"
              name="endDate"
              value={formData.endDate}
              onChange={handleInputChange}
            />
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={loading || !formData.name || formData.requiredSkills.length === 0}
          className="btn btn-primary btn-large"
        >
          {loading ? '⏳ Creating Project...' : '✅ Create Project'}
        </button>
      </form>

      {/* Info Box */}
      <div className="info-box">
        <p><strong>Next step:</strong> After creation, a manager will be assigned automatically using AI-based evaluation.</p>
      </div>
    </div>
  );
};

export default ProjectCreationForm;
