// ============================================
// App.js — Main Application Shell with Authentication
// ============================================
import React, { useState, useEffect } from 'react';
import Dashboard from './pages/Dashboard';
import MeetingPage from './pages/MeetingPage';
import OnboardingPage from './pages/OnboardingPage';
import SLAPage from './pages/SLAPage';
import LogsPage from './pages/LogsPage';
import WorkflowPage from './pages/WorkflowPage';
import LoginPage from './pages/LoginPage';
import MeetingFolders from './pages/MeetingFolders';
import ProjectDashboard from './pages/ProjectDashboard';
import './App.css';

const NAV_ITEMS = [
  { id: 'dashboard',  label: 'Dashboard',     icon: '⬡', roles: ['admin', 'owner', 'manager', 'employee'] },
  { id: 'projects',   label: 'Projects',      icon: '📊', roles: ['admin', 'owner', 'manager'] },
  { id: 'meetings',   label: 'Meeting Folders', icon: '📁', roles: ['admin', 'owner', 'manager', 'employee'] },
  { id: 'workflow',   label: 'Full Workflow',  icon: '◈', roles: ['admin', 'owner', 'manager'] },
  { id: 'meeting',    label: 'Meeting',       icon: '◉', roles: ['admin', 'owner', 'manager'] },
  { id: 'onboarding', label: 'Onboarding',    icon: '◎', roles: ['admin', 'owner', 'manager'] },
  { id: 'sla',        label: 'SLA Monitor',   icon: '◆', roles: ['admin', 'owner', 'manager'] },
  { id: 'logs',       label: 'Agent Logs',    icon: '▣', roles: ['admin', 'owner', 'manager'] },
];

export default function App() {
  const [page, setPage] = useState('dashboard');
  const [notification, setNotification] = useState(null);
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);

  // Check for authentication on mount
  useEffect(() => {
    const storedToken = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');

    if (storedToken && storedUser) {
      try {
        const userData = JSON.parse(storedUser);
        setToken(storedToken);
        setUser(userData);
      } catch (err) {
        // Invalid stored data, clear it
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      }
    }
  }, []);

  // Global notification system
  const notify = (msg, type = 'success') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Handle logout
  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
    setPage('dashboard');
    notify('Logged out successfully', 'success');
  };

  // Show login page if not authenticated
  if (!token || !user) {
    return <LoginPage />;
  }

  // Employee protection: redirect to dashboard if accessing restricted pages
  const restrictedPages = ['workflow', 'meeting', 'onboarding', 'sla', 'logs', 'projects'];
  if (restrictedPages.includes(page) && user?.role === 'employee') {
    setPage('dashboard');
  }

  return (
    <div className="app">
      {/* ── Sidebar ── */}
      <nav className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon">⬡</div>
          <div>
            <div className="brand-name">ENTERPRISE</div>
            <div className="brand-sub">AGENTS v1.0</div>
          </div>
        </div>

        {user && user.name && (
          <div className="sidebar-user-info">
            <div className="user-avatar">{user.name.charAt(0).toUpperCase()}</div>
            <div className="user-details">
              <div className="user-name">{user.name}</div>
              <div className="user-role">{user.role || 'User'}</div>
            </div>
          </div>
        )}

        <div className="nav-section-label">MODULES</div>
        {NAV_ITEMS.filter(item => item.roles.includes(user?.role || 'employee')).map(item => (
          <button
            key={item.id}
            className={`nav-item ${page === item.id ? 'active' : ''}`}
            onClick={() => setPage(item.id)}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}

        <div className="sidebar-footer">
          <button className="logout-btn" onClick={handleLogout}>
            🚪 Logout
          </button>
          <div className="status-dot" />
          <span>AI System Online</span>
        </div>
      </nav>

      {/* ── Main Content ── */}
      <main className="main-content">
        {/* Global notification */}
        {notification && (
          <div className={`global-notification ${notification.type}`}>
            {notification.type === 'success' ? '✓' : '✗'} {notification.msg}
          </div>
        )}

        {page === 'dashboard'  && <Dashboard  setPage={setPage} notify={notify} user={user} token={token} />}
        {page === 'projects'   && user?.role !== 'employee' && <ProjectDashboard notify={notify} user={user} token={token} />}
        {page === 'meetings'   && <MeetingFolders user={user} token={token} notify={notify} />}
        {page === 'workflow'   && user?.role !== 'employee' && <WorkflowPage notify={notify} />}
        {page === 'meeting'    && <MeetingPage notify={notify} />}
        {page === 'onboarding' && user?.role !== 'employee' && <OnboardingPage notify={notify} />}
        {page === 'sla'        && user?.role !== 'employee' && <SLAPage notify={notify} />}
        {page === 'logs'       && user?.role !== 'employee' && <LogsPage />}
      </main>
    </div>
  );
}
