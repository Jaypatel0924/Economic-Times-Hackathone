import React, { useState, useEffect } from 'react';
import { projectAPI, taskAPI, handleAPIError } from '../../utils/hierarchyApi';
import './HierarchyStyles.css';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PROJECT HIERARCHY & AUDIT TRAIL COMPONENT
 * ═══════════════════════════════════════════════════════════════════════════
 * Visualize project hierarchy and view all decisions made
 */

const HierarchyViewer = ({ projectId }) => {
  const [hierarchy, setHierarchy] = useState(null);
  const [auditTrail, setAuditTrail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('hierarchy'); // 'hierarchy' or 'audit'

  useEffect(() => {
    loadData();
  }, [projectId]);

  const loadData = async () => {
    setLoading(true);
    setError(null);

    try {
      const [hierarchyRes, auditRes] = await Promise.all([
        projectAPI.getProjectHierarchy(projectId),
        projectAPI.getProjectAudit(projectId)
      ]);

      setHierarchy(hierarchyRes.data);
      setAuditTrail(auditRes.data);
    } catch (err) {
      const apiError = handleAPIError(err);
      setError(`Failed to load: ${apiError.message}`);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="card"><p>⏳ Loading hierarchy...</p></div>;
  if (error) return <div className="card alert alert-error">{error}</div>;
  if (!hierarchy) return <div className="card"><p>No hierarchy data</p></div>;

  // Render hierarchy tree
  const HierarchyTree = () => (
    <div className="hierarchy-tree">
      <div className="hierarchy-level level-1">
        <div className="hierarchy-node node-admin">
          <div className="node-title">👑 Admin</div>
          <div className="node-name">{hierarchy.hierarchy.admin?.name || 'Unassigned'}</div>
        </div>
      </div>

      <div className="hierarchy-connector" />

      <div className="hierarchy-level level-2">
        <div className="hierarchy-node node-owner">
          <div className="node-title">🏢 Owner</div>
          <div className="node-name">{hierarchy.hierarchy.owner?.name || 'Unassigned'}</div>
        </div>
      </div>

      <div className="hierarchy-connector" />

      <div className="hierarchy-level level-3">
        <div className="hierarchy-node node-manager">
          <div className="node-title">👤 Manager</div>
          <div className="node-name">{hierarchy.hierarchy.manager?.name || 'Not Assigned'}</div>
        </div>
      </div>

      <div className="hierarchy-connector" />

      <div className="hierarchy-level level-4">
        <div className="hierarchy-node node-team">
          <div className="node-title">👥 Team Members ({hierarchy.hierarchy.teamMembers.length})</div>
          <div className="team-list">
            {hierarchy.hierarchy.teamMembers.length === 0 ? (
              <p className="text-muted">No team members added</p>
            ) : (
              hierarchy.hierarchy.teamMembers.map((member, idx) => (
                <div key={idx} className="team-member-breadcrumb">
                  <span className="member-emoji">👤</span>
                  <span className="member-name">{member.name}</span>
                  <span className="member-role">{member.role}</span>
                  <span className="member-allocation">{member.allocationPercentage}%</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );

  // Render audit trail
  const AuditTrailView = () => (
    <div className="audit-trail">
      <h4>📋 Decision Log</h4>
      {!auditTrail || auditTrail.auditTrail.length === 0 ? (
        <p className="text-muted">No actions recorded yet</p>
      ) : (
        <div className="audit-list">
          {auditTrail.auditTrail.map((log, idx) => (
            <div key={idx} className="audit-entry">
              <div className="audit-header">
                <span className="audit-action">{log.action}</span>
                <span className="audit-performer">{log.performer}</span>
                <span className="audit-time">
                  {new Date(log.timestamp).toLocaleString()}
                </span>
              </div>

              {log.entityName && (
                <div className="audit-entity">
                  <strong>{log.entityName}</strong>
                </div>
              )}

              {log.details && (
                <div className="audit-details">
                  {log.details.score && (
                    <p>
                      <strong>Score:</strong> {log.details.score}/100
                    </p>
                  )}

                  {log.details.reasoning && (
                    <p>
                      <strong>Reasoning:</strong> {log.details.reasoning}
                    </p>
                  )}

                  {log.details.scoreBreakdown && (
                    <div className="score-breakdown-table">
                      <strong>Breakdown:</strong>
                      <ul>
                        {Object.entries(log.details.scoreBreakdown).map(([key, val]) => (
                          <li key={key}>
                            {key}: {Math.round(val)}/100
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {log.details.alternatives && log.details.alternatives.length > 0 && (
                    <div className="alternatives-box">
                      <strong>Other Options Considered:</strong>
                      {log.details.alternatives.map((alt, aidx) => (
                        <p key={aidx}>
                          • {alt.name || alt} ({alt.score}/100)
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  // Project header
  const ProjectHeader = () => (
    <div className="project-header">
      <h2>{hierarchy.name}</h2>
      <div className="project-meta">
        <span className="status-badge">{hierarchy.status}</span>
        <span className="progress">Progress: {hierarchy.progress}%</span>
      </div>

      {hierarchy.timeline && (
        <div className="timeline-info">
          Start: {new Date(hierarchy.timeline.startDate).toLocaleDateString()}
          {hierarchy.timeline.endDate && (
            <>
              {' → '}
              End: {new Date(hierarchy.timeline.endDate).toLocaleDateString()}
            </>
          )}
        </div>
      )}

      {hierarchy.requirements && (
        <div className="requirements-info">
          <p><strong>Required Skills:</strong> {hierarchy.requirements.requiredSkills.join(', ')}</p>
          <p><strong>Level:</strong> {hierarchy.requirements.minExperienceLevel}+</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="card hierarchy-viewer-card">
      <ProjectHeader />

      {/* Tab Navigation */}
      <div className="tab-navigation">
        <button
          className={`tab-btn ${activeTab === 'hierarchy' ? 'active' : ''}`}
          onClick={() => setActiveTab('hierarchy')}
        >
          🏗️ Hierarchy Tree
        </button>
        <button
          className={`tab-btn ${activeTab === 'audit' ? 'active' : ''}`}
          onClick={() => setActiveTab('audit')}
        >
          📋 Audit Trail
        </button>
      </div>

      {/* Content */}
      <div className="tab-content">
        {activeTab === 'hierarchy' && <HierarchyTree />}
        {activeTab === 'audit' && <AuditTrailView />}
      </div>

      {/* Refresh Button */}
      <button
        onClick={loadData}
        className="btn btn-secondary"
        style={{ marginTop: '1rem' }}
      >
        🔄 Refresh
      </button>
    </div>
  );
};

export default HierarchyViewer;
