// ============================================
// pages/LoginPage.js
// User Authentication Page
// ============================================
import React, { useState } from 'react';

export default function LoginPage() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'employee',
    department: 'Engineering'
  });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint = isSignUp ? '/api/auth/register' : '/api/auth/login';
      const payload = isSignUp
        ? formData
        : { email: formData.email, password: formData.password };

      const response = await fetch(`http://localhost:5000${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Authentication failed');
      }

      const data = await response.json();

      // Store token and user info in localStorage
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));

      // Reload page to trigger App.js useEffect to read from localStorage
      window.location.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="login-brand">
          <div className="brand-icon-large">⬡</div>
          <h1>Enterprise Agents</h1>
          <p>Task Management & Automation System</p>
        </div>

        <div className="login-form-wrapper">
          <div className="login-tabs">
            <button
              className={`login-tab ${!isSignUp ? 'active' : ''}`}
              onClick={() => { setIsSignUp(false); setError(null); }}
            >
              Login
            </button>
            <button
              className={`login-tab ${isSignUp ? 'active' : ''}`}
              onClick={() => { setIsSignUp(true); setError(null); }}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleSubmit} className="login-form">
            {error && <div className="error-banner">{error}</div>}

            {isSignUp && (
              <>
                <div className="form-group">
                  <label>Full Name</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="John Doe"
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Role</label>
                    <select name="role" value={formData.role} onChange={handleChange}>
                      <option value="employee">Employee</option>
                      <option value="manager">Manager</option>
                      <option value="admin">Admin</option>
                      <option value="owner">Owner</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Department</label>
                    <input
                      type="text"
                      name="department"
                      value={formData.department}
                      onChange={handleChange}
                      placeholder="Engineering"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="form-group">
              <label>Email Address</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="your.email@company.com"
                autoComplete="username"
                required
              />
            </div>

            <div className="form-group">
              <label>Password</label>
              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
            </div>

            <button type="submit" className="login-button" disabled={loading}>
              {loading ? '...' : (isSignUp ? 'Create Account' : 'Login')}
            </button>
          </form>

          <div className="login-footer">
            <p>
              {isSignUp
                ? 'Already have an account? Switch to Login to access your account.'
                : 'No account yet? Switch to Sign Up to create one.'}
            </p>
          </div>
        </div>

        <div className="login-features">
          <h3>✓ Features</h3>
          <ul>
            <li>📁 Organized task folders by meeting</li>
            <li>👤 Role-based access control</li>
            <li>📊 Track meeting progress</li>
            <li>🔔 Real-time notifications</li>
          </ul>
        </div>
      </div>

      <style>{`
        .login-page {
          min-height: 100vh;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
        }

        .login-container {
          max-width: 900px;
          width: 100%;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 40px;
          align-items: center;
        }

        .login-brand {
          color: white;
          text-align: center;
        }

        .brand-icon-large {
          font-size: 80px;
          margin-bottom: 20px;
          opacity: 0.9;
        }

        .login-brand h1 {
          font-size: 36px;
          margin: 0 0 10px 0;
          font-weight: bold;
        }

        .login-brand p {
          font-size: 16px;
          opacity: 0.9;
          margin: 0;
        }

        .login-form-wrapper {
          background: var(--bg-elevated);
          border-radius: 12px;
          box-shadow: 0 20px 60px rgba(0,0,0,0.3);
          overflow: hidden;
        }

        .login-tabs {
          display: flex;
          border-bottom: 1px solid #ddd;
        }

        .login-tab {
          flex: 1;
          padding: 16px 20px;
          background: none;
          border: none;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          color: #999;
          transition: all 0.2s;
          border-bottom: 2px solid transparent;
        }

        .login-tab.active {
          color: #667eea;
          border-bottom-color: #667eea;
        }

        .login-tab:hover:not(.active) {
          color: #666;
        }

        .login-form {
          padding: 30px;
        }

        .form-group {
          margin-bottom: 20px;
        }

        .form-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 15px;
        }

        .form-group label {
          display: block;
          font-size: 12px;
          font-weight: 600;
          color: #666;
          margin-bottom: 8px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .form-group input,
        .form-group select {
          width: 100%;
          padding: 12px 14px;
          border: 1px solid #ddd;
          border-radius: 6px;
          font-size: 14px;
          transition: all 0.2s;
        }

        .form-group input:focus,
        .form-group select:focus {
          outline: none;
          border-color: #667eea;
          box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
        }

        .error-banner {
          background: #fee;
          color: #c33;
          padding: 12px;
          border-radius: 6px;
          margin-bottom: 20px;
          font-size: 14px;
          border-left: 4px solid #c33;
        }

        .login-button {
          width: 100%;
          padding: 14px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          border: none;
          border-radius: 6px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .login-button:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 10px 20px rgba(102, 126, 234, 0.3);
        }

        .login-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .login-footer {
          text-align: center;
          padding: 15px 30px;
          background: var(--bg-surface);
          font-size: 13px;
          color: var(--text-secondary);
        }

        .login-features {
          color: white;
        }

        .login-features h3 {
          font-size: 18px;
          margin: 0 0 15px 0;
        }

        .login-features ul {
          list-style: none;
          padding: 0;
          margin: 0;
        }

        .login-features li {
          padding: 8px 0;
          font-size: 14px;
          opacity: 0.9;
        }

        @media (max-width: 768px) {
          .login-container {
            grid-template-columns: 1fr;
            gap: 30px;
          }

          .login-brand {
            display: none;
          }

          .login-form {
            padding: 20px;
          }

          .form-row {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
