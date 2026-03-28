import React, { useState, useEffect } from 'react';
import { projectAPI, handleAPIError } from '../../utils/hierarchyApi';
import './InsightsStyles.css';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * AGENT INSIGHTS DASHBOARD
 * ═══════════════════════════════════════════════════════════════════════════
 * Display AI agent recommendations and reasoning for hierarchy decisions
 */

const AgentInsights = ({ projectId }) => {
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedCard, setExpandedCard] = useState(null);

  useEffect(() => {
    loadInsights();
  }, [projectId]);

  const loadInsights = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await projectAPI.getProjectAudit(projectId);
      // Extract agent insights from audit trail
      const agentInsights = response.data.auditTrail
        .filter(log => log.action === 'AI Decision' || log.action === 'Agent Recommendation')
        .reverse(); // Most recent first

      // Group by agent type
      const groupedInsights = groupInsightsByAgent(agentInsights);
      setInsights(groupedInsights);
    } catch (err) {
      const apiError = handleAPIError(err);
      setError(`Failed to load insights: ${apiError.message}`);
    } finally {
      setLoading(false);
    }
  };

  const groupInsightsByAgent = (auditTrail) => {
    const grouped = {
      onboardingAgent: [],
      orchestratorAgent: [],
      slaAgent: [],
      meetingAgent: [],
      errorHandlingAgent: []
    };

    auditTrail.forEach(log => {
      // Infer agent from details or entity name
      if (log.details?.agentType) {
        const agentKey = log.details.agentType.toLowerCase().replace(' ', '');
        if (agentKey in grouped) {
          grouped[agentKey].push(log);
        }
      } else if (log.entityName?.includes('onboard')) {
        grouped.onboardingAgent.push(log);
      } else if (log.entityName?.includes('meeting')) {
        grouped.meetingAgent.push(log);
      } else if (log.entityName?.includes('sla')) {
        grouped.slaAgent.push(log);
      } else if (log.entityName?.includes('error')) {
        grouped.errorHandlingAgent.push(log);
      } else {
        grouped.orchestratorAgent.push(log);
      }
    });

    return grouped;
  };

  if (loading) return <div className="insights-card"><p>⏳ Loading Agent Insights...</p></div>;
  if (error) return <div className="insights-card alert alert-error">{error}</div>;
  if (!insights) return <div className="insights-card"><p>No insights available</p></div>;

  // Agent information
  const agentInfo = {
    onboardingAgent: {
      name: '👋 Onboarding Agent',
      icon: '👋',
      color: '#667eea',
      description: 'Manages new team member integration and skill assessments'
    },
    orchestratorAgent: {
      name: '🎼 Orchestrator Agent',
      icon: '🎼',
      color: '#64b5f6',
      description: 'Coordinates overall project management and decision flow'
    },
    slaAgent: {
      name: '⏰ SLA Agent',
      icon: '⏰',
      color: '#f59e0b',
      description: 'Monitors service levels and enforces SLA compliance'
    },
    meetingAgent: {
      name: '📞 Meeting Agent',
      icon: '📞',
      color: '#10b981',
      description: 'Schedules and manages team meetings'
    },
    errorHandlingAgent: {
      name: '🚨 Error Handling Agent',
      icon: '🚨',
      color: '#ef4444',
      description: 'Detects and resolves operational errors'
    }
  };

  // Agent Card Component
  const AgentCard = ({ agentKey, agentInsights }) => {
    const info = agentInfo[agentKey];
    const isExpanded = expandedCard === agentKey;
    const insightCount = agentInsights.length;

    if (insightCount === 0) {
      return (
        <div
          className="agent-card empty"
          style={{ borderTopColor: info.color }}
        >
          <div className="agent-header">
            <span className="agent-icon">{info.icon}</span>
            <div className="agent-title-section">
              <h3>{info.name}</h3>
              <p className="agent-description">{info.description}</p>
            </div>
            <span className="insight-count-empty">No Activity</span>
          </div>
        </div>
      );
    }

    return (
      <div
        className={`agent-card ${isExpanded ? 'expanded' : ''}`}
        style={{ borderTopColor: info.color }}
        onClick={() => setExpandedCard(isExpanded ? null : agentKey)}
      >
        {/* Header */}
        <div className="agent-header">
          <span className="agent-icon">{info.icon}</span>
          <div className="agent-title-section">
            <h3>{info.name}</h3>
            <p className="agent-description">{info.description}</p>
          </div>
          <span className="insight-count" style={{ background: info.color }}>
            {insightCount} {insightCount === 1 ? 'Decision' : 'Decisions'}
          </span>
          <span className={`expand-icon ${isExpanded ? 'open' : ''}`}>
            ▼
          </span>
        </div>

        {/* Expanded Content */}
        {isExpanded && (
          <div className="agent-insights-list">
            {agentInsights.map((insight, idx) => (
              <div key={idx} className="insight-item">
                <div className="insight-header">
                  <span className="insight-time">
                    {new Date(insight.timestamp).toLocaleString()}
                  </span>
                  <span className="insight-performer">{insight.performer}</span>
                </div>

                {insight.entityName && (
                  <div className="insight-entity">
                    <strong>{insight.entityName}</strong>
                  </div>
                )}

                {insight.details && (
                  <div className="insight-details">
                    {/* Main Reasoning */}
                    {insight.details.reasoning && (
                      <div className="reasoning-box">
                        <strong>💭 Reasoning:</strong>
                        <p>{insight.details.reasoning}</p>
                      </div>
                    )}

                    {/* Score Display */}
                    {insight.details.score !== undefined && (
                      <div className="score-box">
                        <strong>📊 Score:</strong>
                        <div className="score-display">
                          <div className="score-value">{insight.details.score}/100</div>
                          <div className="score-bar">
                            <div
                              className="score-fill"
                              style={{
                                width: `${insight.details.score}%`,
                                background: getScoreColor(insight.details.score)
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Breakdown Scores */}
                    {insight.details.scoreBreakdown && (
                      <div className="breakdown-box">
                        <strong>📈 Score Breakdown:</strong>
                        <div className="breakdown-items">
                          {Object.entries(insight.details.scoreBreakdown).map(([key, val]) => (
                            <div key={key} className="breakdown-item">
                              <span className="breakdown-label">{formatLabel(key)}</span>
                              <span className="breakdown-value">{Math.round(val)}/100</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Alternatives Considered */}
                    {insight.details.alternatives && insight.details.alternatives.length > 0 && (
                      <div className="alternatives-box">
                        <strong>🔄 Other Options Considered:</strong>
                        <div className="alternatives-list">
                          {insight.details.alternatives.map((alt, altIdx) => (
                            <div key={altIdx} className="alternative-item">
                              <span className="alt-name">{alt.name || alt}</span>
                              <span className="alt-score">{alt.score}/100</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Additional Details */}
                    {insight.details.recommendation && (
                      <div className="recommendation-box">
                        <strong>💡 Recommendation:</strong>
                        <p>{insight.details.recommendation}</p>
                      </div>
                    )}

                    {insight.details.constraints && (
                      <div className="constraints-box">
                        <strong>⚠️ Constraints Applied:</strong>
                        <ul>
                          {Array.isArray(insight.details.constraints) ? (
                            insight.details.constraints.map((c, cidx) => (
                              <li key={cidx}>{c}</li>
                            ))
                          ) : (
                            <li>{insight.details.constraints}</li>
                          )}
                        </ul>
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
  };

  // Utility functions
  const getScoreColor = (score) => {
    if (score >= 85) return '#10b981';
    if (score >= 70) return '#f59e0b';
    if (score >= 50) return '#f97316';
    return '#ef4444';
  };

  const formatLabel = (label) => {
    return label
      .split(/(?=[A-Z])|_/)
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  return (
    <div className="insights-container">
      <div className="insights-header">
        <h2>🤖 Agent Insights & Decisions</h2>
        <p>AI-generated recommendations and decision reasoning</p>
        <button onClick={loadInsights} className="btn btn-refresh">
          🔄 Refresh Insights
        </button>
      </div>

      <div className="agents-grid">
        {Object.entries(insights).map(([agentKey, agentInsights]) => (
          <AgentCard key={agentKey} agentKey={agentKey} agentInsights={agentInsights} />
        ))}
      </div>

      {/* Summary Statistics */}
      <div className="insights-summary">
        <h4>📊 Activity Summary</h4>
        <div className="summary-stats">
          <div className="stat-item">
            <span className="stat-label">Total Decisions</span>
            <span className="stat-value">
              {Object.values(insights).reduce((sum, arr) => sum + arr.length, 0)}
            </span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Active Agents</span>
            <span className="stat-value">
              {Object.values(insights).filter(arr => arr.length > 0).length}/5
            </span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Last Activity</span>
            <span className="stat-value">
              {(() => {
                const allInsights = Object.values(insights).flat();
                if (allInsights.length === 0) return 'N/A';
                const latest = allInsights.reduce((prev, curr) =>
                  new Date(curr.timestamp) > new Date(prev.timestamp) ? curr : prev
                );
                const mins = Math.floor((Date.now() - new Date(latest.timestamp)) / 60000);
                if (mins < 1) return 'Just now';
                if (mins < 60) return `${mins}m ago`;
                const hours = Math.floor(mins / 60);
                return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
              })()}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AgentInsights;
