import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import OtpStep from '../components/OtpStep.jsx';

export default function AdminLogin() {
  const { requestLoginOtp, verifyLoginOtp, requestSignupOtp, verifySignupOtp } = useAuth();
  const [tab, setTab] = useState('login');
  const [showPassword, setShowPassword] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  // Set once step 1 (email/password) succeeds — flips the login tab over
  // to the OTP step. orgId comes back from requestLoginOtp so verifyLoginOtp
  // can resolve the same-email-different-org edge case without asking again.
  const [loginOtpTarget, setLoginOtpTarget] = useState(null); // { email, orgId } | null

  const [suOrg, setSuOrg] = useState('');
  const [suName, setSuName] = useState('');
  const [suEmail, setSuEmail] = useState('');
  const [suPassword, setSuPassword] = useState('');
  const [signupErr, setSignupErr] = useState('');
  const [signupLoading, setSignupLoading] = useState(false);
  // Set once the signup form is submitted and a code has been emailed —
  // flips the signup tab over to the OTP step. Org creation only actually
  // happens once that code is verified (see auth.service.js#verifySignupOtp).
  const [signupOtpEmail, setSignupOtpEmail] = useState(null); // string | null

  const pwStrength = Math.min(4, Math.floor(suPassword.length / 3));

  const onLogin = async (e) => {
    e.preventDefault();
    setLoginErr('');
    setLoginLoading(true);
    try {
      const data = await requestLoginOtp(loginEmail, loginPassword);
      setLoginOtpTarget({ email: data.email, orgId: data.orgId });
    } catch (err) {
      setLoginErr(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoginLoading(false);
    }
  };

  const onSignup = async (e) => {
    e.preventDefault();
    setSignupErr('');
    if (suPassword.length < 10) {
      setSignupErr('Password must be at least 10 characters.');
      return;
    }
    setSignupLoading(true);
    try {
      const data = await requestSignupOtp({ orgName: suOrg, name: suName, email: suEmail, password: suPassword });
      setSignupOtpEmail(data.email);
    } catch (err) {
      setSignupErr(err.message || 'Something went wrong. Please try again.');
    } finally {
      setSignupLoading(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-glow" />
      <div className="auth-card">
        <div className="brand"><span className="dot"></span> OpsAI</div>

        <div className="auth-role-row">
          <span className="auth-role-icon admin" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M12 3l7 3v6c0 4.6-3 8.2-7 9-4-.8-7-4.4-7-9V6l7-3z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="auth-role-label">Admin login</span>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={tab === 'login' ? 'active' : ''}
            onClick={() => { setTab('login'); setLoginOtpTarget(null); }}
          >
            Log in
          </button>
          <button
            type="button"
            className={tab === 'signup' ? 'active' : ''}
            onClick={() => { setTab('signup'); setSignupOtpEmail(null); }}
          >
            Create org
          </button>
        </div>

        {tab === 'login' && !loginOtpTarget && (
          <form onSubmit={onLogin} noValidate>
            <label htmlFor="admin-email">Work email</label>
            <input
              id="admin-email"
              type="email"
              placeholder="you@company.com"
              required
              autoFocus
              autoComplete="username"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
            />
            <label htmlFor="admin-password">Password</label>
            <div className="input-with-action">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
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

            <button className="btn" style={{ marginTop: 16, width: '100%' }} disabled={loginLoading}>
              {loginLoading ? <span className="btn-spinner" /> : 'Log in'}
            </button>
            {loginErr && <div className="err" role="alert">{loginErr}</div>}
          </form>
        )}

        {tab === 'login' && loginOtpTarget && (
          <OtpStep
            email={loginOtpTarget.email}
            onVerify={(otp) => verifyLoginOtp({ email: loginOtpTarget.email, otp, orgId: loginOtpTarget.orgId })}
            onResend={() => requestLoginOtp(loginEmail, loginPassword)}
            onBack={() => setLoginOtpTarget(null)}
          />
        )}

        {tab === 'signup' && !signupOtpEmail && (
          <form onSubmit={onSignup} noValidate>
            <label htmlFor="su-org">Organization name</label>
            <input id="su-org" type="text" placeholder="Acme Ops" required value={suOrg} onChange={(e) => setSuOrg(e.target.value)} />
            <label htmlFor="su-name">Your name</label>
            <input id="su-name" type="text" placeholder="Ada Admin" required value={suName} onChange={(e) => setSuName(e.target.value)} />
            <label htmlFor="su-email">Work email</label>
            <input id="su-email" type="email" required autoComplete="username" value={suEmail} onChange={(e) => setSuEmail(e.target.value)} />
            <label htmlFor="su-password">Password (min 10 chars)</label>
            <div className="input-with-action">
              <input
                id="su-password"
                type={showPassword ? 'text' : 'password'}
                minLength={10}
                required
                autoComplete="new-password"
                value={suPassword}
                onChange={(e) => setSuPassword(e.target.value)}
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
            {suPassword.length > 0 && (
              <div className="pw-meter" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className={i < pwStrength ? 'filled' : ''} />
                ))}
              </div>
            )}
            <button className="btn" style={{ marginTop: 16, width: '100%' }} disabled={signupLoading}>
              {signupLoading ? <span className="btn-spinner" /> : 'Create organization'}
            </button>
            {signupErr && <div className="err" role="alert">{signupErr}</div>}
          </form>
        )}

        {tab === 'signup' && signupOtpEmail && (
          <OtpStep
            email={signupOtpEmail}
            onVerify={(otp) => verifySignupOtp({ email: signupOtpEmail, otp })}
            onResend={() => requestSignupOtp({ orgName: suOrg, name: suName, email: suEmail, password: suPassword })}
            onBack={() => setSignupOtpEmail(null)}
          />
        )}

        <div className="auth-footnote">
          Signing up here creates a new org and makes you its Admin.
          <br />
          Logging in as an Employee instead? <Link to="/login/employee">Go here</Link>
        </div>
      </div>
    </div>
  );
}
