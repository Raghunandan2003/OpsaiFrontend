import { io } from 'socket.io-client';

const SOCKET_BASE =
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:4000'
    : 'https://opsaibackend-production.up.railway.app';

let socket = null;

// Opens (or reuses) the websocket connection for the current session.
// Call this once a valid accessToken exists; safe to call repeatedly —
// it just returns the existing socket if one's already connecting/connected.
export function connectSocket(accessToken) {
  if (!accessToken) return null;
  if (socket && socket.connected) return socket;

  disconnectSocket();
  socket = io(SOCKET_BASE, {
    auth: { token: accessToken },
    transports: ['websocket', 'polling'],
  });
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

// Keeps the realtime connection's auth token current after api.js silently
// refreshes the REST access token.
//
// Without this, the socket keeps using whatever token it was originally
// opened with (see connectSocket above) for the lifetime of the tab. Once
// that token expires, the server's auth middleware (realtime.js) rejects
// every reconnect attempt with "Invalid or expired token" — and because
// socket.io's built-in reconnection loop reuses the same `auth` object it
// was constructed with, it keeps retrying with that same stale token
// forever, never surfacing an error. Anything waiting on a socket ack
// (e.g. MeetingRoom's "Join meeting" button) just hangs indefinitely.
//
// Mutating `socket.auth.token` in place — rather than tearing the socket
// down and building a new one — means any listeners already attached to
// it (e.g. mid-call WebRTC signaling handlers) keep working; we just also
// nudge it to (re)connect right away instead of waiting out its backoff.
export function updateSocketToken(accessToken) {
  if (!accessToken) return;
  if (!socket) {
    connectSocket(accessToken);
    return;
  }
  socket.auth = { token: accessToken };
  if (!socket.connected) socket.connect();
}
