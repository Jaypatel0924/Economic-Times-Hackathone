// ============================================
// components/MeetingDetailsModal.js
// ============================================
import React, { useState, useEffect } from 'react';
import { getMeetingDetails, getTasksByMeetingFolder } from '../utils/api';

const MeetingDetailsModal = ({ meetingId, isOpen, onClose, notify }) => {
  const [meeting, setMeeting] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isOpen && meetingId) {
      loadMeetingDetails();
    }
  }, [isOpen, meetingId]);

  const loadMeetingDetails = async () => {
    setLoading(true);
    try {
      const res = await getMeetingDetails(meetingId);
      setMeeting(res.data);

      // Load tasks for this meeting if folderName exists
      if (res.data.folderName) {
        try {
          const tasksRes = await getTasksByMeetingFolder(res.data.folderName);
          setTasks(tasksRes.data.tasks || []);
        } catch (err) {
          console.error('Error loading tasks:', err);
        }
      }
    } catch (err) {
      console.error('Error loading meeting details:', err);
      notify('Failed to load meeting details', 'error');
    }
    setLoading(false);
  };

  if (!isOpen) return null;

  if (loading) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal-content" onClick={e => e.stopPropagation()}>
          <div style={{ textAlign: 'center', padding: '40px 20px' }}>
            <div className="spinner" style={{ width: 32, height: 32, margin: '0 auto 16px' }} />
            <div style={{ color: 'var(--text-secondary)' }}>Loading meeting details...</div>
          </div>
        </div>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal-content" onClick={e => e.stopPropagation()}>
          <div style={{ textAlign: 'center', padding: '40px 20px' }}>
            <div style={{ color: 'var(--text-secondary)' }}>Meeting not found</div>
          </div>
        </div>
      </div>
    );
  }

  const meetingDate = new Date(meeting.datetime);
  const rsvpCounts = {
    accepted: meeting.attendees?.filter(a => a.status === 'accepted').length || 0,
    tentative: meeting.attendees?.filter(a => a.status === 'tentative').length || 0,
    declined: meeting.attendees?.filter(a => a.status === 'declined').length || 0,
    invited: meeting.attendees?.filter(a => a.status === 'invited').length || 0
  };

  const statusColors = {
    scheduled: 'var(--accent)',
    'in-progress': 'var(--yellow)',
    completed: 'var(--green)',
    cancelled: 'var(--red)'
  };

  const priorityColors = {
    CRITICAL: 'var(--red)',
    HIGH: 'var(--yellow)',
    MEDIUM: 'var(--accent)',
    LOW: 'var(--text-muted)'
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxHeight: '90vh', overflowY: 'auto', maxWidth: 800 }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 20, paddingBottom: 16, borderBottom: '1px solid var(--border)' }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
              {meeting.title}
            </div>
            <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
              <span>📅 {meetingDate.toLocaleDateString()}</span>
              <span>🕐 {meetingDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              {meeting.duration && <span>⏱️ {meeting.duration} min</span>}
            </div>
          </div>

          {/* Status Badge */}
          <div style={{
            background: statusColors[meeting.status] || 'var(--text-muted)',
            color: '#000',
            padding: '6px 12px',
            borderRadius: 6,
            fontSize: 12,
            fontWeight: 600,
            textTransform: 'capitalize',
            minWidth: 100,
            textAlign: 'center'
          }}>
            {meeting.status}
          </div>

          {/* Close Button */}
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              fontSize: 24,
              cursor: 'pointer',
              padding: 0,
              marginLeft: 12
            }}
          >
            ✕
          </button>
        </div>

        {/* Description */}
        {meeting.description && (
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Description</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {meeting.description}
            </div>
          </div>
        )}

        {/* Meeting Details Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
          {/* Organizer */}
          <div style={{ background: 'var(--bg-elevated)', borderRadius: 'var(--radius)', padding: 12 }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8 }}>Organizer</div>
            <div style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
              {meeting.organizer?.name || 'Unknown'}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {meeting.organizer?.email}
            </div>
          </div>

          {/* Location */}
          {meeting.location && (
            <div style={{ background: 'var(--bg-elevated)', borderRadius: 'var(--radius)', padding: 12 }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 8 }}>Location</div>
              <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                {meeting.location.startsWith('http') ? (
                  <a href={meeting.location} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', textDecoration: 'none' }}>
                    📹 Join Meeting
                  </a>
                ) : (
                  <>{meeting.location}</>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Attendee Summary */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 12 }}>
            Attendees ({meeting.attendees?.length || 0})
          </div>

          {/* RSVP Counts */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8, marginBottom: 12 }}>
            <div style={{ background: 'rgba(0, 229, 160, 0.1)', borderRadius: 'var(--radius)', padding: 10, textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--green)' }}>{rsvpCounts.accepted}</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Accepted</div>
            </div>
            <div style={{ background: 'rgba(255, 184, 0, 0.1)', borderRadius: 'var(--radius)', padding: 10, textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--yellow)' }}>{rsvpCounts.tentative}</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Tentative</div>
            </div>
            <div style={{ background: 'rgba(255, 69, 96, 0.1)', borderRadius: 'var(--radius)', padding: 10, textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--red)' }}>{rsvpCounts.declined}</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Declined</div>
            </div>
            <div style={{ background: 'rgba(0, 212, 255, 0.1)', borderRadius: 'var(--radius)', padding: 10, textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--accent)' }}>{rsvpCounts.invited}</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Awaiting</div>
            </div>
          </div>

          {/* Attendee List */}
          <div style={{ background: 'var(--bg-elevated)', borderRadius: 'var(--radius)', overflow: 'hidden', maxHeight: 300, overflowY: 'auto' }}>
            {meeting.attendees?.map((attendee, idx) => {
              const statusColor = {
                accepted: 'var(--green)',
                tentative: 'var(--yellow)',
                declined: 'var(--red)',
                invited: 'var(--accent)'
              };

              const statusIcon = {
                accepted: '✓',
                tentative: '?',
                declined: '✕',
                invited: '●'
              };

              return (
                <div
                  key={attendee.email}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderBottom: idx < meeting.attendees.length - 1 ? '1px solid var(--border)' : 'none'
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
                      {attendee.name}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {attendee.email}
                    </div>
                  </div>
                  <div style={{
                    background: statusColor[attendee.status],
                    color: '#000',
                    padding: '4px 8px',
                    borderRadius: 4,
                    fontSize: 10,
                    fontWeight: 600,
                    minWidth: 60,
                    textAlign: 'center'
                  }}>
                    {statusIcon[attendee.status]} {attendee.status}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Extracted Tasks */}
        {tasks.length > 0 && (
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 12 }}>
              Tasks Extracted ({tasks.length})
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {tasks.map((task, idx) => (
                <div
                  key={idx}
                  style={{
                    background: 'var(--bg-elevated)',
                    borderRadius: 'var(--radius)',
                    padding: 12,
                    borderLeft: `3px solid ${priorityColors[task.priority] || 'var(--text-muted)'}`
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 6 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', flex: 1 }}>
                      {task.title}
                    </div>
                    <span style={{
                      background: 'var(--bg-base)',
                      color: priorityColors[task.priority],
                      padding: '2px 8px',
                      borderRadius: 3,
                      fontSize: 10,
                      fontWeight: 600
                    }}>
                      {task.priority}
                    </span>
                  </div>

                  {task.description && (
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                      {task.description}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 12, fontSize: 10, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                    <span>👤 {task.owner}</span>
                    {task.deadline && <span>📅 {new Date(task.deadline).toLocaleDateString()}</span>}
                    <span style={{
                      background: task.status === 'COMPLETED' ? 'rgba(0, 229, 160, 0.2)' : 'rgba(255, 184, 0, 0.2)',
                      color: task.status === 'COMPLETED' ? 'var(--green)' : 'var(--yellow)',
                      padding: '2px 6px',
                      borderRadius: 3
                    }}>
                      {task.status}
                    </span>
                  </div>

                  {task.clarificationNeeded && task.clarificationQuestion && (
                    <div style={{
                      marginTop: 8,
                      padding: '8px 10px',
                      background: 'rgba(255, 184, 0, 0.1)',
                      borderRadius: 4,
                      fontSize: 10,
                      color: 'var(--yellow)',
                      borderLeft: '2px solid var(--yellow)'
                    }}>
                      ❓ {task.clarificationQuestion}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tasks.length === 0 && meeting.status !== 'scheduled' && (
          <div style={{
            background: 'var(--bg-elevated)',
            borderRadius: 'var(--radius)',
            padding: 16,
            textAlign: 'center',
            color: 'var(--text-muted)',
            fontSize: 12
          }}>
            No tasks extracted yet. Upload a transcript to extract action items.
          </div>
        )}
      </div>

      <style>{`
        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.7);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
        }

        .modal-content {
          background: var(--bg-surface);
          border-radius: 8px;
          padding: 24px;
          box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
          width: 90%;
          max-width: 800px;
          border: 1px solid var(--border);
        }
      `}</style>
    </div>
  );
};

export default MeetingDetailsModal;
