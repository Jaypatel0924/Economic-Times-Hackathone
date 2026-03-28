import React, { useState, useEffect } from 'react';
import { projectAPI, handleAPIError, hierarchyHelpers } from '../../utils/hierarchyApi';
import './HierarchyStyles.css';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MANAGER ASSIGNMENT COMPONENT
 * ═══════════════════════════════════════════════════════════════════════════
 * AI-based manager assignment with visualization of scoring
 */

const ManagerAssignment = ({ projectId, adminId, projectName, onManagerAssigned }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [managerData, setManagerData] = useState(null);
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [selectedManualManager, setSelectedManualManager] = useState(null);

  // Assign manager (AI-based)
  const handleAssignManager = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await projectAPI.assignManager(projectId, adminId);
      setManagerData(response.data);
      if (onManagerAssigned) {
        onManagerAssigned(response.data);
      }
    } catch (err) {
      const apiError = handleAPIError(err);
      setError(`❌ ${apiError.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Render score bar
  const ScoreBar = ({ score, breakdown, label }) => {
    const { text, color } = hierarchyHelpers.formatScore(score);
    const percentage = hierarchyHelpers.getScorePercentage(score);

    return (
      <div className="score-container">
        <div className="score-header">
          <span className="score-label">{label}</span>
          <span className="score-value" style={{ color }}>
            {score}/100 {text}
          </span>
        </div>
        <div className="score-bar">
          <div
            className="score-fill"
            style={{
              width: `${percentage}%`,
              backgroundColor: color
            }}
          />
        </div>

        {/* Score Breakdown */}
        {breakdown && (
          <div className="score-breakdown">
            {Object.entries(breakdown).map(([key, value]) => (
              <div key={key} className="breakdown-item">
                <span className="breakdown-label">
                  {key.charAt(0).toUpperCase() + key.slice(1)}:
                </span>
                <span className="breakdown-value">{Math.round(value)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="card manager-assignment-card">
      <h3>👤 Manager Assignment</h3>

      {error && <div className="alert alert-error">{error}</div>}

      {!managerData ? (
        // No manager assigned yet
        <div className="assignment-state-empty">
          <p>No manager assigned yet.</p>
          <p className="text-muted">The system will evaluate all eligible managers and recommend the best fit based on:</p>
          <ul className="criteria-list">
            <li>💼 Skill match with project requirements (30%)</li>
            <li>📊 Experience level (25%)</li>
            <li>⭐ Management track record (25%)</li>
            <li>📈 Current workload and availability (20%)</li>
          </ul>

          <button
            onClick={handleAssignManager}
            disabled={loading}
            className="btn btn-primary btn-large"
          >
            {loading ? '⏳ Evaluating Managers...' : '🤖 Let AI Assign Manager'}
          </button>
        </div>
      ) : (
        // Manager assigned
        <div className="assignment-state-filled">
          {/* Selected Manager Card */}
          <div className="manager-card manager-selected">
            <div className="manager-header">
              <div>
                <h4>{managerData.manager.name}</h4>
                <p className="text-muted">{managerData.manager.email}</p>
              </div>
              <span className="expertise-badge">
                {managerData.manager.expertise}
              </span>
            </div>

            {/* Score */}
            <ScoreBar
              score={managerData.score}
              breakdown={managerData.scoreBreakdown}
              label="Overall Score"
            />

            {/* Reasoning */}
            <div className="reasoning-box">
              <h5>Why This Manager?</h5>
              <p>{managerData.reasoning}</p>
            </div>

            {/* Change Manager Button */}
            <button
              onClick={() => setShowAlternatives(!showAlternatives)}
              className="btn btn-secondary"
            >
              {showAlternatives ? '✕ Hide Alternatives' : '👁️ View Alternatives'}
            </button>
          </div>

          {/* Alternatives */}
          {showAlternatives && managerData.alternatives && (
            <div className="alternatives-section">
              <h5>Other Eligible Managers</h5>
              {managerData.alternatives.map((alt, index) => (
                <div key={index} className="manager-card manager-alternative">
                  <div className="manager-header">
                    <div>
                      <h4>{alt.name}</h4>
                    </div>
                    <span className="score-badge">{alt.score}/100</span>
                  </div>
                  <p>{alt.reason}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ManagerAssignment;
