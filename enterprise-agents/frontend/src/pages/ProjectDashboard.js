import React, { useState, useEffect } from 'react';
import HierarchyViewer from '../components/hierarchy/HierarchyViewer';
import AgentInsights from '../components/insights/AgentInsights';
import StatisticsDashboard from '../components/statistics/StatisticsDashboard';
import { projectAPI, handleAPIError } from '../utils/hierarchyApi';
import './ProjectDashboard.css';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PROJECT DASHBOARD PAGE
 * ═══════════════════════════════════════════════════════════════════════════
 * Comprehensive unified view of project hierarchy, AI insights, and metrics
 */

const ProjectDashboard = ({ projectId: propProjectId }) => {
  const [projectId, setProjectId] = useState(propProjectId || null);
  const [selectedTab, setSelectedTab] = useState('overview');
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [managers, setManagers] = useState([]);
  const [loadingManagers, setLoadingManagers] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    startDate: '',
    endDate: '',
    manager: ''
  });

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (showCreateForm) {
      fetchAvailableManagers();
    }
  }, [showCreateForm]);

  const loadProjects = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await projectAPI.getAllProjects();
      setProjects(response.data || []);
      
      // Auto-select first project if none selected
      if (!projectId && response.data && response.data.length > 0) {
        setProjectId(response.data[0].id || response.data[0]._id);
      }
    } catch (err) {
      const apiError = handleAPIError(err);
      setError(`Failed to load projects: ${apiError.message}`);
    } finally {
      setLoading(false);
    }
  };

  const fetchAvailableManagers = async () => {
    setLoadingManagers(true);
    try {
      const response = await projectAPI.getAvailableManagers();
      setManagers(response.data?.managers || []);
    } catch (err) {
      const apiError = handleAPIError(err);
      console.error('Failed to load managers:', apiError.message);
    } finally {
      setLoadingManagers(false);
    }
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      alert('Project name is required');
      return;
    }

    setCreateLoading(true);
    try {
      const response = await projectAPI.createProject(formData);
      const newProject = response.data?.project || response.data;
      setProjects([...projects, newProject]);
      setProjectId(newProject.id || newProject._id);
      setFormData({ name: '', description: '', startDate: '', endDate: '', manager: '' });
      setShowCreateForm(false);
      alert('✅ Project created successfully!');
    } catch (err) {
      const apiError = handleAPIError(err);
      alert(`❌ Failed to create project: ${apiError.message}`);
    } finally {
      setCreateLoading(false);
    }
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  if (loading) {
    return (
      <div className="dashboard-container">
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Loading Enterprise Project Dashboard...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dashboard-container">
        <div className="error-state">
          <p className="error-icon">⚠️</p>
          <p className="error-message">{error}</p>
          <button onClick={loadProjects} className="retry-btn">
            🔄 Retry
          </button>
        </div>
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="dashboard-container">
        {showCreateForm ? (
          <div className="create-project-panel">
            <h2>📝 Create New Project</h2>
            <form onSubmit={handleCreateProject} className="create-form">
              <div className="form-group">
                <label>Project Name *</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleFormChange}
                  placeholder="Enter project name"
                  required
                />
              </div>

              <div className="form-group">
                <label>Description</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleFormChange}
                  placeholder="Enter project description"
                  rows="3"
                />
              </div>

              <div className="form-group">
                <label>Project Manager</label>
                <select
                  name="manager"
                  value={formData.manager}
                  onChange={handleFormChange}
                  disabled={loadingManagers}
                  className="manager-select"
                >
                  <option value="">
                    {loadingManagers ? '⏳ Loading managers...' : '— Select a manager —'}
                  </option>
                  {managers.map(mgr => (
                    <option key={mgr.id} value={mgr.id}>
                      {mgr.name} ({mgr.role}) {mgr.available ? '✓' : '(Busy)'}
                    </option>
                  ))}
                </select>
                {managers.length === 0 && !loadingManagers && (
                  <small style={{color: '#999', marginTop: '0.25rem'}}>No managers available</small>
                )}
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Start Date</label>
                  <input
                    type="date"
                    name="startDate"
                    value={formData.startDate}
                    onChange={handleFormChange}
                  />
                </div>
                <div className="form-group">
                  <label>End Date</label>
                  <input
                    type="date"
                    name="endDate"
                    value={formData.endDate}
                    onChange={handleFormChange}
                  />
                </div>
              </div>

              <div className="form-actions">
                <button type="submit" disabled={createLoading} className="btn-primary">
                  {createLoading ? '⏳ Creating...' : '✓ Create Project'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="btn-secondary"
                >
                  ✕ Cancel
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="empty-state">
            <p className="empty-icon">📭</p>
            <p className="empty-message">No projects available</p>
            <p className="empty-subtext">Create a project to get started</p>
            <button onClick={() => setShowCreateForm(true)} className="btn-create-project">
              + Create Project
            </button>
          </div>
        )}
      </div>
    );
  }

  const selectedProject = projects.find(p => (p.id || p._id) === projectId);

  return (
    <div className="dashboard-container">
      {/* Create Project Modal */}
      {showCreateForm && (
        <div className="modal-overlay" onClick={() => setShowCreateForm(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>📝 Create New Project</h2>
              <button type="button" className="modal-close-btn" onClick={() => setShowCreateForm(false)}>✕</button>
            </div>
            <form onSubmit={handleCreateProject} className="create-project-form">
              <div className="form-group">
                <label>Project Name *</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleFormChange}
                  placeholder="e.g., Customer Portal Redesign"
                  required
                />
              </div>

              <div className="form-group">
                <label>Description</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleFormChange}
                  placeholder="Enter project description"
                  rows="3"
                />
              </div>

              <div className="form-group">
                <label>Project Manager</label>
                <select
                  name="manager"
                  value={formData.manager}
                  onChange={handleFormChange}
                  disabled={loadingManagers}
                  className="manager-select"
                >
                  <option value="">
                    {loadingManagers ? '⏳ Loading managers...' : '— Select a manager —'}
                  </option>
                  {managers.map(mgr => (
                    <option key={mgr.id} value={mgr.id}>
                      {mgr.name} ({mgr.role}) {mgr.available ? '✓' : '(Busy)'}
                    </option>
                  ))}
                </select>
                {managers.length === 0 && !loadingManagers && (
                  <small style={{color: '#999', marginTop: '0.25rem'}}>No managers available</small>
                )}
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Start Date</label>
                  <input
                    type="date"
                    name="startDate"
                    value={formData.startDate}
                    onChange={handleFormChange}
                  />
                </div>
                <div className="form-group">
                  <label>End Date</label>
                  <input
                    type="date"
                    name="endDate"
                    value={formData.endDate}
                    onChange={handleFormChange}
                  />
                </div>
              </div>

              <div className="form-actions">
                <button type="submit" disabled={createLoading} className="modal-btn modal-btn-primary">
                  {createLoading ? '⏳ Creating...' : '✓ Create Project'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="modal-btn modal-btn-secondary"
                >
                  ✕ Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="dashboard-header">
        <div className="header-content">
          <h1>🏢 Enterprise Project Dashboard</h1>
          <p className="header-subtitle">Advanced project hierarchy, AI insights, and analytics</p>
        </div>

        <div className="header-actions">
          <button onClick={() => setShowCreateForm(true)} className="btn btn-primary btn-create">
            + Create Project
          </button>
        </div>

        {/* Project Selector */}
        <div className="project-selector-wrapper">
          <select
            value={projectId || ''}
            onChange={(e) => setProjectId(e.target.value)}
            className="project-selector"
          >
            <option value="">Select a project...</option>
            {projects.map(project => (
              <option key={project.id || project._id} value={project.id || project._id}>
                {project.name} {project.status && `[${project.status}]`}
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* Tab Navigation */}
      {projectId && (
        <>
          <div className="tab-navigation">
            <button
              className={`nav-tab ${selectedTab === 'overview' ? 'active' : ''}`}
              onClick={() => setSelectedTab('overview')}
            >
              📊 Overview
            </button>
            <button
              className={`nav-tab ${selectedTab === 'hierarchy' ? 'active' : ''}`}
              onClick={() => setSelectedTab('hierarchy')}
            >
              🏗️ Hierarchy
            </button>
            <button
              className={`nav-tab ${selectedTab === 'insights' ? 'active' : ''}`}
              onClick={() => setSelectedTab('insights')}
            >
              🤖 AI Insights
            </button>
            <button
              className={`nav-tab ${selectedTab === 'statistics' ? 'active' : ''}`}
              onClick={() => setSelectedTab('statistics')}
            >
              📈 Analytics
            </button>
          </div>

          {/* Tab Content */}
          <main className="dashboard-main">
            {/* Overview Tab */}
            {selectedTab === 'overview' && (
              <div className="tab-pane">
                <div className="overview-grid">
                  <div className="overview-section">
                    <h2>📋 Project Summary</h2>
                    {selectedProject && (
                      <div className="project-summary">
                        <div className="summary-item">
                          <span className="summary-label">Project Name</span>
                          <span className="summary-value">{selectedProject.name}</span>
                        </div>
                        <div className="summary-item">
                          <span className="summary-label">Status</span>
                          <span className={`summary-value status-${selectedProject.status?.toLowerCase()}`}>
                            {selectedProject.status}
                          </span>
                        </div>
                        {selectedProject.progress && (
                          <div className="summary-item">
                            <span className="summary-label">Progress</span>
                            <div className="progress-display">
                              <div className="progress-bar">
                                <div
                                  className="progress-fill"
                                  style={{ width: `${selectedProject.progress}%` }}
                                />
                              </div>
                              <span className="progress-text">{selectedProject.progress}%</span>
                            </div>
                          </div>
                        )}
                        {selectedProject.description && (
                          <div className="summary-item">
                            <span className="summary-label">Description</span>
                            <span className="summary-value description">{selectedProject.description}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="overview-section">
                    <h2>⚡ Quick Stats</h2>
                    <div className="quick-stats">
                      <div className="stat-box">
                        <span className="stat-label">Team Members</span>
                        <span className="stat-number">
                          {selectedProject?.teamSize || 0}
                        </span>
                      </div>
                      <div className="stat-box">
                        <span className="stat-label">Active Tasks</span>
                        <span className="stat-number">
                          {selectedProject?.activeTaskCount || 0}
                        </span>
                      </div>
                      <div className="stat-box">
                        <span className="stat-label">AI Decisions</span>
                        <span className="stat-number">
                          {selectedProject?.decisionCount || 0}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Compact sections */}
                <div className="overview-compact">
                  <div className="compact-card">
                    <h3>🎯 Next Steps</h3>
                    <ul className="action-list">
                      <li className="action-item">Assign team members to tasks</li>
                      <li className="action-item">Review AI recommendations</li>
                      <li className="action-item">Monitor SLA compliance</li>
                      <li className="action-item">Schedule team meeting</li>
                    </ul>
                  </div>

                  <div className="compact-card">
                    <h3>📌 Key Metrics</h3>
                    <div className="metrics-mini">
                      <div className="metric-mini">
                        <span className="metric-label">Efficiency</span>
                        <span className="metric-value">95%</span>
                      </div>
                      <div className="metric-mini">
                        <span className="metric-label">On-Time</span>
                        <span className="metric-value">88%</span>
                      </div>
                      <div className="metric-mini">
                        <span className="metric-label">Quality</span>
                        <span className="metric-value">92%</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Hierarchy Tab */}
            {selectedTab === 'hierarchy' && (
              <div className="tab-pane">
                <HierarchyViewer projectId={projectId} />
              </div>
            )}

            {/* AI Insights Tab */}
            {selectedTab === 'insights' && (
              <div className="tab-pane">
                <AgentInsights projectId={projectId} />
              </div>
            )}

            {/* Analytics Tab */}
            {selectedTab === 'statistics' && (
              <div className="tab-pane">
                <StatisticsDashboard projectId={projectId} />
              </div>
            )}
          </main>
        </>
      )}
    </div>
  );
};

export default ProjectDashboard;
