// ============================================
// pages/LogsPage.js — Agent Activity Log Viewer
// ============================================
import React, { useState, useEffect, useRef } from 'react';
import { fetchLogs } from '../utils/api';

const STATUS_COLOR = {
  SUCCESS:  'var(--green)',
  FAILURE:  'var(--red)',
  RETRY:    'var(--yellow)',
  ESCALATED:'var(--purple)',
  INFO:     'var(--text-muted)',
};

const AGENT_COLOR = {
  OrchestratorAgent: 'var(--accent)',
  MeetingAgent:      'var(--green)',
  OnboardingAgent:   'var(--yellow)',
  SLAAgent:          'var(--red)',
  ErrorHandlingAgent:'var(--purple)',
};

export default function LogsPage() {
  const [logs, setLogs]           = useState([]);
  const [loading, setLoading]     = useState(false);
  const [filter, setFilter]       = useState('ALL');
  const [agentFilter, setAgentFilter] = useState('ALL');
  const [autoRefresh, setAutoRefresh] = useState(false);
  const intervalRef = useRef(null);
  const listRef = useRef(null);

  const loadLogs = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetchLogs(200);
      setLogs(res.data.logs || []);
    } catch {}
    if (!silent) setLoading(false);
  };

  useEffect(() => {
    loadLogs();
    return () => clearInterval(intervalRef.current);
  }, []);

  useEffect(() => {
    clearInterval(intervalRef.current);
    if (autoRefresh) {
      intervalRef.current = setInterval(() => loadLogs(true), 3000);
    }
  }, [autoRefresh]);

  const STATUS_OPTIONS = ['ALL', 'SUCCESS', 'FAILURE', 'RETRY', 'ESCALATED', 'INFO'];
  const AGENT_OPTIONS  = ['ALL', 'OrchestratorAgent', 'MeetingAgent', 'OnboardingAgent', 'SLAAgent', 'ErrorHandlingAgent'];

  const filtered = logs.filter(log => {
    const statusOk = filter === 'ALL'      || log.status    === filter;
    const agentOk  = agentFilter === 'ALL' || log.agentName === agentFilter;
    return statusOk && agentOk;
  });

  // Count by status for summary
  const counts = logs.reduce((acc, l) => {
    acc[l.status] = (acc[l.status] || 0) + 1;
    return acc;
  }, {});

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="page-title">Agent Activity Logs</div>
            <div className="page-subtitle">// real-time view of all agent actions, retries & escalations</div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer', color: autoRefresh ? 'var(--green)' : 'var(--text-muted)' }}>
              <input type="checkbox" checked={autoRefresh} onChange={e => setAutoRefresh(e.target.checked)} />
              Auto-refresh
              {autoRefresh && <div className="status-dot" />}
            </label>
            <button className="btn btn-secondary" onClick={() => loadLogs()} disabled={loading}>
              {loading ? <div className="spinner" /> : '↻'} Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Summary counters */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {Object.entries(STATUS_COLOR).map(([status, color]) => (
          <div key={status} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 6, padding: '6px 12px', fontSize: 12 }}>
            <span style={{ color, fontWeight: 700 }}>{counts[status] || 0}</span>
            <span style={{ color: 'var(--text-muted)', marginLeft: 6 }}>{status}</span>
          </div>
        ))}
        <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 6, padding: '6px 12px', fontSize: 12 }}>
          <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{logs.length}</span>
          <span style={{ color: 'var(--text-muted)', marginLeft: 6 }}>TOTAL</span>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4, letterSpacing: '0.08em' }}>STATUS</div>
          <div className="tabs">
            {STATUS_OPTIONS.map(s => (
              <button key={s} className={`tab ${filter === s ? 'active' : ''}`} onClick={() => setFilter(s)}>{s}</button>
            ))}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4, letterSpacing: '0.08em' }}>AGENT</div>
          <select className="form-select" style={{ width: 200 }} value={agentFilter} onChange={e => setAgentFilter(e.target.value)}>
            {AGENT_OPTIONS.map(a => <option key={a}>{a}</option>)}
          </select>
        </div>

        <div style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', alignSelf: 'flex-end', paddingBottom: 4 }}>
          showing {filtered.length} / {logs.length} entries
        </div>
      </div>

      {/* Log Entries */}
      {filtered.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-icon">▣</div>
            <div className="empty-text">
              {logs.length === 0
                ? 'No logs yet — run a workflow or agent to see activity here'
                : 'No logs match the current filters'}
            </div>
          </div>
        </div>
      ) : (
        <div ref={listRef} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {filtered.map((log, i) => (
            <div key={log._id || i} className={`log-entry ${log.status}`}>
              {/* Timestamp */}
              <div className="log-time">
                <div>{new Date(log.timestamp).toLocaleTimeString()}</div>
                <div style={{ fontSize: 9, marginTop: 2 }}>{new Date(log.timestamp).toLocaleDateString()}</div>
                {log.step > 0 && <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2 }}>step {log.step}</div>}
              </div>

              {/* Agent name */}
              <div>
                <div className="log-agent" style={{ color: AGENT_COLOR[log.agentName] || 'var(--accent)' }}>
                  {log.agentName}
                </div>
                <span className={`badge badge-${log.status === 'SUCCESS' ? 'success' : log.status === 'FAILURE' ? 'error' : log.status === 'RETRY' ? 'warning' : log.status === 'ESCALATED' ? 'purple' : 'neutral'}`} style={{ marginTop: 4 }}>
                  {log.status}
                </span>
              </div>

              {/* Action */}
              <div>
                <div className="log-action">{log.action}</div>
                {log.workflowId && (
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3, fontFamily: 'var(--font-mono)' }}>
                    {log.workflowId}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
