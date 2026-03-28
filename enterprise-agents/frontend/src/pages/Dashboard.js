// ============================================
// pages/Dashboard.js
// Overview metrics + quick actions
// ============================================
import React, { useState, useEffect } from 'react';
import { fetchMetrics, fetchTasks, seedOverdueTasks } from '../utils/api';

export default function Dashboard({ setPage, notify, user, token }) {
  const [metrics, setMetrics] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [assignmentModal, setAssignmentModal] = useState({
    isOpen: false,
    taskId: null,
    taskTitle: '',
    selectedUser: '',
    availableUsers: []
  });

  const load = async () => {
    setLoading(true);
    try {
      const [mRes, tRes] = await Promise.all([fetchMetrics(), fetchTasks()]);
      setMetrics(mRes.data.metrics);
      setTasks(tRes.data.tasks || []);
    } catch (err) {
      // Backend not connected — show demo data
      setMetrics({ totalTasks: 0, completedTasks: 0, slaBreaches: 0, totalUsers: 0, escalations: 0, timeSaved: '0 minutes' });
      setTasks([]);
    }
    setLoading(false);
  };

  const loadEmployees = async () => {
    try {
      const response = await fetch('http://localhost:5000/api/users/employees', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.employees) {
          const employeeNames = data.employees.map(emp => emp.name);
          setAssignmentModal(prev => ({
            ...prev,
            availableUsers: employeeNames
          }));
        }
      }
    } catch (err) {
      console.error('Failed to fetch employees:', err);
    }
  };

  useEffect(() => { 
    load();
    if (token) loadEmployees();
  }, [token]);

  const handleSeedOverdue = async () => {
    try {
      await seedOverdueTasks();
      notify('Seeded 3 overdue tasks for SLA demo!');
      load();
    } catch {
      notify('Failed to seed tasks — is the backend running?', 'error');
    }
  };

  const handleAssignTask = async (taskId, taskTitle) => {
    setAssignmentModal({
      ...assignmentModal,
      isOpen: true,
      taskId,
      taskTitle,
      selectedUser: ''
    });
    
    // Load employees when modal opens
    try {
      const response = await fetch('http://localhost:5000/api/users/employees', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.employees && Array.isArray(data.employees)) {
          const employeeNames = data.employees.map(emp => emp.name);
          console.log('📋 Loaded employees:', employeeNames);
          setAssignmentModal(prev => ({
            ...prev,
            availableUsers: employeeNames
          }));
        } else {
          console.warn('❌ Unexpected response format:', data);
          notify('Failed to load employees - invalid response format', 'error');
        }
      } else {
        console.error('❌ HTTP error:', response.status);
        notify('Failed to load employees', 'error');
      }
    } catch (err) {
      console.error('❌ Failed to fetch employees:', err);
      notify('Failed to load employees - check if backend is running', 'error');
    }
  };

  const handleConfirmAssignment = async () => {
    if (!assignmentModal.selectedUser) {
      notify('Please select a user to assign', 'error');
      return;
    }
    try {
      const taskId = assignmentModal.taskId;
      
      // Call backend API to update task ownership
      const response = await fetch(`http://localhost:5000/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          owner: assignmentModal.selectedUser,
          status: 'PENDING'
        })
      });

      if (!response.ok) {
        throw new Error('Failed to update task on server');
      }

      // Update local state
      const updatedTasks = tasks.map(t =>
        t._id === assignmentModal.taskId
          ? { ...t, owner: assignmentModal.selectedUser, status: 'PENDING' }
          : t
      );
      setTasks(updatedTasks);
      setAssignmentModal({ ...assignmentModal, isOpen: false });
      notify(`Task assigned to ${assignmentModal.selectedUser}!`, 'success');
    } catch (err) {
      notify(err.message || 'Failed to assign task', 'error');
    }
  };

  const recentTasks = tasks.slice(0, 5);

  return (
    <div style={{
      background: 'var(--bg-base)',
      minHeight: '100vh',
      color: 'var(--text-primary)',
      padding: '32px'
    }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '40px'
      }}>
        <div>
          <h1 style={{
            fontSize: '36px',
            fontWeight: '700',
            color: 'var(--text-primary)',
            margin: '0 0 8px 0',
            letterSpacing: '-0.5px'
          }}>Command Center</h1>
          <p style={{
            fontSize: '13px',
            color: 'var(--text-muted)',
            fontFamily: 'var(--font-mono)',
            margin: 0
          }}>// autonomous enterprise workflow system</p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button style={{
            padding: '10px 16px',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            color: 'var(--text-primary)',
            borderRadius: 'var(--radius)',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: '600',
            transition: 'all 0.2s',
            fontFamily: 'var(--font-sans)'
          }} onClick={load} onMouseEnter={e => e.target.style.background = 'var(--bg-hover)'} onMouseLeave={e => e.target.style.background = 'var(--bg-elevated)'}>
            ↻ REFRESH
          </button>
          <button style={{
            padding: '10px 16px',
            background: 'rgba(255, 69, 96, 0.15)',
            border: '1px solid rgba(255, 69, 96, 0.3)',
            color: 'var(--red)',
            borderRadius: 'var(--radius)',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: '600',
            transition: 'all 0.2s',
            fontFamily: 'var(--font-sans)'
          }} onClick={handleSeedOverdue} onMouseEnter={e => e.target.background = 'rgba(255, 69, 96, 0.25)'} onMouseLeave={e => e.target.background = 'rgba(255, 69, 96, 0.15)'}>
            🗣️ SEED OVERDUE TASKS
          </button>
        </div>
      </div>

      {/* Metrics Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px',
        marginBottom: '40px'
      }}>
        {[
          { icon: '◆', label: 'Tasks Automated', value: loading ? '—' : metrics?.totalTasks ?? 0, sub: 'total in system', color: 'var(--accent)' },
          { icon: '◯', label: 'Completed', value: loading ? '—' : metrics?.completedTasks ?? 0, sub: 'tasks resolved', color: 'var(--green)' },
          { icon: '⊘', label: 'SLA Breaches', value: loading ? '—' : metrics?.slaBreaches ?? 0, sub: 'auto-reassigned', color: 'var(--red)' },
          { icon: '⚠', label: 'Escalations', value: loading ? '—' : metrics?.escalations ?? 0, sub: 'error retries', color: 'var(--yellow)' },
          { icon: '⏱', label: 'Time Saved', value: loading ? '—' : metrics?.timeSaved ?? '0 min', sub: 'est. manual effort', color: 'var(--purple)' },
          { icon: '👤', label: 'Users Onboarded', value: loading ? '—' : metrics?.totalUsers ?? 0, sub: 'via AI agent', color: 'var(--accent)' }
        ].map((metric, idx) => (
          <div key={idx} style={{
            background: 'var(--bg-elevated)',
            border: `1px solid rgba(${metric.color === 'var(--accent)' ? '0, 212, 255' : metric.color === 'var(--green)' ? '0, 229, 160' : metric.color === 'var(--red)' ? '255, 69, 96' : metric.color === 'var(--yellow)' ? '255, 184, 0' : '167, 139, 250'}, 0.2)`,
            borderRadius: 'var(--radius)',
            padding: '24px',
            transition: 'all 0.3s'
          }} onMouseEnter={e => {
            e.currentTarget.style.background = 'var(--bg-hover)';
            e.currentTarget.style.borderColor = metric.color;
            e.currentTarget.style.boxShadow = `0 0 20px ${metric.color}40`;
          }} onMouseLeave={e => {
            e.currentTarget.style.background = 'var(--bg-elevated)';
            e.currentTarget.style.borderColor = `rgba(${metric.color === 'var(--accent)' ? '0, 212, 255' : metric.color === 'var(--green)' ? '0, 229, 160' : metric.color === 'var(--red)' ? '255, 69, 96' : metric.color === 'var(--yellow)' ? '255, 184, 0' : '167, 139, 250'}, 0.2)`;
            e.currentTarget.style.boxShadow = 'none';
          }}>
            <div style={{ fontSize: '32px', marginBottom: '12px', color: metric.color }}>{metric.icon}</div>
            <div style={{ fontSize: '28px', fontWeight: '700', color: metric.color, marginBottom: '8px' }}>{metric.value}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-primary)', fontWeight: '600', marginBottom: '4px' }}>{metric.label}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{metric.sub}</div>
          </div>
        ))}
      </div>

      {/* Two Column Layout */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '24px',
        marginBottom: '40px'
      }}>
        {/* Quick Actions */}
        <div style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '24px'
        }}>
          <h3 style={{
            fontSize: '14px',
            fontWeight: '700',
            color: 'var(--text-primary)',
            textTransform: 'uppercase',
            letterSpacing: '0.1em',
            marginBottom: '20px',
            color: 'var(--text-muted)',
            borderBottom: '1px solid var(--border)',
            paddingBottom: '12px'
          }}>Quick Actions</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {[
              { icon: '◈', label: 'RUN FULL WORKFLOW', sub: 'ORCHESTRATE ALL 6 STEPS AUTONOMOUSLY', page: 'workflow', color: 'var(--accent)' },
              { icon: '◉', label: 'PROCESS MEETING', sub: 'EXTRACT TASKS FROM TRANSCRIPT', page: 'meeting', color: 'var(--green)' },
              { icon: '◎', label: 'ONBOARD EMPLOYEE', sub: 'AUTOMATE NEW HIRE WORKFLOW', page: 'onboarding', color: 'var(--yellow)' },
              { icon: '◆', label: 'CHECK SLA STATUS', sub: 'DETECT & FIX BREACHES', page: 'sla', color: 'var(--red)' },
              { icon: '▣', label: 'VIEW AGENT LOGS', sub: 'MONITOR ALL AGENT ACTIVITY', page: 'logs', color: 'var(--purple)' }
            ].map(action => (
              <button key={action.page} style={{
                display: 'flex',
                alignItems: 'center',
                gap: '16px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                padding: '16px 16px',
                cursor: 'pointer',
                transition: 'all 0.2s',
                color: 'var(--text-primary)',
                fontFamily: 'var(--font-sans)',
                fontSize: '13px'
              }} onClick={() => setPage(action.page)} onMouseEnter={e => {
                e.currentTarget.style.background = 'var(--bg-hover)';
                e.currentTarget.style.borderColor = action.color;
              }} onMouseLeave={e => {
                e.currentTarget.style.background = 'var(--bg-surface)';
                e.currentTarget.style.borderColor = 'var(--border)';
              }}>
                <span style={{ fontSize: '20px', color: action.color, minWidth: '24px' }}>{action.icon}</span>
                <div style={{ textAlign: 'left', flex: 1 }}>
                  <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-primary)' }}>{action.label}</div>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{action.sub}</div>
                </div>
                <span style={{ color: 'var(--text-muted)' }}>→</span>
              </button>
            ))}
          </div>
        </div>

        {/* Recent Tasks */}
        <div style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '24px'
        }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '20px',
            borderBottom: '1px solid var(--border)',
            paddingBottom: '12px'
          }}>
            <h3 style={{
              fontSize: '14px',
              fontWeight: '700',
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              margin: 0
            }}>Recent Tasks</h3>
            <button style={{
              padding: '6px 12px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius)',
              cursor: 'pointer',
              fontSize: '10px',
              fontWeight: '600',
              transition: 'all 0.2s',
              fontFamily: 'var(--font-sans)'
            }} onClick={() => setPage('logs')} onMouseEnter={e => e.target.style.background = 'var(--bg-hover)'} onMouseLeave={e => e.target.style.background = 'var(--bg-surface)'}>
              VIEW ALL
            </button>
          </div>
          {recentTasks.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)' }}>
              <div style={{ fontSize: '32px', marginBottom: '8px' }}>◎</div>
              <div style={{ fontSize: '12px' }}>No tasks yet.<br/>Run a workflow to generate tasks.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {recentTasks.map(task => (
                <div key={task._id} style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)',
                  padding: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  transition: 'all 0.2s'
                }} onMouseEnter={e => {
                  e.currentTarget.style.borderColor = task.slaBreached ? 'var(--red)' : 'var(--accent)';
                  e.currentTarget.style.background = 'var(--bg-hover)';
                }} onMouseLeave={e => {
                  e.currentTarget.style.borderColor = 'var(--border)';
                  e.currentTarget.style.background = 'var(--bg-surface)';
                }}>
                  <div style={{
                    width: '4px',
                    height: '4px',
                    borderRadius: '50%',
                    background: task.priority === 'HIGH' ? 'var(--red)' : task.priority === 'MEDIUM' ? 'var(--yellow)' : 'var(--green)'
                  }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-primary)', marginBottom: '4px' }}>{task.title}</div>
                    <div style={{ display: 'flex', gap: '8px', fontSize: '10px', color: 'var(--text-muted)' }}>
                      <span>{task.owner}</span>
                      <span style={{ background: task.status === 'COMPLETED' ? 'rgba(0, 229, 160, 0.15)' : task.slaBreached ? 'rgba(255, 69, 96, 0.15)' : 'rgba(0, 212, 255, 0.15)', color: task.status === 'COMPLETED' ? 'var(--green)' : task.slaBreached ? 'var(--red)' : 'var(--accent)', padding: '2px 8px', borderRadius: '4px' }}>
                        {task.status}
                      </span>
                      {task.slaBreached && <span style={{ color: 'var(--red)' }}>⚠️ SLA BREACH</span>}
                    </div>
                  </div>
                  {task.owner === 'UNASSIGNED' && (
                    <button style={{
                      padding: '6px 12px',
                      background: 'rgba(0, 212, 255, 0.15)',
                      border: '1px solid rgba(0, 212, 255, 0.3)',
                      color: 'var(--accent)',
                      borderRadius: 'var(--radius)',
                      cursor: 'pointer',
                      fontSize: '11px',
                      fontWeight: '600',
                      transition: 'all 0.2s',
                      fontFamily: 'var(--font-sans)',
                      whiteSpace: 'nowrap'
                    }} onClick={() => handleAssignTask(task._id, task.title)} onMouseEnter={e => e.target.style.background = 'rgba(0, 212, 255, 0.25)'} onMouseLeave={e => e.target.style.background = 'rgba(0, 212, 255, 0.15)'}>
                      👤 ASSIGN
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Agent Architecture */}
      <div style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius)',
        padding: '24px'
      }}>
        <h3 style={{
          fontSize: '14px',
          fontWeight: '700',
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '0.1em',
          marginBottom: '20px',
          borderBottom: '1px solid var(--border)',
          paddingBottom: '12px'
        }}>Agent Architecture</h3>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
          gap: '16px'
        }}>
          {[
            { name: 'Orchestrator', role: 'Coordinates 6-step workflow', icon: '◈', color: 'var(--accent)' },
            { name: 'Meeting Agent', role: 'Transcript → Tasks via LLM', icon: '◉', color: 'var(--green)' },
            { name: 'Onboarding', role: 'Account + email + calendar', icon: '◎', color: 'var(--yellow)' },
            { name: 'SLA Agent', role: 'Breach detection + reassign', icon: '◆', color: 'var(--red)' },
            { name: 'Error Handler', role: 'Retry × 2 → escalate', icon: '⚡', color: 'var(--purple)' }
          ].map(agent => (
            <div key={agent.name} style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              padding: '16px',
              textAlign: 'center',
              transition: 'all 0.2s',
              cursor: 'pointer'
            }} onMouseEnter={e => {
              e.currentTarget.style.borderColor = agent.color;
              e.currentTarget.style.boxShadow = `0 0 20px ${agent.color}40`;
            }} onMouseLeave={e => {
              e.currentTarget.style.borderColor = 'var(--border)';
              e.currentTarget.style.boxShadow = 'none';
            }}>
              <div style={{ fontSize: '32px', marginBottom: '12px', color: agent.color }}>{agent.icon}</div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '8px' }}>{agent.name}</div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{agent.role}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Assignment Modal */}
      {assignmentModal.isOpen && (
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
            borderRadius: '8px',
            padding: '24px',
            minWidth: '400px',
            border: '1px solid var(--border)',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)'
          }}>
            <div style={{ fontSize: '16px', fontWeight: '700', marginBottom: '16px', color: 'var(--text-primary)' }}>
              👤 Assign Task
            </div>
            <div style={{
              fontSize: '13px',
              marginBottom: '16px',
              color: 'var(--text-muted)',
              fontFamily: 'var(--font-mono)',
              padding: '12px',
              background: 'var(--bg-surface)',
              borderRadius: '4px'
            }}>
              Task: <strong>{assignmentModal.taskTitle}</strong>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <label style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: '600',
                marginBottom: '8px',
                color: 'var(--text-primary)',
                textTransform: 'uppercase',
                letterSpacing: '0.05em'
              }}>
                Select User
              </label>
              <select
                value={assignmentModal.selectedUser}
                onChange={(e) => setAssignmentModal({ ...assignmentModal, selectedUser: e.target.value })}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '4px',
                  border: '1px solid var(--border)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  fontSize: '13px',
                  fontFamily: 'var(--font-sans)',
                  cursor: 'pointer'
                }}
              >
                <option value="">-- Select a user --</option>
                {assignmentModal.availableUsers.map(user => (
                  <option key={user} value={user}>{user}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                style={{
                  padding: '10px 16px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius)',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: '600',
                  transition: 'all 0.2s',
                  fontFamily: 'var(--font-sans)'
                }}
                onClick={() => setAssignmentModal({ ...assignmentModal, isOpen: false })}
                onMouseEnter={e => e.target.style.background = 'var(--bg-hover)'} 
                onMouseLeave={e => e.target.style.background = 'var(--bg-surface)'}
              >
                Cancel
              </button>
              <button
                style={{
                  padding: '10px 16px',
                  background: 'rgba(0, 212, 255, 0.15)',
                  border: '1px solid rgba(0, 212, 255, 0.3)',
                  color: 'var(--accent)',
                  borderRadius: 'var(--radius)',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: '600',
                  transition: 'all 0.2s',
                  fontFamily: 'var(--font-sans)'
                }}
                onClick={handleConfirmAssignment}
                onMouseEnter={e => e.target.style.background = 'rgba(0, 212, 255, 0.25)'} 
                onMouseLeave={e => e.target.style.background = 'rgba(0, 212, 255, 0.15)'}
              >
                ✓ Assign Task
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
