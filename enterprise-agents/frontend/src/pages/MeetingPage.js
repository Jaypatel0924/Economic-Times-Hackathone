// ============================================
// pages/MeetingPage.js — Meeting Invitations & Agent UI
// ============================================
import React, { useState } from 'react';
import { processMeeting } from '../utils/api';

const DEMO_TRANSCRIPT = `Sprint Planning Meeting
Attendees: John (PM), Lisa (Dev), Mike (QA), Sara (Design)

John: We need to finish the user profile redesign this sprint. Sara, you're leading that, right?
Sara: Yes, I'll have mockups done by Wednesday.

John: Mike, please set up the automated testing pipeline. Priority is high since we launch next week.
Mike: Got it. I'll aim for Friday.

John: The backend API needs rate limiting implemented. This is critical — we had abuse last week.
[Silence — no one volunteers]

Lisa: I can help but I'm already at capacity. Maybe we should discuss who owns this?

John: Also need someone to write the release notes for v2.3. Low priority, whenever someone has time.
[No one picks this up]

Sara: I'll also need the brand guidelines updated before I start. Can design ops handle that?
[No clear owner identified]`;

export default function MeetingPage({ notify }) {
  const [transcript, setTranscript] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [userRole, setUserRole] = useState('');

  // Get user role on mount
  React.useEffect(() => {
    const userData = JSON.parse(localStorage.getItem('user') || '{}');
    setUserRole(userData.role || '');
  }, []);

  const handleProcess = async () => {
    if (!transcript.trim()) return;
    setLoading(true);
    setResult(null);
    try {
      const res = await processMeeting(transcript);
      setResult(res.data);
      notify(`Extracted ${res.data.totalTasks} tasks (${res.data.unassignedCount} unassigned)`);
    } catch (err) {
      notify(err.response?.data?.error || 'Processing failed — is backend running?', 'error');
    }
    setLoading(false);
  };

  const PRIORITY_COLOR = { CRITICAL: 'var(--red)', HIGH: 'var(--yellow)', MEDIUM: 'var(--accent)', LOW: 'var(--text-muted)' };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Meetings</div>
        <div className="page-subtitle">// view your meeting invitations</div>
      </div>

      <div className="two-col" style={{ alignItems: 'start' }}>
        {/* Transcript processing - Only visible to managers & admins */}
        {userRole !== 'employee' && (
        <>
          {/* Input */}
          <div className="card">
          <div className="card-title">Meeting Transcript Input</div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <button className="btn btn-secondary" style={{ fontSize: 11 }} onClick={() => setTranscript(DEMO_TRANSCRIPT)}>
              📋 Load Demo
            </button>
            <button className="btn btn-secondary" style={{ fontSize: 11 }} onClick={() => setTranscript('')}>
              ✕ Clear
            </button>
          </div>

          <div className="form-group">
            <textarea
              className="form-textarea"
              style={{ minHeight: 300 }}
              value={transcript}
              onChange={e => setTranscript(e.target.value)}
              placeholder="Paste your meeting transcript here...&#10;&#10;The agent will:&#10;• Extract action items&#10;• Identify task owners&#10;• Set priorities & deadlines&#10;• Flag unassigned tasks&#10;• Ask clarifying questions"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              {transcript.length} chars · {transcript.split('\n').length} lines
            </span>
            <button className="btn btn-primary" onClick={handleProcess} disabled={loading || !transcript.trim()}>
              {loading ? <><div className="spinner" /> Analyzing...</> : '◉ Process Transcript'}
            </button>
          </div>

          {/* Error simulation notice */}
          <div style={{ marginTop: 12, padding: '10px 12px', background: 'var(--yellow-dim)', border: '1px solid rgba(255,184,0,0.2)', borderRadius: 'var(--radius)', fontSize: 11, color: 'var(--yellow)' }}>
            ⚡ Error simulation active (30% chance) — watch the retry/escalation logic in Agent Logs
          </div>
        </div>

        {/* Results */}
        <div>
          {!result && !loading && (
            <div className="card">
              <div className="empty-state">
                <div className="empty-icon">◉</div>
                <div className="empty-text">Submit a transcript to see extracted tasks</div>
              </div>
            </div>
          )}

          {loading && (
            <div className="card">
              <div style={{ textAlign: 'center', padding: '40px 20px' }}>
                <div className="spinner" style={{ width: 32, height: 32, margin: '0 auto 16px' }} />
                <div style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                  MeetingAgent analyzing transcript...
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 8 }}>
                  LLM extracting tasks · Error handler watching for failures
                </div>
              </div>
            </div>
          )}

          {result && (
            <>
              {/* Summary card */}
              <div className="card" style={{ marginBottom: 16 }}>
                <div className="card-title">Analysis Result</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 12 }}>
                  {[
                    { label: 'Total Tasks', value: result.totalTasks, color: 'var(--accent)' },
                    { label: 'Unassigned', value: result.unassignedCount, color: 'var(--yellow)' },
                    { label: 'Retries', value: result.retries || 0, color: result.escalated ? 'var(--red)' : 'var(--green)' },
                  ].map(m => (
                    <div key={m.label} style={{ textAlign: 'center', background: 'var(--bg-elevated)', borderRadius: 'var(--radius)', padding: 12 }}>
                      <div style={{ fontSize: 24, fontWeight: 700, color: m.color, fontFamily: 'var(--font-mono)' }}>{m.value}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{m.label}</div>
                    </div>
                  ))}
                </div>
                {result.summary && (
                  <div style={{ background: 'var(--bg-elevated)', borderRadius: 'var(--radius)', padding: '12px', fontSize: 12, color: 'var(--text-secondary)', borderLeft: '2px solid var(--accent)' }}>
                    <strong>Summary:</strong> {result.summary}
                  </div>
                )}
                {result.escalated && (
                  <div style={{ marginTop: 10, padding: '10px', background: 'var(--red-dim)', borderRadius: 'var(--radius)', color: 'var(--red)', fontSize: 12 }}>
                    🚨 All retries exhausted — escalated to supervisor. Check Agent Logs.
                  </div>
                )}
              </div>

              {/* Tasks */}
              {result.tasks?.length > 0 && (
                <div className="card">
                  <div className="card-title">Extracted Tasks</div>
                  <div className="task-list">
                    {result.tasks.map((task, i) => (
                      <div key={i} className={`task-card ${task.owner === 'UNASSIGNED' ? 'unassigned' : ''}`}>
                        <div className={`task-priority ${task.priority}`} />
                        <div style={{ flex: 1 }}>
                          <div className="task-title">{task.title}</div>
                          {task.description && (
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{task.description}</div>
                          )}
                          <div className="task-meta">
                            <span>👤 {task.owner}</span>
                            <span className="badge" style={{ background: 'var(--bg-hover)', color: PRIORITY_COLOR[task.priority] || 'var(--text-muted)' }}>
                              {task.priority}
                            </span>
                            {task.deadline && <span>📅 {new Date(task.deadline).toLocaleDateString()}</span>}
                            {task.owner === 'UNASSIGNED' && <span className="badge badge-warning">UNASSIGNED</span>}
                          </div>
                          {task.clarificationNeeded && task.clarificationQuestion && (
                            <div style={{ marginTop: 6, padding: '6px 10px', background: 'var(--yellow-dim)', borderRadius: 4, fontSize: 11, color: 'var(--yellow)', borderLeft: '2px solid var(--yellow)' }}>
                              ❓ <strong>Clarification needed:</strong> {task.clarificationQuestion}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        </>
        )}
      </div>
    </div>
  );
}
