import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import OtpStep from '../components/OtpStep.jsx';

export default function EmployeeLogin() {
  const { requestLoginOtp, verifyLoginOtp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  // Set once step 1 (email/password) succeeds — flips the form over to the
  // OTP step. orgId comes back from requestLoginOtp so verifyLoginOtp can
  // resolve the same-email-different-org edge case without asking again.
  const [otpTarget, setOtpTarget] = useState(null); // { email, orgId } | null

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      const data = await requestLoginOtp(email, password);
      setOtpTarget({ email: data.email, orgId: data.orgId });
    } catch (err) {
      setErr(err.message || 'Something went wrong. Please try again.');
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
          <span className="auth-role-icon employee" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="2" />
              <path d="M4 20c0-4.4 3.6-7 8-7s8 2.6 8 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </span>
          <span className="auth-role-label">Employee login</span>
        </div>

        {!otpTarget && (
          <form onSubmit={onSubmit} noValidate>
            <label htmlFor="emp-email">Work email</label>
            <input
              id="emp-email"
              type="email"
              placeholder="you@company.com"
              required
              autoFocus
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <label htmlFor="emp-password">Password</label>
            <div className="input-with-action">
              <input
                id="emp-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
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

            <div style={{ textAlign: 'right', marginTop: 8 }}>
              <Link to="/auth/forgot-password" style={{ fontSize: 13 }}>Forgot password?</Link>
            </div>

            <button className="btn" style={{ marginTop: 16, width: '100%' }} disabled={loading}>
              {loading ? <span className="btn-spinner" /> : 'Log in'}
            </button>

            {err && <div className="err" role="alert">{err}</div>}
          </form>
        )}

        {otpTarget && (
          <OtpStep
            email={otpTarget.email}
            onVerify={(otp) => verifyLoginOtp({ email: otpTarget.email, otp, orgId: otpTarget.orgId })}
            onResend={() => requestLoginOtp(email, password)}
            onBack={() => setOtpTarget(null)}
          />
        )}

        <div className="auth-footnote">
          Employee accounts are created by an Admin — ask yours for an invite.
          <br />
          Are you an Admin? <Link to="/login/admin">Log in here</Link>
        </div>
      </div>
    </div>
  );
}

