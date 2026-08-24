import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, loadSession, saveSession, clearSession, setCurrentSession } from '../lib/api';
import { connectSocket, disconnectSocket } from '../lib/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(loadSession);
  // The logged-in user's own /users/me record — includes their live
  // availability and (for an Employee/Client/Vendor) managerConversationId,
  // the auto-created thread with their team lead. null until it's fetched.
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    setCurrentSession(session);
  }, [session]);

  // Whenever we have a real session, (re)connect the websocket and load the
  // profile — covers fresh logins AND a page refresh where a session was
  // already in localStorage. Tears the socket down on logout.
  useEffect(() => {
    if (!session.accessToken) {
      disconnectSocket();
      setProfile(null);
      return;
    }
    connectSocket(session.accessToken);
    api('/users/me')
      .then(setProfile)
      .catch(() => setProfile(null));
    return () => disconnectSocket();
  }, [session.accessToken]);

  // Step 1 of login (Admin and Employee both use this — it's role-agnostic)
  // — emails a 6-digit code, valid for 2 minutes. Doesn't touch session
  // state: no session exists until the code is redeemed below.
  const requestLoginOtp = useCallback(async (email, password) => {
    return api('/auth/login', { method: 'POST', body: { email, password } });
  }, []);

  // Step 2 — redeems the code and establishes the session. orgId is what
  // requestLoginOtp returned, round-tripped back so the rare
  // same-email-different-org case resolves to the right account without
  // asking the person to specify it themselves.
  const verifyLoginOtp = useCallback(async ({ email, otp, orgId }) => {
    const data = await api('/auth/login/verify-otp', { method: 'POST', body: { email, otp, orgId } });
    saveSession(data);
    setSession(data);
    return data;
  }, []);

  // Step 1 of "Create org" — emails a 6-digit code, valid for 2 minutes.
  // Doesn't touch session state: nothing is created yet on the backend
  // until the code is redeemed below. Safe to call again with the same
  // details to resend a fresh code.
  const requestSignupOtp = useCallback(async ({ orgName, name, email, password }) => {
    return api('/auth/signup', { method: 'POST', body: { orgName, name, email, password } });
  }, []);

  // Step 2 — redeems the code. This is the call that actually creates the
  // org/account, and it returns a normal session, same shape as login().
  const verifySignupOtp = useCallback(async ({ email, otp }) => {
    const data = await api('/auth/signup/verify-otp', { method: 'POST', body: { email, otp } });
    saveSession(data);
    setSession(data);
    return data;
  }, []);

  // Step 1 of magic-link login (invite email / "email me a link" — see
  // MagicLogin page) — validates the one-click token and emails a 6-digit
  // code, valid for 2 minutes. Doesn't touch session state: nothing is
  // issued until the code is redeemed below. Safe to call again with the
  // same token to resend a fresh code.
  const requestMagicLoginOtp = useCallback(async (token) => {
    return api('/auth/magic-login', { method: 'POST', body: { token } });
  }, []);

  // Step 2 — redeems the code and establishes the session, same shape as
  // password-based login/signup. Also the point a first-ever invite click
  // flips the account from 'invited' to 'active' (see auth.service.js).
  const verifyMagicLoginOtp = useCallback(async ({ token, otp }) => {
    const data = await api('/auth/magic-login/verify-otp', { method: 'POST', body: { token, otp } });
    saveSession(data);
    setSession(data);
    return data;
  }, []);

  // Sets a real password for the signed-in user — either the mandatory
  // first-time flow after a magic-link login (currentPassword omitted), or
  // a voluntary change from Settings (currentPassword required — see
  // auth.service.js#setPassword). Updates the local session's
  // mustChangePassword flag either way.
  const setPassword = useCallback(async ({ currentPassword, newPassword }) => {
    await api('/auth/set-password', { method: 'POST', body: { currentPassword, newPassword } });
    setSession((prev) => {
      const next = { ...prev, user: { ...prev.user, mustChangePassword: false } };
      saveSession(next);
      return next;
    });
  }, []);

  // Requests a reset-password email — always resolves, never reveals
  // whether the email is registered.
  const forgotPassword = useCallback(async (email) => {
    return api('/auth/forgot-password', { method: 'POST', body: { email } });
  }, []);

  // Redeems a reset-password token with a new password. Does not log the
  // person in — they go back to the login screen afterward.
  const resetPassword = useCallback(async (token, newPassword) => {
    return api('/auth/reset-password', { method: 'POST', body: { token, newPassword } });
  }, []);

  const logout = useCallback(() => {
    clearSession();
    disconnectSocket();
    const empty = { accessToken: null, refreshToken: null, user: null };
    setCurrentSession(empty);
    setSession(empty);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session.accessToken) return null;
    const data = await api('/users/me').catch(() => null);
    setProfile(data);
    return data;
  }, [session.accessToken]);

  const value = {
    session,
    profile,
    isAuthed: !!session.accessToken,
    requestLoginOtp,
    verifyLoginOtp,
    requestSignupOtp,
    verifySignupOtp,
    requestMagicLoginOtp,
    verifyMagicLoginOtp,
    logout,
    refreshProfile,
    setPassword,
    forgotPassword,
    resetPassword,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
