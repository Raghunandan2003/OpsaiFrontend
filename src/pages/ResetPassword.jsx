import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

// /auth/reset?token=... — landing page for the "forgot password" email.
// Redeems the token with a new password, then sends the person back to a
// normal login (it deliberately does not sign them in — see
// auth.service.js#resetPassword).
export default function ResetPassword() {
  const { resetPassword } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    if (!token) {
      setErr('This reset link is missing its token.');
      return;
    }
    if (password.length < 10) {
      setErr('Password must be at least 10 characters.');
      return;
    }
    if (password !== confirm) {
      setErr('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await resetPassword(token, password);
      setDone(true);
      setTimeout(() => navigate('/login/employee', { replace: true }), 1800);
    } catch (e2) {
      setErr(e2.message || 'This reset link is invalid or has expired.');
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
          <span className="auth-role-label">Choose a new password</span>
        </div>

        {done ? (
          <p style={{ fontSize: 14, color: '#444' }}>
            Password updated. Taking you to the login page…
          </p>
        ) : !token ? (
          <>
            <div className="err" role="alert" style={{ marginTop: 8 }}>
              This reset link is missing its token.
            </div>
            <div className="auth-footnote">
              <Link to="/auth/forgot-password">Request a new link</Link>
            </div>
          </>
        ) : (
          <form onSubmit={onSubmit} noValidate>
            <label htmlFor="reset-password">New password (min 10 chars)</label>
            <div className="input-with-action">
              <input
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                minLength={10}
                required
                autoFocus
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="input-action"
                onClick={() => setShowPassword((s) => !s)}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>

            <label htmlFor="reset-confirm">Confirm password</label>
            <input
              id="reset-confirm"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />

            <button className="btn" style={{ marginTop: 16, width: '100%' }} disabled={loading}>
              {loading ? <span className="btn-spinner" /> : 'Reset password'}
            </button>

            {err && (
              <div className="err" role="alert">
                {err}{' '}
                {/^This reset link/.test(err) && <Link to="/auth/forgot-password">Request a new link</Link>}
              </div>
            )}
          </form>
        )}

        <div className="auth-footnote">
          <Link to="/login/employee">Back to login</Link>
        </div>
      </div>
    </div>
  );
}
