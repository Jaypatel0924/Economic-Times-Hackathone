// ============================================
// pages/SLAPage.js — SLA Monitor Agent UI
// ============================================
import React, { useState } from 'react';
import { checkSLA, seedOverdueTasks, fetchTasks } from '../utils/api';

export default function SLAPage({ notify }) {
  const [loading, setLoading]   = useState(false);
  const [result, setResult]     = useState(null);
  const [tasks, setTasks]       = useState([]);
  const [seeding, setSeeding]   = useState(false);
  const [loadingTasks, setLoadingTasks] = useState(false);

  const handleCheck = async () => {
    setLoading(true);
    setResult(null);
    try {
      const res = await checkSLA();
      setResult(res.data);
      notify(res.data.breaches > 0
        ? `Found ${res.data.breaches} SLA breaches — ${res.data.reassignments?.length || 0} auto-reassigned`
        : 'No SLA breaches detected!');
      // Refresh task list
      loadTasks();
    } catch (err) {
      notify(err.response?.data?.error || 'SLA check failed — is backend running?', 'error');
    }
    setLoading(false);
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedOverdueTasks();
      notify('Seeded 3 overdue tasks for demo!');
      loadTasks();
    } catch {
      notify('Seed failed — is backend running?', 'error');
    }
    setSeeding(false);
  };

  const loadTasks = async () => {
    setLoadingTasks(true);
    try {
      const res = await fetchTasks();
      setTasks(res.data.tasks || []);
    } catch {}
    setLoadingTasks(false);
  };

  React.useEffect(() => { loadTasks(); }, []);

  const overdue = tasks.filter(t => t.deadline && new Date(t.deadline) < new Date() && t.status !== 'COMPLETED');
  const breached = tasks.filter(t => t.slaBreached);

  return (
    <div>
      <div className="page-header">
        <div className="page-title">SLA Monitor Agent</div>
        <div className="page-subtitle">// detects overdue tasks · auto-reassigns via LLM · sends escalation alerts</div>
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        <button className="btn btn-danger" onClick={handleSeed} disabled={seeding}>
          {seeding ? <><div className="spinner" /> Seeding...</> : '⚡ Seed Overdue Tasks (Demo)'}
        </button>
        <button className="btn btn-primary" onClick={handleCheck} disabled={loading}>
          {loading ? <><div className="spinner" /> Scanning...</> : '◆ Run SLA Check'}
        </button>
        <button className="btn btn-secondary" onClick={loadTasks}>↻ Refresh</button>
      </div>

      {/* Quick stats */}
      <div className="metrics-grid" style={{ marginBottom: 20 }}>
        {[
          { label: 'Total Tasks', value: tasks.length, color: 'var(--text-primary)' },
          { label: 'Overdue', value: overdue.length, color: 'var(--yellow)' },
          { label: 'SLA Breached', value: breached.length, color: 'var(--red)' },
          { label: 'Reassigned', value: tasks.filter(t => t.status === 'REASSIGNED').length, color: 'var(--purple)' },
        ].map(m => (
          <div key={m.label} className="metric-card">
            <div className="metric-value" style={{ color: m.color }}>{m.value}</div>
            <div className="metric-label">{m.label}</div>
          </div>
        ))}
      </div>

      <div className="two-col" style={{ alignItems: 'start' }}>
        {/* SLA Result */}
        <div>
          {loading && (
            <div className="card" style={{ marginBottom: 16 }}>
              <div style={{ textAlign: 'center', padding: '32px' }}>
                <div className="spinner" style={{ width: 32, height: 32, margin: '0 auto 12px' }} />
                <div style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>SLAAgent scanning tasks...</div>
              </div>
            </div>
          )}

          {result && !loading && (
            <div className="card" style={{ marginBottom: 16 }}>
              <div className="card-title" style={{ color: result.breaches > 0 ? 'var(--red)' : 'var(--green)' }}>
                {result.breaches > 0 ? '🚨 SLA Breaches Detected' : '✅ All Tasks On Track'}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 14 }}>
                {[
                  { label: 'Breaches', value: result.breaches, color: 'var(--red)' },
                  { label: 'Reassigned', value: result.reassignments?.length || 0, color: 'var(--purple)' },
                  { label: 'Risk Score', value: `${result.riskScore || 0}/100`, color: result.riskScore > 70 ? 'var(--red)' : result.riskScore > 40 ? 'var(--yellow)' : 'var(--green)' },
                ].map(m => (
                  <div key={m.label} style={{ background: 'var(--bg-elevated)', padding: '12px', borderRadius: 'var(--radius)', textAlign: 'center' }}>
                    <div style={{ fontSize: 20, fontWeight: 700, color: m.color, fontFamily: 'var(--font-mono)' }}>{m.value}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{m.label}</div>
                  </div>
                ))}
              </div>

              {result.analysis && (
                <div style={{ padding: '10px', background: 'var(--bg-elevated)', borderRadius: 'var(--radius)', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10, borderLeft: '2px solid var(--accent)' }}>
                  <strong>Analysis:</strong> {result.analysis}
                </div>
              )}
              {result.bottleneck && (
                <div style={{ padding: '10px', background: 'var(--red-dim)', borderRadius: 'var(--radius)', fontSize: 12, color: 'var(--red)', borderLeft: '2px solid var(--red)' }}>
                  <strong>Bottleneck:</strong> {result.bottleneck}
                </div>
              )}

              {result.reassignments?.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8, letterSpacing: '0.08em' }}>REASSIGNMENTS MADE</div>
                  {result.reassignments.map((r, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', background: 'var(--bg-elevated)', borderRadius: 6, marginBottom: 6, fontSize: 12 }}>
                      <span style={{ flex: 1, color: 'var(--text-primary)' }}>{r.task}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{r.from}</span>
                      <span style={{ color: 'var(--accent)' }}>→</span>
                      <span style={{ color: 'var(--green)', fontFamily: 'var(--font-mono)' }}>{r.to}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!result && !loading && (
            <div className="card">
              <div className="empty-state">
                <div className="empty-icon">◆</div>
                <div className="empty-text">
                  Click "Seed Overdue Tasks" to create demo data,<br />
                  then "Run SLA Check" to see auto-remediation
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Task List */}
        <div className="card">
          <div className="card-title">All Tasks ({tasks.length})</div>
          {loadingTasks ? (
            <div style={{ textAlign: 'center', padding: 20 }}><div className="spinner" /></div>
          ) : tasks.length === 0 ? (
            <div className="empty-state"><div className="empty-icon">◎</div><div className="empty-text">No tasks yet</div></div>
          ) : (
            <div className="task-list">
              {tasks.map(task => {
                const isOverdue = task.deadline && new Date(task.deadline) < new Date() && task.status !== 'COMPLETED';
                return (
                  <div key={task._id} className={`task-card ${task.slaBreached ? 'sla-breached' : ''}`}>
                    <div className={`task-priority ${task.priority}`} />
                    <div style={{ flex: 1 }}>
                      <div className="task-title">{task.title}</div>
                      <div className="task-meta">
                        <span>👤 {task.reassignedTo || task.owner}</span>
                        {task.deadline && (
                          <span style={{ color: isOverdue ? 'var(--red)' : 'var(--text-muted)' }}>
                            📅 {new Date(task.deadline).toLocaleDateString()}
                            {isOverdue && ' (OVERDUE)'}
                          </span>
                        )}
                        <span className={`badge badge-${task.slaBreached ? 'error' : task.status === 'COMPLETED' ? 'success' : 'info'}`}>
                          {task.status}
                        </span>
                        {task.slaBreached && <span className="badge badge-error">SLA BREACH</span>}
                      </div>
                      {task.reassignedTo && (
                        <div style={{ fontSize: 10, color: 'var(--purple)', fontFamily: 'var(--font-mono)', marginTop: 3 }}>
                          ↳ Reassigned from {task.owner}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
