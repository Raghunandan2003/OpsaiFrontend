import React, { useEffect, useState } from 'react';

// Shared OTP-entry step for anywhere a 6-digit code needs to be collected
// after a first step (password check, signup form) already succeeded —
// AdminLogin's login tab, AdminLogin's signup tab, and EmployeeLogin all
// use this. Owns its own countdown so each caller doesn't reimplement the
// same timer/resend-button logic; callers only supply how to verify and
// how to resend.
export default function OtpStep({
  email,
  ttlSeconds = 120, // must match the backend's OTP TTL (auth.service.js)
  onVerify, // (otp) => Promise — throw/reject with a .message to show an error
  onResend, // () => Promise — same contract as onVerify
  onBack,
  title = 'Verification code',
  description,
}) {
  const [otp, setOtp] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(ttlSeconds);

  useEffect(() => {
    const id = setInterval(() => setSecondsLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (secondsLeft <= 0) {
      setErr('This code has expired. Request a new one.');
      return;
    }
    setBusy(true);
    try {
      await onVerify(otp);
    } catch (e2) {
      setErr(e2.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setErr('');
    setBusy(true);
    try {
      await onResend();
      setOtp('');
      setSecondsLeft(ttlSeconds);
    } catch (e2) {
      setErr(e2.message || 'Could not resend the code. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const mm = Math.floor(secondsLeft / 60);
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor="otp-code">{title}</label>
      <p style={{ fontSize: 13, color: '#888', margin: '0 0 12px' }}>
        {description || (
          <>
            We emailed a 6-digit code to <strong>{email}</strong>.
          </>
        )}
      </p>
      <input
        id="otp-code"
        type="text"
        inputMode="numeric"
        pattern="\d{6}"
        maxLength={6}
        placeholder="123456"
        required
        autoFocus
        autoComplete="one-time-code"
        value={otp}
        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
        style={{ letterSpacing: 6, fontSize: 20, textAlign: 'center' }}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
        <span style={{ fontSize: 13, color: secondsLeft <= 0 ? '#e5484d' : '#888' }}>
          {secondsLeft > 0 ? `Code expires in ${mm}:${ss}` : 'Code expired'}
        </span>
        <button type="button" className="link-btn" onClick={resend} disabled={busy || secondsLeft > 0}>
          Resend code
        </button>
      </div>
      <button className="btn" style={{ marginTop: 16, width: '100%' }} disabled={busy || otp.length !== 6}>
        {busy ? <span className="btn-spinner" /> : 'Verify'}
      </button>
      {onBack && (
        <button type="button" className="link-btn" style={{ marginTop: 10 }} onClick={onBack}>
          ← Back
        </button>
      )}
      {err && <div className="err" role="alert">{err}</div>}
    </form>
  );
}
