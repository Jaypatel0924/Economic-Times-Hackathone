// ============================================
// components/MyMeetingInvitations.js
// ============================================
import React, { useState, useEffect } from 'react';
import { getMeetings, respondToMeeting } from '../utils/api';

const MyMeetingInvitations = ({ notify }) => {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [responding, setResponding] = useState(null);
  const [currentUser, setCurrentUser] = useState({ email: '', role: '' });

  useEffect(() => {
    // Get current user from localStorage (set during login)
    const userData = JSON.parse(localStorage.getItem('user') || '{}');
    console.log('👤 MyMeetingInvitations loaded for user:', userData.email, 'role:', userData.role);
    
    setCurrentUser({
      email: userData.email || '',
      role: userData.role || ''
    });

    // Admin users don't see meeting invitations
    if (userData.role === 'admin') {
      console.log('🚫 User is admin, hiding invitations');
      setLoading(false);
      return;
    }

    loadMeetings();
  }, []);

  const loadMeetings = async () => {
    setLoading(true);
    try {
      console.log('📋 Loading meetings from API...');
      const res = await getMeetings();
      
      console.log('📋 API Response:', res.data);
      
      if (res.data.meetings) {
        // Filter to show only meetings where current user is invited
        const userData = JSON.parse(localStorage.getItem('user') || '{}');
        const userEmail = userData.email;

        console.log(`🔍 Filtering for user: ${userEmail}`);
        console.log(`📋 Total meetings from API: ${res.data.meetings.length}`);

        const myMeetings = res.data.meetings.filter(meeting => {
          const hasUser = meeting.attendees?.some(att => att.email === userEmail);
          console.log(`  - Meeting: "${meeting.title}", organizer: ${meeting.organizer?.name || meeting.organizer?.email || 'NULL'}, attendees: ${meeting.attendees?.length || 0}, user is attendee: ${hasUser}`);
          return hasUser;
        });

        console.log(`✅ Filtered down to ${myMeetings.length} meetings for current user`);
        setMeetings(myMeetings);
      } else {
        console.warn('⚠️ No meetings array in API response');
        setMeetings([]);
      }
    } catch (err) {
      console.error('❌ Error loading meetings:', err);
      notify('Failed to load meeting invitations', 'error');
    }
    setLoading(false);
  };

  const handleRespond = async (meetingId, response) => {
    setResponding(meetingId);
    try {
      const res = await respondToMeeting(meetingId, response);
      if (res.data.success) {
        notify(`You have ${response} the meeting invitation`);
        await loadMeetings();
      }
    } catch (err) {
      notify(err.response?.data?.error || 'Failed to respond to meeting', 'error');
    }
    setResponding(null);
  };

  const isUserOrganizer = (meeting) => {
    // Check if current user is the organizer of the meeting
    return meeting.organizer?.email === currentUser.email;
  };

  const getMyRsvpStatus = (meeting) => {
    const userEmail = currentUser.email;
    const attendee = meeting.attendees.find(att => att.email === userEmail);
    return attendee?.status || 'invited';
  };

  const getStatusColor = (status) => {
    const colors = {
      accepted: 'var(--green)',
      tentative: 'var(--yellow)',
      declined: 'var(--red)',
      invited: 'var(--accent)'
    };
    return colors[status] || 'var(--text-muted)';
  };

  const getStatusIcon = (status) => {
    const icons = {
      accepted: '✓',
      tentative: '?',
      declined: '✕',
      invited: '●'
    };
    return icons[status] || '○';
  };

  const getAttendeeRsvpCounts = (meeting) => {
    const statuses = {
      accepted: 0,
      tentative: 0,
      declined: 0,
      invited: 0
    };

    meeting.attendees.forEach(att => {
      statuses[att.status]++;
    });

    return statuses;
  };

  if (loading) {
    return (
      <div className="card">
        <div style={{ textAlign: 'center', padding: '20px' }}>
          <div className="spinner" style={{ width: 24, height: 24, margin: '0 auto 8px' }} />
          <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>Loading your invitations...</div>
        </div>
      </div>
    );
  }

  // Admins don't see meeting invitations - only employees
  if (currentUser.role === 'admin') {
    return null;
  }

  if (meetings.length === 0) {
    return (
      <div className="card">
        <div className="empty-state">
          <div className="empty-icon">📅</div>
          <div className="empty-text">No meeting invitations</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
            You don't have any meeting invitations at this time
          </div>
        </div>
      </div>
    );
  }

  // Separate into upcoming and past
  const now = new Date();
  const upcoming = meetings.filter(m => new Date(m.datetime) > now);
  const past = meetings.filter(m => new Date(m.datetime) <= now);

  return (
    <div>
      {/* Upcoming Section */}
      {upcoming.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-title">📅 Upcoming Meetings ({upcoming.length})</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {upcoming.map(meeting => {
              const myStatus = getMyRsvpStatus(meeting);
              const rsvpCounts = getAttendeeRsvpCounts(meeting);
              const meetingDate = new Date(meeting.datetime);

              return (
                <div
                  key={meeting.meetingId}
                  style={{
                    background: 'var(--bg-elevated)',
                    borderRadius: 'var(--radius)',
                    padding: 12,
                    borderLeft: `3px solid ${getStatusColor(myStatus)}`
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 8 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
                        {meeting.title}
                      </div>
                      <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                        <span>📅 {meetingDate.toLocaleDateString()}</span>
                        <span>🕐 {meetingDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        {meeting.duration && <span>⏱️ {meeting.duration} min</span>}
                        {meeting.location && <span>📍 {meeting.location}</span>}
                      </div>
                      {meeting.description && (
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                          {meeting.description}
                        </div>
                      )}
                    </div>

                    {/* RSVP Status Badge */}
                    <div
                      style={{
                        background: getStatusColor(myStatus),
                        color: '#000',
                        padding: '4px 8px',
                        borderRadius: 4,
                        fontSize: 11,
                        fontWeight: 600,
                        marginLeft: 12,
                        minWidth: 70,
                        textAlign: 'center'
                      }}
                    >
                      {getStatusIcon(myStatus)} {myStatus.toUpperCase()}
                    </div>
                  </div>

                  {/* Organizer */}
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>
                    👤 Organized by: <strong>{meeting.organizer?.name || meeting.organizer?.email || 'System'}</strong>
                    {!meeting.organizer?.name && console.log('⚠️ Missing organizer name for meeting:', meeting.title, 'organizer:', meeting.organizer)}
                  </div>

                  {/* Attendee Summary */}
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 10 }}>
                    <span style={{ display: 'inline-block', marginRight: 12 }}>
                      <span style={{ color: 'var(--green)' }}>✓</span> {rsvpCounts.accepted} accepted
                    </span>
                    <span style={{ display: 'inline-block', marginRight: 12 }}>
                      <span style={{ color: 'var(--yellow)' }}>?</span> {rsvpCounts.tentative} tentative
                    </span>
                    <span style={{ display: 'inline-block', marginRight: 12 }}>
                      <span style={{ color: 'var(--red)' }}>✕</span> {rsvpCounts.declined} declined
                    </span>
                    <span style={{ display: 'inline-block' }}>
                      <span style={{ color: 'var(--accent)' }}>●</span> {rsvpCounts.invited} awaiting
                    </span>
                  </div>

                  {/* Full Attendee List */}
                  <details style={{ fontSize: 11, marginBottom: 10 }}>
                    <summary style={{ cursor: 'pointer', color: 'var(--accent)', marginBottom: 6 }}>
                      See all {meeting.attendees.length} attendees
                    </summary>
                    <div style={{ background: 'var(--bg-base)', padding: 8, borderRadius: 4, marginTop: 6 }}>
                      {meeting.attendees.map(att => (
                        <div
                          key={att.email}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '4px 0',
                            borderBottom: '1px solid var(--border)',
                            fontSize: 10
                          }}
                        >
                          <div>
                            <strong style={{ color: 'var(--text-primary)' }}>{att.name}</strong>
                            <div style={{ color: 'var(--text-muted)' }}>{att.email}</div>
                          </div>
                          <span style={{ color: getStatusColor(att.status) }}>
                            {getStatusIcon(att.status)} {att.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </details>

                  {/* RSVP Buttons - Hidden from organizer */}
                  {myStatus === 'invited' && !isUserOrganizer(meeting) && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        className="btn btn-primary"
                        style={{ fontSize: 11, padding: '6px 10px', flex: 1 }}
                        onClick={() => handleRespond(meeting.meetingId, 'accepted')}
                        disabled={responding === meeting.meetingId}
                      >
                        ✓ Accept
                      </button>
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: 11, padding: '6px 10px', flex: 1 }}
                        onClick={() => handleRespond(meeting.meetingId, 'tentative')}
                        disabled={responding === meeting.meetingId}
                      >
                        ? Tentative
                      </button>
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: 11, padding: '6px 10px', flex: 1 }}
                        onClick={() => handleRespond(meeting.meetingId, 'declined')}
                        disabled={responding === meeting.meetingId}
                      >
                        ✕ Decline
                      </button>
                    </div>
                  )}

                  {isUserOrganizer(meeting) && (
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                      ✓ You are the organizer of this meeting
                    </div>
                  )}

                  {myStatus !== 'invited' && !isUserOrganizer(meeting) && (
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                      You have already {myStatus} this invitation
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Past Section */}
      {past.length > 0 && (
        <div className="card">
          <div className="card-title">📋 Past Meetings ({past.length})</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {past.map(meeting => {
              const myStatus = getMyRsvpStatus(meeting);
              const meetingDate = new Date(meeting.datetime);

              return (
                <div
                  key={meeting.meetingId}
                  style={{
                    background: 'var(--bg-elevated)',
                    borderRadius: 'var(--radius)',
                    padding: 12,
                    opacity: 0.7,
                    borderLeft: `3px solid var(--border)`
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
                        {meeting.title}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        {meetingDate.toLocaleDateString()} · {meetingDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      {isUserOrganizer(meeting) ? '👤 Organizer' : myStatus}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default MyMeetingInvitations;
