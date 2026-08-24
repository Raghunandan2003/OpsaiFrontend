import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

// /auth/forgot-password — email-in, reset-link-out. Always shows the same
// success message whether or not the address has an account (see
// auth.routes.js POST /auth/forgot-password), so this page can't be used to
// probe who's registered.
export default function ForgotPassword() {
  const { forgotPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      await forgotPassword(email);
      setSent(true);
    } catch (e2) {
      setErr(e2.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-glow" />
      <div className="auth-card">
        <div className="brand"><span className="dot"></span> OpsAI</div>

        <div className="auth-role-row">
          <span className="auth-role-label">Reset your password</span>
        </div>

        {sent ? (
          <>
            <p style={{ fontSize: 14, color: '#444', lineHeight: 1.6 }}>
              If <strong>{email}</strong> has an OpsAI account, a reset link is on its way —
              check your inbox. The link expires in 30 minutes and works once.
            </p>
            <div className="auth-footnote">
              <Link to="/login/employee">Back to login</Link>
            </div>
          </>
        ) : (
          <form onSubmit={onSubmit} noValidate>
            <label htmlFor="forgot-email">Work email</label>
            <input
              id="forgot-email"
              type="email"
              placeholder="you@company.com"
              required
              autoFocus
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <button className="btn" style={{ marginTop: 16, width: '100%' }} disabled={loading}>
              {loading ? <span className="btn-spinner" /> : 'Send reset link'}
            </button>

            {err && <div className="err" role="alert">{err}</div>}

            <div className="auth-footnote">
              <Link to="/login/employee">Back to login</Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
