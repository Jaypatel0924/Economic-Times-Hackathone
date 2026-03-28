import React, { useState, useEffect } from 'react';
import './SkillsManager.css';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SKILLS MANAGER COMPONENT
 * ═══════════════════════════════════════════════════════════════════════════
 * Manage employee skills, proficiency levels, endorsements, and certifications
 */

const SKILL_CATEGORIES = {
  TECHNICAL: { name: 'Technical', icon: '⚙️' },
  SOFT_SKILLS: { name: 'Soft Skills', icon: '👥' },
  BUSINESS: { name: 'Business', icon: '💼' },
  DOMAIN: { name: 'Domain Expertise', icon: '🎯' }
};

const PROFICIENCY_LEVELS = {
  1: { name: 'Beginner', icon: '🌱', color: '#f59e0b' },
  2: { name: 'Intermediate', icon: '🌿', color: '#10b981' },
  3: { name: 'Advanced', icon: '🌳', color: '#3b82f6' },
  4: { name: 'Expert', icon: '🏆', color: '#8b5cf6' }
};

const SkillsManager = ({ employeeId, initialSkills = [], onSkillsChange, readOnly = false }) => {
  const [skills, setSkills] = useState(initialSkills);
  const [selectedCategory, setSelectedCategory] = useState('TECHNICAL');
  const [showAddSkillForm, setShowAddSkillForm] = useState(false);
  const [newSkill, setNewSkill] = useState({
    skillName: '',
    proficiency: 2,
    category: 'TECHNICAL',
    yearsExperience: 0,
    verified: false
  });
  const [endorsements, setEndorsements] = useState({});
  const [certifications, setCertifications] = useState([]);

  useEffect(() => {
    if (onSkillsChange) {
      onSkillsChange(skills);
    }
  }, [skills]);

  /**
   * Add new skill to employee profile
   */
  const handleAddSkill = () => {
    if (!newSkill.skillName.trim()) {
      alert('Please enter a skill name');
      return;
    }

    const skillEntry = {
      id: Date.now(),
      ...newSkill,
      addedDate: new Date(),
      lastUsed: new Date()
    };

    setSkills([...skills, skillEntry]);
    setNewSkill({
      skillName: '',
      proficiency: 2,
      category: 'TECHNICAL',
      yearsExperience: 0,
      verified: false
    });
    setShowAddSkillForm(false);
  };

  /**
   * Update skill proficiency level
   */
  const handleUpdateProficiency = (skillId, newLevel) => {
    setSkills(skills.map(s =>
      s.id === skillId ? { ...s, proficiency: newLevel } : s
    ));
  };

  /**
   * Remove skill
   */
  const handleRemoveSkill = (skillId) => {
    if (window.confirm('Remove this skill?')) {
      setSkills(skills.filter(s => s.id !== skillId));
    }
  };

  /**
   * Verify skill (manager only)
   */
  const handleVerifySkill = (skillId) => {
    setSkills(skills.map(s =>
      s.id === skillId ? { ...s, verified: !s.verified } : s
    ));
  };

  /**
   * Add peer endorsement
   */
  const handleEndorseSkill = (skillId, skillName) => {
    const key = `${employeeId}-${skillId}`;
    setEndorsements({
      ...endorsements,
      [key]: (endorsements[key] || 0) + 1
    });
  };

  /**
   * Add certification via localhost API
   */
  const handleAddCertification = async () => {
    try {
      // Fetch available certifications from localhost
      const response = await fetch('http://localhost:5000/api/certifications');
      if (!response.ok) throw new Error('Failed to fetch certifications from server');
      
      const { certifications: availableCerts } = await response.json();
      
      if (!availableCerts || availableCerts.length === 0) {
        alert('No certifications available from server');
        return;
      }
      
      // Create a simple dialog to select from available certifications
      const certList = availableCerts.map((c, i) => `${i + 1}. ${c.name} (${c.issuer})`).join('\n');
      const choice = prompt(`Select certification:\n\n${certList}\n\nEnter number:`);
      
      if (choice) {
        const selectedIndex = parseInt(choice) - 1;
        if (selectedIndex >= 0 && selectedIndex < availableCerts.length) {
          const selectedCert = availableCerts[selectedIndex];
          const newCert = {
            id: Date.now(),
            name: selectedCert.name,
            issuer: selectedCert.issuer,
            earnedDate: new Date(),
            expiryDate: selectedCert.expiryDate || null
          };
          setCertifications([...certifications, newCert]);
          
          // Save to backend
          await fetch(`http://localhost:5000/api/employees/${employeeId}/certifications`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newCert)
          });
        } else {
          alert('Invalid selection');
        }
      }
    } catch (error) {
      console.error('Error adding certification:', error);
      alert('Error loading certifications: ' + error.message);
    }
  };

  const categoriesWithSkills = Object.entries(SKILL_CATEGORIES);
  const filteredSkills = skills.filter(s => s.category === selectedCategory);

  return (
    <div className="skills-manager">
      {/* Header */}
      <div className="skills-header">
        <h3>💼 Skills & Expertise</h3>
        {!readOnly && (
          <button
            className="btn-add-skill"
            onClick={() => setShowAddSkillForm(!showAddSkillForm)}
          >
            + Add Skill
          </button>
        )}
      </div>

      {/* Add Skill Form */}
      {showAddSkillForm && !readOnly && (
        <div className="add-skill-form">
          <div className="form-group">
            <label>Skill Name</label>
            <input
              type="text"
              placeholder="e.g., React, Leadership, AWS"
              value={newSkill.skillName}
              onChange={(e) => setNewSkill({ ...newSkill, skillName: e.target.value })}
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Category</label>
              <select
                value={newSkill.category}
                onChange={(e) => setNewSkill({ ...newSkill, category: e.target.value })}
              >
                {Object.entries(SKILL_CATEGORIES).map(([key, val]) => (
                  <option key={key} value={key}>
                    {val.icon} {val.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Proficiency</label>
              <select
                value={newSkill.proficiency}
                onChange={(e) => setNewSkill({ ...newSkill, proficiency: parseInt(e.target.value) })}
              >
                {Object.entries(PROFICIENCY_LEVELS).map(([level, info]) => (
                  <option key={level} value={level}>
                    {info.icon} {info.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Years Experience</label>
              <input
                type="number"
                min="0"
                max="50"
                value={newSkill.yearsExperience}
                onChange={(e) => setNewSkill({ ...newSkill, yearsExperience: parseInt(e.target.value) })}
              />
            </div>
          </div>

          <div className="form-actions">
            <button className="btn-save" onClick={handleAddSkill}>✓ Add Skill</button>
            <button className="btn-cancel" onClick={() => setShowAddSkillForm(false)}>✕ Cancel</button>
          </div>
        </div>
      )}

      {/* Category Tabs */}
      <div className="skills-tabs">
        {categoriesWithSkills.map(([key, category]) => {
          const count = skills.filter(s => s.category === key).length;
          return (
            <button
              key={key}
              className={`tab ${selectedCategory === key ? 'active' : ''}`}
              onClick={() => setSelectedCategory(key)}
            >
              {category.icon} {category.name}
              <span className="tab-count">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Skills List */}
      <div className="skills-list">
        {filteredSkills.length === 0 ? (
          <div className="empty-state">
            <p>No {SKILL_CATEGORIES[selectedCategory]?.name.toLowerCase()} skills added yet</p>
          </div>
        ) : (
          filteredSkills.map((skill) => {
            const profInfo = PROFICIENCY_LEVELS[skill.proficiency];
            const endKeyKey = `${employeeId}-${skill.id}`;
            const endorsementCount = endorsements[endKeyKey] || 0;

            return (
              <div key={skill.id} className="skill-card">
                <div className="skill-header">
                  <div className="skill-name">
                    <h4>{skill.skillName}</h4>
                    <span className="skill-category">
                      {SKILL_CATEGORIES[skill.category]?.icon} {SKILL_CATEGORIES[skill.category]?.name}
                    </span>
                  </div>

                  {!readOnly && (
                    <button
                      className="btn-remove"
                      onClick={() => handleRemoveSkill(skill.id)}
                      title="Remove skill"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Proficiency Level */}
                <div className="proficiency-section">
                  <label>Proficiency</label>
                  {readOnly ? (
                    <div className="proficiency-display">
                      <span className="prof-icon">{profInfo.icon}</span>
                      <span className="prof-name">{profInfo.name}</span>
                      <div className="prof-bar" style={{ width: (skill.proficiency * 25) + '%' }} />
                    </div>
                  ) : (
                    <div className="proficiency-selector">
                      {Object.entries(PROFICIENCY_LEVELS).map(([level, info]) => (
                        <button
                          key={level}
                          className={`prof-btn ${skill.proficiency === parseInt(level) ? 'active' : ''}`}
                          onClick={() => handleUpdateProficiency(skill.id, parseInt(level))}
                          title={info.name}
                        >
                          {info.icon}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Years Experience */}
                {skill.yearsExperience > 0 && (
                  <div className="experience">
                    <span>📅 {skill.yearsExperience} year{skill.yearsExperience > 1 ? 's' : ''}</span>
                  </div>
                )}

                {/* Verify Badge */}
                {skill.verified && (
                  <div className="verified-badge">✓ Verified</div>
                )}

                {/* Actions */}
                {!readOnly && (
                  <div className="skill-actions">
                    <button
                      className="btn-verify"
                      onClick={() => handleVerifySkill(skill.id)}
                      title={skill.verified ? 'Unverify' : 'Verify skill'}
                    >
                      {skill.verified ? '✓ Verified' : '○ Verify'}
                    </button>
                    <button
                      className="btn-endorse"
                      onClick={() => handleEndorseSkill(skill.id, skill.skillName)}
                      title="Endorse (peer)"
                    >
                      👍 Endorse {endorsementCount > 0 && `(${endorsementCount})`}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Certifications Section */}
      <div className="certifications-section">
        <div className="certs-header">
          <h4>🏆 Certifications</h4>
          {!readOnly && (
            <button className="btn-add-cert" onClick={handleAddCertification}>
              + Add Certification
            </button>
          )}
        </div>

        {certifications.length === 0 ? (
          <p className="empty-state">No certifications added</p>
        ) : (
          <div className="certs-list">
            {certifications.map((cert) => (
              <div key={cert.id} className="cert-item">
                <span className="cert-name">{cert.name}</span>
                <span className="cert-issuer">{cert.issuer}</span>
                {cert.expiryDate && (
                  <span className="cert-expiry">Expires: {cert.expiryDate}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Summary Stats */}
      <div className="skills-summary">
        <div className="stat">
          <span className="stat-label">Total Skills</span>
          <span className="stat-value">{skills.length}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Expert Level</span>
          <span className="stat-value">{skills.filter(s => s.proficiency === 4).length}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Verified</span>
          <span className="stat-value">{skills.filter(s => s.verified).length}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Endorsements</span>
          <span className="stat-value">
            {Object.values(endorsements).reduce((a, b) => a + b, 0)}
          </span>
        </div>
      </div>
    </div>
  );
};

export default SkillsManager;
