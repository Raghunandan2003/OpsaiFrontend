import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import OtpStep from '../components/OtpStep.jsx';

// Landing page for the link sent in invite / "email me a login link"
// emails: /auth/magic?token=... . The token alone no longer logs someone
// straight in — it just requests a 6-digit code to the account's inbox
// (same OTP pattern as password login/signup), so a forwarded or leaked
// link isn't enough on its own. Once the code is verified, the person
// lands straight in the app.
export default function MagicLogin() {
  const { requestMagicLoginOtp, verifyMagicLoginOtp, logout, isAuthed } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');
  const [status, setStatus] = useState('loading'); // 'loading' | 'otp' | 'error'
  const [err, setErr] = useState('');
  const [email, setEmail] = useState('');
  const attempted = useRef(false);

  useEffect(() => {
    if (attempted.current) return; // StrictMode double-invoke guard
    attempted.current = true;

    if (!token) {
      setStatus('error');
      setErr('This login link is missing its token.');
      return;
    }

    // If this browser already has a session (e.g. an Admin testing their own
    // invite link), drop it first — this link is for whoever it was sent to.
    if (isAuthed) logout();

    requestMagicLoginOtp(token)
      .then((data) => {
        setEmail(data.email);
        setStatus('otp');
      })
      .catch((e) => {
        setStatus('error');
        setErr(e.message || 'This login link is invalid or has expired.');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const onVerify = async (otp) => {
    const data = await verifyMagicLoginOtp({ token, otp });
    // First-ever login via an invite link: send them to set a real
    // password before they land in the app, so logging back in later
    // doesn't depend on a fresh link. See CreatePassword.jsx.
    if (data.user?.mustChangePassword) {
      navigate('/auth/create-password', { replace: true });
    } else {
      navigate('/dashboard', { replace: true });
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-glow" />
      <div className="auth-card">
        <div className="brand"><span className="dot"></span> OpsAI</div>

        {status === 'loading' && (
          <div style={{ textAlign: 'center', padding: '24px 0' }}>
            <span className="btn-spinner" />
            <p style={{ marginTop: 16, color: '#666' }}>Verifying your link…</p>
          </div>
        )}

        {status === 'otp' && (
          <OtpStep
            email={email}
            description={(
              <>
                Your login link checks out. We emailed a 6-digit code to <strong>{email}</strong> to finish signing you in.
              </>
            )}
            onVerify={onVerify}
            onResend={() => requestMagicLoginOtp(token)}
          />
        )}

        {status === 'error' && (
          <>
            <div className="err" role="alert" style={{ marginTop: 8 }}>{err}</div>
            <div className="auth-footnote">
              Ask whoever invited you to resend the link, or{' '}
              <Link to="/login/employee">log in with a password</Link>.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
