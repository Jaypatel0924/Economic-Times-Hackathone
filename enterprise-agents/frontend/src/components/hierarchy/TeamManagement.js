import React, { useState, useEffect } from 'react';
import { projectAPI, handleAPIError, hierarchyHelpers } from '../../utils/hierarchyApi';
import './HierarchyStyles.css';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * TEAM MANAGEMENT COMPONENT
 * ═══════════════════════════════════════════════════════════════════════════
 * AI-suggested team members with scoring and add to team functionality
 */

const TeamManagement = ({ projectId, managerId, onTeamUpdated }) => {
  const [suggestions, setSuggestions] = useState([]);
  const [currentTeam, setCurrentTeam] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [error, setError] = useState(null);
  const [selectedForAdd, setSelectedForAdd] = useState(null);
  const [addForm, setAddForm] = useState({
    role: 'Team Member',
    allocationPercentage: 100
  });

  // Load suggestions on mount
  useEffect(() => {
    loadSuggestions();
    loadCurrentTeam();
  }, [projectId]);

  // Load team suggestions
  const loadSuggestions = async () => {
    setLoadingSuggestions(true);
    setError(null);

    try {
      const response = await projectAPI.suggestTeamMembers(projectId, 10);
      setSuggestions(response.data.recommended || []);
    } catch (err) {
      const apiError = handleAPIError(err);
      setError(`❌ Failed to load suggestions: ${apiError.message}`);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  // Load current team
  const loadCurrentTeam = async () => {
    try {
      const response = await projectAPI.getProjectHierarchy(projectId);
      setCurrentTeam(response.data.hierarchy.teamMembers || []);
    } catch (err) {
      console.error('Failed to load team:', err);
    }
  };

  // Add member to team
  const handleAddMember = async () => {
    if (!selectedForAdd) return;

    setLoading(true);
    setError(null);

    try {
      await projectAPI.addTeamMember(
        projectId,
        selectedForAdd.id,
        addForm.role,
        addForm.allocationPercentage,
        managerId
      );

      // Success
      setSelectedForAdd(null);
      setAddForm({ role: 'Team Member', allocationPercentage: 100 });

      // Reload team and hide from suggestions
      await loadCurrentTeam();
      setSuggestions(prev => prev.filter(s => s.id !== selectedForAdd.id));

      if (onTeamUpdated) onTeamUpdated();
    } catch (err) {
      const apiError = handleAPIError(err);
      setError(`❌ ${apiError.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Recommendation badge
  const RecommendationBadge = ({ recommendation }) => {
    const styles = {
      'Highly recommended': { bg: '#10b981', text: 'white' },
      'Recommended': { bg: '#3b82f6', text: 'white' },
      'Consider for growth opportunity': { bg: '#f59e0b', text: 'white' },
      'Not recommended': { bg: '#ef4444', text: 'white' }
    };

    const style = styles[recommendation] || styles['Recommended'];

    return (
      <span style={{
        padding: '4px 8px',
        borderRadius: '4px',
        backgroundColor: style.bg,
        color: style.text,
        fontSize: '0.85em',
        fontWeight: 'bold'
      }}>
        {recommendation}
      </span>
    );
  };

  // Score breakdown inline
  const ScoreBreakdown = ({ breakdown }) => {
    return (
      <div className="score-breakdown-inline">
        <span>🟡 Skill: {breakdown.skillMatch}% | 💼 Exp: {breakdown.experience} | 📊 Load: {breakdown.workload}% | ✅ Avail: {breakdown.availability}%</span>
      </div>
    );
  };

  return (
    <div className="card team-management-card">
      <h3>👥 Build Your Team</h3>

      {error && <div className="alert alert-error">{error}</div>}

      {/* Current Team */}
      <div className="section">
        <h4>Current Team ({currentTeam.length})</h4>
        {currentTeam.length === 0 ? (
          <p className="text-muted">No team members added yet</p>
        ) : (
          <div className="team-list">
            {currentTeam.map((member, idx) => (
              <div key={idx} className="team-member-card">
                <div className="member-header">
                  <h5>{member.name}</h5>
                  <span className="allocation-badge">{member.allocationPercentage}%</span>
                </div>
                <p className="text-muted">{member.role}</p>
                <p className="text-small">Since {new Date(member.startDate).toLocaleDateString()}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Divider */}
      <div className="divider" />

      {/* Suggestions */}
      <div className="section">
        <h4>AI-Recommended Team Members</h4>

        {loadingSuggestions ? (
          <p>⏳ Loading suggestions...</p>
        ) : suggestions.length === 0 ? (
          <p className="text-muted">No suggestions available or all have been added</p>
        ) : (
          <div className="suggestions-list">
            {suggestions.map((suggestion, idx) => (
              <div key={idx} className="suggestion-card">
                <div className="suggestion-header">
                  <div>
                    <h5>{suggestion.name}</h5>
                    <p className="text-muted">{suggestion.email}</p>
                  </div>
                  <div className="score-display">
                    <span className="score-large">{suggestion.score}</span>
                    <span className="score-label">/100</span>
                  </div>
                </div>

                <ScoreBreakdown breakdown={suggestion.breakdown} />

                <RecommendationBadge recommendation={suggestion.recommendation} />

                {selectedForAdd?.id === suggestion.id ? (
                  // Add Member Form
                  <div className="add-member-form">
                    <div className="form-row">
                      <div className="form-group">
                        <label>Role</label>
                        <input
                          type="text"
                          value={addForm.role}
                          onChange={(e) =>
                            setAddForm(prev => ({
                              ...prev,
                              role: e.target.value
                            }))
                          }
                          placeholder="e.g., Frontend Engineer"
                        />
                      </div>

                      <div className="form-group">
                        <label>Allocation %</label>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={addForm.allocationPercentage}
                          onChange={(e) =>
                            setAddForm(prev => ({
                              ...prev,
                              allocationPercentage: parseInt(e.target.value)
                            }))
                          }
                        />
                      </div>
                    </div>

                    <div className="form-actions">
                      <button
                        onClick={handleAddMember}
                        disabled={loading}
                        className="btn btn-success btn-small"
                      >
                        {loading ? '⏳ Adding...' : '✅ Add to Team'}
                      </button>
                      <button
                        onClick={() => setSelectedForAdd(null)}
                        className="btn btn-secondary btn-small"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  // Add Button
                  <button
                    onClick={() => setSelectedForAdd(suggestion)}
                    className="btn btn-primary btn-small"
                  >
                    + Add to Team
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <button
          onClick={loadSuggestions}
          disabled={loadingSuggestions}
          className="btn btn-secondary"
          style={{ marginTop: '1rem' }}
        >
          🔄 Refresh Suggestions
        </button>
      </div>

      {/* Info Box */}
      <div className="info-box">
        <p><strong>💡 Tip:</strong> AI has evaluated all employees on skill match, workload capacity, and availability. Scores above 80 are highly recommended!</p>
      </div>
    </div>
  );
};

export default TeamManagement;
