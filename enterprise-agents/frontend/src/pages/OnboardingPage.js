// ============================================
// pages/OnboardingPage.js — Onboarding Agent UI
// ============================================
import React, { useState } from 'react';
import { startOnboarding } from '../utils/api';
import SkillsManager from '../components/hierarchy/SkillsManager';

export default function OnboardingPage({ notify }) {
  const [form, setForm] = useState({
    name: 'Alex Rivera',
    email: 'alex.rivera@company.com',
    role: 'Product Manager',
    department: 'Product',
    skills: []
  });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const update = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSkillsChange = (updatedSkills) => {
    setForm(f => ({ ...f, skills: updatedSkills }));
  };

  const handleSubmit = async () => {
    if (!form.name || !form.email) return;
    setLoading(true);
    setResult(null);
    try {
      const res = await startOnboarding(form);
      setResult(res.data);
      notify(`Onboarding complete for ${form.name}!`);
    } catch (err) {
      notify(err.response?.data?.error || 'Onboarding failed — is backend running?', 'error');
    }
    setLoading(false);
  };

  const ONBOARDING_STEPS = [
    { icon: '🤖', label: 'Generate AI onboarding plan', done: !!result },
    { icon: '🗄️', label: 'Create database account',     done: !!result?.user },
    { icon: '📧', label: 'Send welcome email',           done: !!result },
    { icon: '📅', label: 'Schedule first-week meetings', done: !!result?.plan?.firstWeekMeetings },
    { icon: '🤝', label: 'Assign onboarding buddy',      done: !!result?.buddy },
  ];

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Onboarding Agent</div>
        <div className="page-subtitle">// autonomous new employee onboarding — accounts, email, calendar, buddy</div>
      </div>

      <div className="two-col" style={{ alignItems: 'start' }}>
        {/* Form */}
        <div className="card">
          <div className="card-title">New Employee Details</div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Full Name *</label>
              <input className="form-input" value={form.name} onChange={e => update('name', e.target.value)} placeholder="Jane Smith" />
            </div>
            <div className="form-group">
              <label className="form-label">Work Email *</label>
              <input className="form-input" type="email" value={form.email} onChange={e => update('email', e.target.value)} placeholder="jane@company.com" />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Role / Job Title</label>
              <input className="form-input" value={form.role} onChange={e => update('role', e.target.value)} placeholder="Software Engineer" />
            </div>
            <div className="form-group">
              <label className="form-label">Department</label>
              <select className="form-select" value={form.department} onChange={e => update('department', e.target.value)}>
                {['Engineering', 'Product', 'Design', 'Marketing', 'Sales', 'HR', 'Finance', 'Operations', 'General'].map(d => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Skills Management */}
          <div style={{ marginBottom: 16, paddingBottom: 16, borderBottom: '1px solid var(--border)' }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 12, color: 'var(--text)' }}>SKILLS & EXPERTISE 🎯</div>
            <SkillsManager 
              employeeId="new"
              initialSkills={form.skills}
              onSkillsChange={handleSkillsChange}
            />
          </div>

          {/* What the agent will do */}
          <div style={{ marginBottom: 16, padding: '12px', background: 'var(--bg-elevated)', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 10, letterSpacing: '0.08em' }}>AGENT WILL EXECUTE</div>
            {ONBOARDING_STEPS.map((s, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, fontSize: 12 }}>
                <span style={{ fontSize: 14 }}>{s.icon}</span>
                <span style={{ color: s.done ? 'var(--green)' : 'var(--text-secondary)' }}>
                  {s.done ? '✓ ' : `${i + 1}. `}{s.label}
                </span>
              </div>
            ))}
          </div>

          <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: 13 }}
            onClick={handleSubmit} disabled={loading || !form.name || !form.email}>
            {loading ? <><div className="spinner" /> Running Onboarding...</> : '◎ Start Onboarding Agent'}
          </button>
        </div>

        {/* Results */}
        <div>
          {loading && (
            <div className="card">
              <div style={{ textAlign: 'center', padding: '48px 20px' }}>
                <div className="spinner" style={{ width: 36, height: 36, margin: '0 auto 16px' }} />
                <div style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>OnboardingAgent running...</div>
                <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 8 }}>Creating accounts · Scheduling meetings · Assigning buddy</div>
              </div>
            </div>
          )}

          {result && !loading && (
            <>
              {/* Success header */}
              <div className="card" style={{ marginBottom: 14, borderColor: 'var(--green)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <div style={{ fontSize: 32 }}>🎉</div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 700 }}>Onboarding Complete!</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                      {result.workflowId}
                    </div>
                  </div>
                  <span className="badge badge-success" style={{ marginLeft: 'auto' }}>SUCCESS</span>
                </div>

                {result.user && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
                    <div style={{ background: 'var(--bg-elevated)', padding: '10px', borderRadius: 6 }}>
                      <div style={{ color: 'var(--text-muted)', fontSize: 10, marginBottom: 4 }}>USER ID</div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{result.user.id}</div>
                    </div>
                    <div style={{ background: 'var(--bg-elevated)', padding: '10px', borderRadius: 6 }}>
                      <div style={{ color: 'var(--text-muted)', fontSize: 10, marginBottom: 4 }}>BUDDY ASSIGNED</div>
                      <div>{result.buddy || 'Finding available buddy...'}</div>
                    </div>
                  </div>
                )}
              </div>

              {/* Plan details */}
              {result.plan && (
                <>
                  {result.plan.accountsToCreate?.length > 0 && (
                    <div className="card" style={{ marginBottom: 14 }}>
                      <div className="card-title">Accounts Created ({result.plan.accountsToCreate.length})</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {result.plan.accountsToCreate.map((acc, i) => (
                          <span key={i} className="badge badge-info">{acc}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {result.plan.firstWeekMeetings?.length > 0 && (
                    <div className="card" style={{ marginBottom: 14 }}>
                      <div className="card-title">First Week Meetings Scheduled</div>
                      {result.plan.firstWeekMeetings.map((m, i) => (
                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: 12 }}>
                          <span>{m.title}</span>
                          <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{m.day} · {m.duration}min</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {result.plan.welcomeMessage && (
                    <div className="card">
                      <div className="card-title">Welcome Email Sent</div>
                      <div style={{ background: 'var(--bg-elevated)', borderRadius: 'var(--radius)', padding: '14px', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7, whiteSpace: 'pre-wrap', maxHeight: 200, overflowY: 'auto' }}>
                        {result.plan.welcomeMessage}
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {!result && !loading && (
            <div className="card">
              <div className="empty-state">
                <div className="empty-icon">◎</div>
                <div className="empty-text">Fill in employee details and start the onboarding agent</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
