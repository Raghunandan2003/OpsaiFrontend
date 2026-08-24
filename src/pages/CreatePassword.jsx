import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

// Mandatory stop right after a new employee's first (magic-link) login —
// they're already signed in at this point, but have no password they
// actually know (see auth.service.js#verifyMagicLoginOtp). This screen makes
// them set one so next time they can log out and log back in normally,
// instead of needing another link. App.jsx forces this route whenever
// session.user.mustChangePassword is true.
export default function CreatePassword() {
  const { session, setPassword, logout } = useAuth();
  const navigate = useNavigate();
  const [password, setPasswordValue] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const pwStrength = Math.min(4, Math.floor(password.length / 3));

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr('');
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
      await setPassword({ newPassword: password });
      navigate('/dashboard', { replace: true });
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
          <span className="auth-role-label">Welcome{session.user?.name ? `, ${session.user.name}` : ''} — set your password</span>
        </div>

        <p style={{ fontSize: 14, color: '#666', marginTop: -4, marginBottom: 16 }}>
          You signed in with a one-time link. Create a password now so you can log back in
          any time, without needing a new link.
        </p>

        <form onSubmit={onSubmit} noValidate>
          <label htmlFor="new-password">New password (min 10 chars)</label>
          <div className="input-with-action">
            <input
              id="new-password"
              type={showPassword ? 'text' : 'password'}
              minLength={10}
              required
              autoFocus
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPasswordValue(e.target.value)}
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

          {password.length > 0 && (
            <div className="pw-meter" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={i < pwStrength ? 'filled' : ''} />
              ))}
            </div>
          )}

          <label htmlFor="confirm-password">Confirm password</label>
          <input
            id="confirm-password"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />

          <button className="btn" style={{ marginTop: 16, width: '100%' }} disabled={loading}>
            {loading ? <span className="btn-spinner" /> : 'Set password & continue'}
          </button>

          {err && <div className="err" role="alert">{err}</div>}
        </form>

        <div className="auth-footnote">
          <button
            type="button"
            onClick={logout}
            style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}
          >
            Log out
          </button>{' '}
          and do this later instead.
        </div>
      </div>
    </div>
  );
}
