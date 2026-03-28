import React, { useState, useEffect } from 'react';
import { projectAPI, handleAPIError } from '../../utils/hierarchyApi';
import './StatisticsStyles.css';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PROJECT STATISTICS & METRICS DASHBOARD
 * ═══════════════════════════════════════════════════════════════════════════
 * Display key performance indicators and project metrics
 */

const StatisticsDashboard = ({ projectId }) => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusModal, setStatusModal] = useState({ open: false, newStatus: '' });
  const [updating, setUpdating] = useState(false);

  const STATUS_OPTIONS = ['Planning', 'In Progress', 'On Hold', 'Completed', 'Cancelled'];

  useEffect(() => {
    loadStatistics();
  }, [projectId]);

  const loadStatistics = async () => {
    setLoading(true);
    setError(null);

    try {
      // Fetch multiple data sources
      const [hierarchyRes, auditRes] = await Promise.all([
        projectAPI.getProjectHierarchy(projectId),
        projectAPI.getProjectAudit(projectId)
      ]);

      const hierarchy = hierarchyRes.data;
      const auditTrail = auditRes.data.auditTrail;

      // Calculate statistics
      const calculatedStats = {
        projectName: hierarchy.name,
        status: hierarchy.status,
        progress: hierarchy.progress,
        
        // Team statistics
        teamSize: hierarchy.hierarchy.teamMembers.length,
        hasManager: !!hierarchy.hierarchy.manager,
        hasOwner: !!hierarchy.hierarchy.owner,
        totalAllocation: hierarchy.hierarchy.teamMembers.reduce((sum, m) => sum + (m.allocationPercentage || 0), 0),
        
        // Hierarchy statistics
        hierarchyLevels: getHierarchyLevels(hierarchy),
        
        // Audit trail statistics
        totalDecisions: auditTrail.length,
        decisionsByType: groupDecisionsByType(auditTrail),
        decisionsByAgent: groupDecisionsByAgent(auditTrail),
        recentDecisions: auditTrail.slice(-5).reverse(),
        
        // Timeline
        startDate: hierarchy.timeline?.startDate,
        endDate: hierarchy.timeline?.endDate,
        daysElapsed: calculateDaysElapsed(hierarchy.timeline?.startDate),
        
        // Requirements
        requiredSkills: hierarchy.requirements?.requiredSkills || [],
        minExperienceLevel: hierarchy.requirements?.minExperienceLevel || 'N/A',
      };

      setStats(calculatedStats);
    } catch (err) {
      const apiError = handleAPIError(err);
      setError(`Failed to load statistics: ${apiError.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async () => {
    if (!statusModal.newStatus) {
      alert('Please select a status');
      return;
    }

    setUpdating(true);
    try {
      const result = await projectAPI.updateProjectStatus(projectId, statusModal.newStatus);
      
      // Update stats with new status
      setStats(prev => ({
        ...prev,
        status: statusModal.newStatus
      }));

      setStatusModal({ open: false, newStatus: '' });
      alert(`✅ Project status updated to "${statusModal.newStatus}"`);
    } catch (err) {
      const apiError = handleAPIError(err);
      alert(`❌ Failed to update status: ${apiError.message}`);
    } finally {
      setUpdating(false);
    }
  };

  const getHierarchyLevels = (hierarchy) => {
    const levels = [];
    if (hierarchy.hierarchy.admin) levels.push('Admin');
    if (hierarchy.hierarchy.owner) levels.push('Owner');
    if (hierarchy.hierarchy.manager) levels.push('Manager');
    if (hierarchy.hierarchy.teamMembers.length > 0) levels.push('Team');
    return levels;
  };

  const groupDecisionsByType = (auditTrail) => {
    const grouped = {};
    auditTrail.forEach(log => {
      const action = log.action || 'Other';
      grouped[action] = (grouped[action] || 0) + 1;
    });
    return grouped;
  };

  const groupDecisionsByAgent = (auditTrail) => {
    const grouped = {
      onboarding: 0,
      orchestrator: 0,
      sla: 0,
      meeting: 0,
      errorHandling: 0,
      other: 0
    };

    auditTrail.forEach(log => {
      const entityName = log.entityName?.toLowerCase() || '';
      if (entityName.includes('onboard')) grouped.onboarding++;
      else if (entityName.includes('meeting')) grouped.meeting++;
      else if (entityName.includes('sla')) grouped.sla++;
      else if (entityName.includes('error')) grouped.errorHandling++;
      else if (entityName.includes('orchestr')) grouped.orchestrator++;
      else grouped.other++;
    });

    return grouped;
  };

  const calculateDaysElapsed = (startDate) => {
    if (!startDate) return 0;
    const start = new Date(startDate);
    const today = new Date();
    return Math.floor((today - start) / (1000 * 60 * 60 * 24));
  };

  if (loading) return <div className="stat-card"><p>⏳ Loading Statistics...</p></div>;
  if (error) return <div className="stat-card alert alert-error">{error}</div>;
  if (!stats) return <div className="stat-card"><p>No statistics available</p></div>;

  return (
    <div className="statistics-container">
      {/* Header */}
      <div className="statistics-header">
        <h2>📊 Project Statistics & Metrics</h2>
        <p>{stats.projectName}</p>
      </div>

      {/* Primary Metrics Grid */}
      <div className="metrics-grid primary-metrics">
        {/* Project Status */}
        <div className="metric-card status-card">
          <div className="metric-icon">📋</div>
          <div className="metric-content">
            <h4>Project Status</h4>
            <div className="metric-value-large">{stats.status}</div>
            <div className="metric-bar">
              <div
                className="metric-fill"
                style={{
                  width: `${stats.progress}%`,
                  background: getProgressColor(stats.progress)
                }}
              />
            </div>
            <p className="metric-label">{stats.progress}% Complete</p>
            <button 
              className="btn-update-status"
              onClick={() => setStatusModal({ open: true, newStatus: stats.status })}
              style={{
                marginTop: '12px',
                padding: '8px 12px',
                backgroundColor: '#2563eb',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '500'
              }}
            >
              ✏️ Update Status
            </button>
          </div>
        </div>

        {/* Team Size */}
        <div className="metric-card team-card">
          <div className="metric-icon">👥</div>
          <div className="metric-content">
            <h4>Team Composition</h4>
            <div className="metric-value-large">{stats.teamSize}</div>
            <p className="metric-label">Team Members</p>
            <div className="team-breakdown">
              <span className="breakdown-item">
                {stats.hasManager && <span className="badge">👤 Manager</span>}
              </span>
              <span className="breakdown-item">
                {stats.hasOwner && <span className="badge">🏢 Owner</span>}
              </span>
            </div>
          </div>
        </div>

        {/* Allocation */}
        <div className="metric-card allocation-card">
          <div className="metric-icon">⏱️</div>
          <div className="metric-content">
            <h4>Total Allocation</h4>
            <div className="metric-value-large">{stats.totalAllocation}%</div>
            <p className="metric-label">Team Capacity</p>
            <p className="metric-note">
              {stats.totalAllocation > 100
                ? '⚠️ Overallocated'
                : stats.totalAllocation === 100
                ? '✅ Optimal'
                : '⚡ Available capacity'}
            </p>
          </div>
        </div>
      </div>

      {/* Second Row Metrics */}
      <div className="metrics-grid secondary-metrics">
        {/* Decision Volume */}
        <div className="metric-card decisions-card">
          <div className="metric-icon">🎯</div>
          <div className="metric-content">
            <h4>Total Decisions Made</h4>
            <div className="metric-value-large">{stats.totalDecisions}</div>
            <p className="metric-label">AI-Driven Recommendations</p>
          </div>
        </div>

        {/* Timeline */}
        <div className="metric-card timeline-card">
          <div className="metric-icon">📅</div>
          <div className="metric-content">
            <h4>Project Timeline</h4>
            <div className="metric-value-large">{stats.daysElapsed}</div>
            <p className="metric-label">Days Elapsed</p>
            {stats.startDate && (
              <p className="metric-note">
                Started: {new Date(stats.startDate).toLocaleDateString()}
              </p>
            )}
          </div>
        </div>

        {/* Hierarchy Levels */}
        <div className="metric-card hierarchy-card">
          <div className="metric-icon">🏗️</div>
          <div className="metric-content">
            <h4>Hierarchy Levels</h4>
            <div className="metric-value-large">{stats.hierarchyLevels.length}</div>
            <p className="metric-label">Organizational Levels</p>
            <div className="levels-list">
              {stats.hierarchyLevels.map((level, idx) => (
                <span key={idx} className="level-badge">{level}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Decision Types Chart */}
      <div className="statistics-section">
        <h3>📈 Decision Breakdown by Type</h3>
        <div className="decision-types-grid">
          {Object.entries(stats.decisionsByType).map(([type, count]) => (
            <div key={type} className="decision-type-item">
              <span className="type-label">{type}</span>
              <span className="type-count">{count}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Agent Activity */}
      <div className="statistics-section">
        <h3>🤖 Agent Activity Distribution</h3>
        <div className="agent-activity-grid">
          {/* Onboarding */}
          <div className="agent-activity-item" style={{ borderColor: '#667eea' }}>
            <span className="activity-icon">👋</span>
            <span className="activity-label">Onboarding</span>
            <span className="activity-count">{stats.decisionsByAgent.onboarding}</span>
          </div>

          {/* Orchestrator */}
          <div className="agent-activity-item" style={{ borderColor: '#64b5f6' }}>
            <span className="activity-icon">🎼</span>
            <span className="activity-label">Orchestrator</span>
            <span className="activity-count">{stats.decisionsByAgent.orchestrator}</span>
          </div>

          {/* SLA */}
          <div className="agent-activity-item" style={{ borderColor: '#f59e0b' }}>
            <span className="activity-icon">⏰</span>
            <span className="activity-label">SLA</span>
            <span className="activity-count">{stats.decisionsByAgent.sla}</span>
          </div>

          {/* Meeting */}
          <div className="agent-activity-item" style={{ borderColor: '#10b981' }}>
            <span className="activity-icon">📞</span>
            <span className="activity-label">Meeting</span>
            <span className="activity-count">{stats.decisionsByAgent.meeting}</span>
          </div>

          {/* Error Handling */}
          <div className="agent-activity-item" style={{ borderColor: '#ef4444' }}>
            <span className="activity-icon">🚨</span>
            <span className="activity-label">Error</span>
            <span className="activity-count">{stats.decisionsByAgent.errorHandling}</span>
          </div>
        </div>
      </div>

      {/* Requirements */}
      <div className="statistics-section">
        <h3>📋 Project Requirements</h3>
        <div className="requirements-info">
          <div className="requirement-item">
            <span className="req-label">Experience Level:</span>
            <span className="req-value">{stats.minExperienceLevel}+</span>
          </div>
          <div className="requirement-item">
            <span className="req-label">Required Skills:</span>
            <div className="skills-list">
              {stats.requiredSkills.length === 0 ? (
                <span className="text-muted">No specific skills defined</span>
              ) : (
                stats.requiredSkills.map((skill, idx) => (
                  <span key={idx} className="skill-badge">{skill}</span>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Decisions */}
      <div className="statistics-section">
        <h3>⏱️ Recent Decisions</h3>
        <div className="recent-decisions-list">
          {stats.recentDecisions.length === 0 ? (
            <p className="text-muted">No decisions recorded yet</p>
          ) : (
            stats.recentDecisions.map((decision, idx) => (
              <div key={idx} className="decision-log-item">
                <span className="decision-time">
                  {new Date(decision.timestamp).toLocaleString()}
                </span>
                <span className="decision-action">{decision.action}</span>
                {decision.entityName && (
                  <span className="decision-entity">{decision.entityName}</span>
                )}
                <span className="decision-performer">{decision.performer}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Refresh Button */}
      <button onClick={loadStatistics} className="btn btn-refresh">
        🔄 Refresh Statistics
      </button>

      {/* Status Update Modal */}
      {statusModal.open && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: 'var(--bg-elevated)',
            padding: '24px',
            borderRadius: '8px',
            maxWidth: '400px',
            width: '90%',
            boxShadow: '0 20px 25px rgba(0, 0, 0, 0.15)'
          }}>
            <h3 style={{ marginTop: 0, marginBottom: '16px' }}>Update Project Status</h3>
            <p style={{ marginBottom: '16px', color: '#666' }}>
              Select a new status for the project:
            </p>
            <div style={{ marginBottom: '20px' }}>
              {STATUS_OPTIONS.map(option => (
                <label key={option} style={{
                  display: 'block',
                  marginBottom: '8px',
                  padding: '8px',
                  border: '2px solid ' + (statusModal.newStatus === option ? '#2563eb' : '#e5e7eb'),
                  borderRadius: '4px',
                  cursor: 'pointer',
                  backgroundColor: statusModal.newStatus === option ? 'var(--accent-dim)' : 'var(--bg-surface)',
                  transition: 'all 0.2s'
                }}>
                  <input
                    type="radio"
                    name="status"
                    value={option}
                    checked={statusModal.newStatus === option}
                    onChange={(e) => setStatusModal({ ...statusModal, newStatus: e.target.value })}
                    style={{ marginRight: '8px' }}
                  />
                  <strong>{option}</strong>
                </label>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setStatusModal({ open: false, newStatus: '' })}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#e5e7eb',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: '500'
                }}
                disabled={updating}
              >
                Cancel
              </button>
              <button
                onClick={handleStatusUpdate}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#2563eb',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: '500'
                }}
                disabled={updating}
              >
                {updating ? '⏳ Updating...' : '✅ Update Status'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Utility function
const getProgressColor = (progress) => {
  if (progress >= 80) return '#10b981';
  if (progress >= 50) return '#f59e0b';
  return '#ef4444';
};

export default StatisticsDashboard;
