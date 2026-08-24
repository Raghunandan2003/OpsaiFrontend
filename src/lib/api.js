import { updateSocketToken } from './socket';

const API_BASE =
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:4000/api/v1'
    : 'https://opsaibackend-production.up.railway.app/api/v1';

const SESSION_KEY = 'opsai_session';

export function loadSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY));
    if (s?.accessToken) return s;
  } catch {
    /* ignore */
  }
  return { accessToken: null, refreshToken: null, user: null };
}

export function saveSession(state) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(state));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

// Simple module-level session accessor so `api()` can read/update tokens
// without every call site having to pass them through explicitly. The React
// AuthContext is the source of truth for UI state; this mirrors it for fetches.
let currentSession = loadSession();
export function setCurrentSession(s) {
  currentSession = s;
}

// Builds an Error with the parsed response attached as `.data` (and the
// status as `.status`) so callers that need structured info — e.g. the
// "employee is already busy" conflict on task assignment — can read it
// instead of string-matching the message.
function apiError(data, status) {
  const err = new Error(data.error || `Request failed (${status})`);
  err.status = status;
  err.data = data;
  return err;
}

export async function api(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(currentSession.accessToken ? { Authorization: `Bearer ${currentSession.accessToken}` } : {}),
      ...(opts.headers || {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  if (res.status === 401 && currentSession.refreshToken) {
    const r = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: currentSession.refreshToken }),
    });
    if (r.ok) {
      const { accessToken } = await r.json();
      currentSession = { ...currentSession, accessToken };
      saveSession(currentSession);
      // Keep the realtime connection in sync — otherwise it silently
      // keeps retrying with the now-replaced token forever (see
      // lib/socket.js) and anything waiting on it (e.g. joining a
      // meeting) hangs with no error.
      updateSocketToken(accessToken);
      return api(path, opts);
    }
    clearSession();
    currentSession = { accessToken: null, refreshToken: null, user: null };
    window.location.reload();
    throw new Error('Session expired');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw apiError(data, res.status);
  return data;
}

export function escapeHtml(s) {
  return String(s ?? '');
}

// Same auth/refresh handling as api(), but for multipart/form-data requests
// (file attachments, task completion uploads) — fetch sets its own
// boundary-aware Content-Type for FormData, so we must NOT set one ourselves.
export async function apiUpload(path, formData) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: {
      ...(currentSession.accessToken ? { Authorization: `Bearer ${currentSession.accessToken}` } : {}),
    },
    body: formData,
  });

  if (res.status === 401 && currentSession.refreshToken) {
    const r = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: currentSession.refreshToken }),
    });
    if (r.ok) {
      const { accessToken } = await r.json();
      currentSession = { ...currentSession, accessToken };
      saveSession(currentSession);
      updateSocketToken(accessToken);
      return apiUpload(path, formData);
    }
    clearSession();
    currentSession = { accessToken: null, refreshToken: null, user: null };
    window.location.reload();
    throw new Error('Session expired');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw apiError(data, res.status);
  return data;
}

// Where uploaded attachments live — API_BASE already has /api/v1 on it,
// so strip that off to get the bare origin the /uploads static route hangs off.
export const FILES_BASE = API_BASE.replace(/\/api\/v1$/, '');

// Same auth handling as api(), but for endpoints that return a file
// (e.g. the CSV report export) instead of JSON — triggers a normal browser
// download using the filename the server sent back.
export async function apiDownload(path, fallbackFilename = 'download') {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...(currentSession.accessToken ? { Authorization: `Bearer ${currentSession.accessToken}` } : {}),
    },
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw apiError(data, res.status);
  }

  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/);
  const filename = match ? match[1] : fallbackFilename;

  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
