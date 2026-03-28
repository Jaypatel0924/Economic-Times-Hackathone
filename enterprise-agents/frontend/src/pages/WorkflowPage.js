// ============================================
// pages/WorkflowPage.js
// Full autonomous 6-step orchestrated workflow
// ============================================
import React, { useState } from 'react';
import { runWorkflow } from '../utils/api';

const DEMO_TRANSCRIPT = `Project Sync Meeting — Q4 Launch
Date: Today | Attendees: Alice Chen, Bob Smith, Carol White, David Park

Alice: We need to deploy the new authentication service before end of this week. Bob, can you handle that?
Bob: Sure, I'll take that. Should be done by Thursday.

Carol: The API documentation is way out of date. Someone needs to rewrite it.
[No one volunteers]

David: I'll set up the monitoring dashboard. Medium priority, can do it by next Monday.

Alice: We also need to run a full security audit before launch. This is critical — needs to be done by Friday.
Carol: I can lead that.

Bob: Someone should also update the deployment scripts. Not urgent, maybe by end of month.
[No one claims this task]

Alice: Lastly, the QA regression suite needs to run before we go live. David, can you coordinate that?
David: Yes, I'll schedule it for Wednesday.`;

const STEPS = [
  { num: 1, name: 'Input Validation',    agent: 'OrchestratorAgent', icon: '🔎' },
  { num: 2, name: 'Meeting Analysis',    agent: 'MeetingAgent',      icon: '📋' },
  { num: 3, name: 'Task Persistence',    agent: 'OrchestratorAgent', icon: '💾' },
  { num: 4, name: 'Employee Onboarding', agent: 'OnboardingAgent',   icon: '👤' },
  { num: 5, name: 'SLA Monitoring',      agent: 'SLAAgent',          icon: '⏰' },
  { num: 6, name: 'Final Report',        agent: 'OrchestratorAgent', icon: '🏁' },
];

export default function WorkflowPage({ notify }) {
  const [transcript, setTranscript] = useState(DEMO_TRANSCRIPT);
  const [withEmployee, setWithEmployee] = useState(true);
  const [employee, setEmployee] = useState({ name: 'Sarah Johnson', email: 'sarah.johnson@company.com', role: 'Software Engineer', department: 'Engineering' });
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [activeStep, setActiveStep] = useState(0);
  const [stepStatuses, setStepStatuses] = useState({});

  const handleRun = async () => {
    setRunning(true);
    setResult(null);
    setStepStatuses({});
    setActiveStep(1);

    // Animate steps as they progress
    const stepDelay = (n) => new Promise(r => setTimeout(r, n));

    try {
      // Show step animation while waiting
      const animateSteps = async () => {
        for (let i = 1; i <= 6; i++) {
          setActiveStep(i);
          await stepDelay(i === 4 && withEmployee ? 4000 : i === 2 ? 5000 : 1500);
        }
      };
      const animPromise = animateSteps();

      const payload = {
        transcript,
        employeeData: withEmployee ? employee : null
      };
      const res = await runWorkflow(payload);

      await animPromise; // wait for animation to catch up

      const data = res.data;

      // Map real results to step statuses
      const statuses = {};
      (data.stepResults || []).forEach(s => {
        statuses[s.step] = s.status;
      });
      setStepStatuses(statuses);
      setActiveStep(7); // all done
      setResult(data);
      notify(`Workflow ${data.workflowId} completed — ${data.metrics?.tasksAutomated || 0} tasks automated!`);
    } catch (err) {
      setActiveStep(0);
      notify(err.response?.data?.error || err.message || 'Workflow failed', 'error');
    }
    setRunning(false);
  };

  const getStepStatus = (stepNum) => {
    if (stepStatuses[stepNum]) return stepStatuses[stepNum].toLowerCase();
    if (activeStep === stepNum && running) return 'active';
    if (activeStep > stepNum && running) return 'success';
    if (!running && result) return 'success';
    return 'pending';
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Full Autonomous Workflow</div>
        <div className="page-subtitle">// orchestrator executes 6 sequential steps with all agents</div>
      </div>

      <div className="two-col" style={{ alignItems: 'start' }}>
        {/* Left: Input */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div className="card-title">Meeting Transcript</div>
            <div className="form-group">
              <textarea
                className="form-textarea"
                style={{ minHeight: 200 }}
                value={transcript}
                onChange={e => setTranscript(e.target.value)}
                placeholder="Paste meeting transcript here..."
              />
            </div>
            <button className="btn btn-secondary" style={{ fontSize: 11 }} onClick={() => setTranscript(DEMO_TRANSCRIPT)}>
              ↩ Load Demo Transcript
            </button>
          </div>

          <div className="card">
            <div className="card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>New Employee (Optional)</span>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                <input type="checkbox" checked={withEmployee} onChange={e => setWithEmployee(e.target.checked)} />
                Include
              </label>
            </div>
            {withEmployee && (
              <>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Full Name</label>
                    <input className="form-input" value={employee.name} onChange={e => setEmployee({...employee, name: e.target.value})} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Email</label>
                    <input className="form-input" value={employee.email} onChange={e => setEmployee({...employee, email: e.target.value})} />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Role</label>
                    <input className="form-input" value={employee.role} onChange={e => setEmployee({...employee, role: e.target.value})} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Department</label>
                    <input className="form-input" value={employee.department} onChange={e => setEmployee({...employee, department: e.target.value})} />
                  </div>
                </div>
              </>
            )}
          </div>

          <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '14px' }}
            onClick={handleRun} disabled={running || !transcript.trim()}>
            {running ? <><div className="spinner" /> Running Workflow...</> : '◈ Launch Autonomous Workflow'}
          </button>
        </div>

        {/* Right: Step Visualization */}
        <div className="card" style={{ minHeight: 400 }}>
          <div className="card-title">Workflow Execution</div>
          <div className="workflow-steps">
            {STEPS.map((step, idx) => {
              const status = getStepStatus(step.num);
              return (
                <div key={step.num} className="workflow-step">
                  <div className="step-connector">
                    <div className={`step-circle ${status}`}>
                      {status === 'active' ? <div className="spinner" style={{ width: 14, height: 14 }} /> :
                       status === 'success' ? '✓' :
                       status === 'error' ? '✗' :
                       status === 'skipped' ? '—' :
                       step.num}
                    </div>
                    {idx < STEPS.length - 1 && (
                      <div className={`step-line ${status === 'success' || (!running && result) ? 'done' : ''}`} />
                    )}
                  </div>
                  <div className="step-content">
                    <div className="step-name">
                      {step.icon} {step.name}
                      {status === 'active' && <span style={{ color: 'var(--accent)', marginLeft: 8, fontSize: 11 }}>● running...</span>}
                    </div>
                    <div className="step-detail">
                      Agent: {step.agent}
                      {result?.stepResults?.[idx] && (
                        <span style={{ marginLeft: 8, color: 'var(--green)' }}>
                          — {result.stepResults[idx].status}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Results Summary */}
          {result && (
            <div style={{ marginTop: 20, padding: '14px', background: 'var(--bg-hover)', borderRadius: 'var(--radius)', border: '1px solid var(--green)', borderLeft: '3px solid var(--green)' }}>
              <div style={{ fontSize: 11, color: 'var(--green)', fontWeight: 700, marginBottom: 8, letterSpacing: '0.08em' }}>WORKFLOW COMPLETE</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11, fontFamily: 'var(--font-mono)' }}>
                <div><span style={{ color: 'var(--text-muted)' }}>ID: </span>{result.workflowId}</div>
                <div><span style={{ color: 'var(--text-muted)' }}>Duration: </span>{result.metrics?.duration}</div>
                <div><span style={{ color: 'var(--text-muted)' }}>Tasks: </span>{result.metrics?.tasksAutomated}</div>
                <div><span style={{ color: 'var(--text-muted)' }}>SLA Fixes: </span>{result.metrics?.reassignments}</div>
                <div><span style={{ color: 'var(--text-muted)' }}>Time Saved: </span>{result.metrics?.timeSaved}</div>
                <div><span style={{ color: 'var(--text-muted)' }}>Onboarding: </span>{result.metrics?.onboardingCompleted ? '✓' : 'skipped'}</div>
              </div>
            </div>
          )}

          {/* Extracted Tasks */}
          {result?.tasks?.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div className="card-title">Extracted Tasks ({result.tasks.length})</div>
              <div className="task-list">
                {result.tasks.map((task, i) => (
                  <div key={i} className={`task-card ${task.owner === 'UNASSIGNED' ? 'unassigned' : ''}`}>
                    <div className={`task-priority ${task.priority}`} />
                    <div style={{ flex: 1 }}>
                      <div className="task-title">{task.title}</div>
                      <div className="task-meta">
                        <span>{task.owner}</span>
                        <span className="badge badge-info">{task.priority}</span>
                        {task.clarificationNeeded && <span className="badge badge-warning">NEEDS OWNER</span>}
                      </div>
                      {task.clarificationQuestion && (
                        <div style={{ fontSize: 11, color: 'var(--yellow)', marginTop: 4, fontStyle: 'italic' }}>
                          ❓ {task.clarificationQuestion}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
