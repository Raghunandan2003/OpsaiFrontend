import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import OtpStep from '../components/OtpStep.jsx';

// NOTE: not currently reachable from App.jsx (which routes /login/admin and
// /login/employee to AdminLogin.jsx / EmployeeLogin.jsx instead) — kept
// here as a combined login+signup screen and updated alongside those so it
// doesn't fall out of sync with AuthContext's OTP-gated login/signup.
export default function AuthScreen() {
  const { requestLoginOtp, verifyLoginOtp, requestSignupOtp, verifySignupOtp } = useAuth();
  const [tab, setTab] = useState('login');

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  // Set once step 1 (email/password) succeeds — flips the login tab over
  // to the OTP step.
  const [loginOtpTarget, setLoginOtpTarget] = useState(null); // { email, orgId } | null

  const [suOrg, setSuOrg] = useState('');
  const [suName, setSuName] = useState('');
  const [suEmail, setSuEmail] = useState('');
  const [suPassword, setSuPassword] = useState('');
  const [signupErr, setSignupErr] = useState('');
  const [signupBusy, setSignupBusy] = useState(false);
  // Set once the signup form is submitted and a code has been emailed.
  const [signupOtpEmail, setSignupOtpEmail] = useState(null); // string | null

  const onLogin = async (e) => {
    e.preventDefault();
    setLoginErr('');
    setLoginBusy(true);
    try {
      const data = await requestLoginOtp(loginEmail, loginPassword);
      setLoginOtpTarget({ email: data.email, orgId: data.orgId });
    } catch (err) {
      setLoginErr(err.message);
    } finally {
      setLoginBusy(false);
    }
  };

  const onSignup = async (e) => {
    e.preventDefault();
    setSignupErr('');
    setSignupBusy(true);
    try {
      const data = await requestSignupOtp({ orgName: suOrg, name: suName, email: suEmail, password: suPassword });
      setSignupOtpEmail(data.email);
    } catch (err) {
      setSignupErr(err.message);
    } finally {
      setSignupBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand"><span className="dot"></span> OpsAI</div>
        <div className="auth-tabs">
          <button
            className={tab === 'login' ? 'active' : ''}
            onClick={() => { setTab('login'); setLoginOtpTarget(null); }}
          >
            Log in
          </button>
          <button
            className={tab === 'signup' ? 'active' : ''}
            onClick={() => { setTab('signup'); setSignupOtpEmail(null); }}
          >
            Create org
          </button>
        </div>

        {tab === 'login' && !loginOtpTarget && (
          <form onSubmit={onLogin}>
            <label>Work email</label>
            <input type="email" placeholder="you@company.com" required value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} />
            <label>Password</label>
            <input type="password" required value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} />
            <button className="btn" style={{ marginTop: 16, width: '100%' }} disabled={loginBusy}>
              {loginBusy ? 'Sending code…' : 'Log in'}
            </button>
            <div className="err">{loginErr}</div>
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
          <form onSubmit={onSignup}>
            <label>Organization name</label>
            <input type="text" placeholder="Acme Ops" required value={suOrg} onChange={(e) => setSuOrg(e.target.value)} />
            <label>Your name</label>
            <input type="text" placeholder="Ada Admin" required value={suName} onChange={(e) => setSuName(e.target.value)} />
            <label>Work email</label>
            <input type="email" required value={suEmail} onChange={(e) => setSuEmail(e.target.value)} />
            <label>Password (min 10 chars)</label>
            <input type="password" minLength={10} required value={suPassword} onChange={(e) => setSuPassword(e.target.value)} />
            <button className="btn" style={{ marginTop: 16, width: '100%' }} disabled={signupBusy}>
              {signupBusy ? 'Sending code…' : 'Create organization'}
            </button>
            <div className="err">{signupErr}</div>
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
      </div>
    </div>
  );
}
