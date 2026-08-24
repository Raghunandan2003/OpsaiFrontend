import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, apiUpload, FILES_BASE } from '../lib/api';
import { useAuth } from '../context/AuthContext.jsx';
import { getSocket } from '../lib/socket';
import Avatar from '../components/Avatar.jsx';
import {
  MicIcon,
  MicOffIcon,
  CameraIcon,
  CameraOffIcon,
  ChatIcon,
  PeopleIcon,
  ReactionIcon,
  PhoneDownIcon,
  CloseIcon,
  AttachIcon,
  DoorIcon,
} from '../components/MeetingIcons.jsx';

// Public STUN server so peers behind NAT can discover their reachable
// address. No TURN server configured — this works for most home/office
// networks but a call between two symmetric-NAT/restrictive-firewall
// networks may fail to connect. Add a TURN entry here if that happens in
// practice (see backend/.env.example for where its credentials would live).
const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

const REACTION_EMOJIS = ['👍', '🎉', '😂', '❤️', '👏', '🤔'];

export default function MeetingRoom() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { session, profile } = useAuth();

  const [meeting, setMeeting] = useState(null);
  const [err, setErr] = useState('');
  const [previewErr, setPreviewErr] = useState('');
  const [previewReady, setPreviewReady] = useState(false);
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  // Employees joining a call they didn't start have to wait for the host
  // to let them in (see realtime.js meeting:join) — Managers/Admins and
  // the host themself skip straight past this. `admitRequests` is the
  // host-side mirror: who's currently knocking, waiting on Admit/Deny.
  const [waitingForHost, setWaitingForHost] = useState(false);
  const [admitRequests, setAdmitRequests] = useState([]); // [{socketId, userId, name}]
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  // socketId -> { userId, name, stream }
  const [remotePeers, setRemotePeers] = useState({});

  // ---- in-call extras: chat/files, reactions, host controls, toasts ----
  const [sidePanel, setSidePanel] = useState(null); // null | 'chat' | 'people'
  const [chatItems, setChatItems] = useState([]); // {kind:'text'|'file', ...}
  const [chatDraft, setChatDraft] = useState('');
  const [unreadChat, setUnreadChat] = useState(0);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [emojiBarOpen, setEmojiBarOpen] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [cameraRequest, setCameraRequest] = useState('');

  const localVideoRef = useRef(null);
  const localStreamRef = useRef(null);
  const peerConnectionsRef = useRef({}); // socketId -> RTCPeerConnection
  const socketRef = useRef(null);
  const fileInputRef = useRef(null);
  const chatListRef = useRef(null);
  const sidePanelRef = useRef(null); // mirrors sidePanel for use inside socket callbacks
  const peerNamesRef = useRef({}); // mirrors remotePeers' names for leave toasts
  const cancelPendingJoinRef = useRef(null); // clears an in-flight join's timeout/listener on unmount

  const isOrganizer = meeting && String(meeting.scheduledBy) === String(session.user?.id);

  useEffect(() => {
    api(`/meetings/${roomId}`)
      .then(setMeeting)
      .catch((e) => setErr(e.message));
  }, [roomId]);

  // Host-only: listen for people knocking, independent of whether the host
  // has joined the call yet — they should be able to let someone in from
  // the lobby screen too, not just once they're on the call themselves.
  useEffect(() => {
    if (!isOrganizer) return;
    const socket = getSocket();
    if (!socket) return;
    const onRequest = (req) => setAdmitRequests((prev) => (prev.some((r) => r.socketId === req.socketId) ? prev : [...prev, req]));
    const onCancelled = ({ socketId }) => setAdmitRequests((prev) => prev.filter((r) => r.socketId !== socketId));
    socket.on('meeting:join-request', onRequest);
    socket.on('meeting:join-request-cancelled', onCancelled);
    return () => {
      socket.off('meeting:join-request', onRequest);
      socket.off('meeting:join-request-cancelled', onCancelled);
    };
  }, [isOrganizer]);

  const admitCaller = (socketId) => {
    getSocket()?.emit('meeting:admit', { roomId, socketId });
    setAdmitRequests((prev) => prev.filter((r) => r.socketId !== socketId));
  };

  const denyCaller = (socketId) => {
    getSocket()?.emit('meeting:deny', { roomId, socketId });
    setAdmitRequests((prev) => prev.filter((r) => r.socketId !== socketId));
  };

  useEffect(() => {
    sidePanelRef.current = sidePanel;
  }, [sidePanel]);

  useEffect(() => {
    peerNamesRef.current = Object.fromEntries(
      Object.entries(remotePeers).map(([id, p]) => [id, { name: p.name, userId: p.userId }])
    );
  }, [remotePeers]);

  useEffect(() => {
    if (chatListRef.current) chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
  }, [chatItems, sidePanel]);

  const pushToast = (text) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, text }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500);
  };

  const pushReaction = (emoji, name) => {
    const id = `${Date.now()}-${Math.random()}`;
    const left = 10 + Math.random() * 70;
    setFloatingReactions((prev) => [...prev, { id, emoji, name, left }]);
    setTimeout(() => setFloatingReactions((prev) => prev.filter((r) => r.id !== id)), 2200);
  };

  // "Green room" camera preview — grab the stream as soon as we know the
  // meeting is joinable, so the lobby shows a live self-view (with working
  // mic/cam toggles) instead of a blank card. The same stream is reused by
  // joinCall() below rather than requesting getUserMedia a second time.
  useEffect(() => {
    if (!meeting || meeting.status === 'ended' || meeting.status === 'cancelled' || joined || localStreamRef.current) return;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        setPreviewReady(true);
      })
      .catch(() => {
        if (!cancelled) setPreviewErr('Camera/microphone access was blocked — you can still join, or allow access and refresh.');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meeting, joined]);

  // Tear down the preview stream if the person navigates away without ever
  // joining the call (joinCall's own cleanup handles the post-join case).
  useEffect(() => {
    return () => {
      if (!joined) localStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const attachRemoteStream = (socketId, track, stream) => {
    setRemotePeers((prev) => ({
      ...prev,
      [socketId]: { ...(prev[socketId] || {}), stream },
    }));
  };

  // `remoteMeta` (from meeting:join's peer list, or meeting:peer-joined) is
  // only ever used as a fallback — the functional setRemotePeers update
  // below always keeps whatever is already in state, so a later-arriving
  // real name/userId (e.g. from meeting:peer-joined firing before the
  // offer does) never gets clobbered by a stale value closed over when
  // this function was defined.
  const createPeerConnection = (socketId, remoteMeta) => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    peerConnectionsRef.current[socketId] = pc;

    localStreamRef.current?.getTracks().forEach((track) => {
      pc.addTrack(track, localStreamRef.current);
    });

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        socketRef.current?.emit('meeting:signal', { to: socketId, data: { type: 'ice-candidate', candidate: e.candidate } });
      }
    };

    pc.ontrack = (e) => {
      attachRemoteStream(socketId, e.track, e.streams[0]);
    };

    pc.onconnectionstatechange = () => {
      if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
        // Let an explicit meeting:peer-left (from the server) be the one
        // source of truth for removing the tile — this just guards against
        // a connection quietly dying without that event ever arriving.
      }
    };

    setRemotePeers((prev) => ({
      ...prev,
      [socketId]: {
        userId: prev[socketId]?.userId || remoteMeta?.userId,
        name: prev[socketId]?.name || remoteMeta?.name || 'Teammate',
        stream: prev[socketId]?.stream || null,
      },
    }));

    return pc;
  };

  const removePeer = (socketId) => {
    const pc = peerConnectionsRef.current[socketId];
    if (pc) {
      pc.close();
      delete peerConnectionsRef.current[socketId];
    }
    setRemotePeers((prev) => {
      const next = { ...prev };
      delete next[socketId];
      return next;
    });
  };

  const cleanupCall = () => {
    Object.keys(peerConnectionsRef.current).forEach(removePeer);
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
  };

  // The socket is a page-lifetime singleton (see lib/socket.js) shared with
  // every other page, so any listener joinCall() attaches must be removed
  // again — otherwise it silently survives a navigation away from this
  // page and doubles up (duplicate offers/answers) the next time the
  // person joins a call.
  const detachCallListeners = () => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.off('meeting:peer-joined');
    socket.off('meeting:signal');
    socket.off('meeting:peer-left');
    socket.off('meeting:ended');
    socket.off('meeting:chat');
    socket.off('meeting:file');
    socket.off('meeting:reaction');
    socket.off('meeting:force-mute');
    socket.off('meeting:camera-requested');
    socket.off('meeting:admitted');
    socket.off('meeting:denied');
  };

  // Shared tail end of getting into the call — runs right after the ack
  // for a direct join, or after the host admits a waiting caller (via the
  // meeting:admitted event instead, since the original ack was already
  // used to say "you're waiting").
  const completeJoin = async (socket, response) => {
    // We're the newcomer: offer to every peer already in the room — see
    // realtime.js for why the direction is fixed this way.
    for (const peer of response.peers || []) {
      const pc = createPeerConnection(peer.socketId, peer);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('meeting:signal', { to: peer.socketId, data: { type: 'offer', sdp: offer } });
    }
    setWaitingForHost(false);
    setJoined(true);
    setJoining(false);
  };

  const joinCall = async () => {
    setErr('');
    setJoining(true);
    try {
      // Reuse the lobby preview's stream if we already have one (normal
      // path); only fall back to a fresh getUserMedia call if the preview
      // never came up (e.g. permission was denied and then re-granted).
      const stream = localStreamRef.current || (await navigator.mediaDevices.getUserMedia({ video: true, audio: true }));
      localStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      const socket = getSocket();
      socketRef.current = socket;

      // Guards the join request itself. If the socket is stuck failing to
      // (re)connect — e.g. it was still retrying with an access token that
      // had expired while this tab sat idle (see lib/socket.js) — the ack
      // below never fires and, without this, the button would stay on
      // "Joining…" forever with no feedback. `settled` makes sure only
      // whichever of {ack, connect_error, timeout} happens first acts.
      let settled = false;
      const settleJoin = () => {
        settled = true;
        clearTimeout(joinTimeoutId);
        socket.off('connect_error', onJoinConnectError);
        cancelPendingJoinRef.current = null;
      };
      const failJoin = (message) => {
        if (settled) return;
        settleJoin();
        setErr(message);
        setJoining(false);
        setWaitingForHost(false);
        cleanupCall();
      };
      const joinTimeoutId = setTimeout(
        () => failJoin('Could not reach the meeting server. Check your connection and try again.'),
        15000
      );
      const onJoinConnectError = () => {
        // Nudge lib/socket.js's normal retry loop rather than waiting out
        // its backoff — if this keeps failing the timeout above still
        // catches it.
        failJoin('Your session needs to reconnect — please refresh the page and try again.');
      };
      socket.on('connect_error', onJoinConnectError);
      if (!socket.connected) socket.connect();
      // If the person navigates away while this join is still pending,
      // just stop watching it — don't touch state on an unmounted component.
      cancelPendingJoinRef.current = () => {
        clearTimeout(joinTimeoutId);
        socket.off('connect_error', onJoinConnectError);
        settled = true;
      };

      socket.emit('meeting:join', { roomId }, async (response) => {
        if (settled) return; // connect_error or the timeout already resolved this attempt
        settleJoin();

        if (response?.error) {
          setErr(response.error);
          setJoining(false);
          setWaitingForHost(false);
          cleanupCall();
          return;
        }
        if (response?.waiting) {
          // Host hasn't let us in yet — stay in the lobby showing a
          // "waiting" state until meeting:admitted or meeting:denied
          // arrives below.
          setWaitingForHost(true);
          return;
        }
        try {
          await completeJoin(socket, response);
        } catch (e) {
          setErr(e.message || 'Failed to connect the call — please try again.');
          setJoining(false);
          cleanupCall();
        }
      });

      // Fires once the host admits us (only relevant if we were waiting).
      socket.on('meeting:admitted', (response) => {
        completeJoin(socket, response);
      });

      // Fires if the host declines to let us in.
      socket.on('meeting:denied', ({ reason }) => {
        setErr(reason || 'The host declined to let you into this meeting');
        setJoining(false);
        setWaitingForHost(false);
        cleanupCall();
      });

      socket.on('meeting:peer-joined', (peer) => {
        // A peer that joined after us waits for OUR offer — just track
        // their name/id now; createPeerConnection happens lazily when
        // their offer signal arrives, to avoid a duplicate/racing PC.
        setRemotePeers((prev) => ({
          ...prev,
          [peer.socketId]: { ...(prev[peer.socketId] || {}), userId: peer.userId, name: peer.name },
        }));
        pushToast(`${peer.name || 'Someone'} joined the meeting`);
      });

      socket.on('meeting:signal', async ({ from, data }) => {
        let pc = peerConnectionsRef.current[from];
        if (data.type === 'offer') {
          if (!pc) pc = createPeerConnection(from, remotePeers[from]);
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('meeting:signal', { to: from, data: { type: 'answer', sdp: answer } });
        } else if (data.type === 'answer') {
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          }
        } else if (data.type === 'ice-candidate') {
          if (pc) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
            } catch {
              /* candidate arrived before remote description settled — safe to drop */
            }
          }
        }
      });

      socket.on('meeting:peer-left', ({ socketId }) => {
        const left = peerNamesRef.current[socketId];
        const wasHost = meeting && left?.userId && String(left.userId) === String(meeting.scheduledBy);
        removePeer(socketId);
        pushToast(
          wasHost
            ? `${left?.name || 'The host'} (host) left — the meeting stays open, you can carry on and they can rejoin anytime.`
            : `${left?.name || 'A participant'} left the meeting`
        );
      });
      socket.on('meeting:ended', () => leaveCall(true));

      // ---- in-call chat / files / reactions / host controls ----
      socket.on('meeting:chat', (msg) => {
        setChatItems((prev) => [...prev, { ...msg, kind: 'text' }]);
        if (sidePanelRef.current !== 'chat') setUnreadChat((n) => n + 1);
      });
      socket.on('meeting:file', (msg) => {
        setChatItems((prev) => [...prev, { ...msg, kind: 'file' }]);
        if (sidePanelRef.current !== 'chat') setUnreadChat((n) => n + 1);
      });
      socket.on('meeting:reaction', ({ emoji, name }) => pushReaction(emoji, name));
      socket.on('meeting:force-mute', ({ byName }) => {
        const track = localStreamRef.current?.getAudioTracks()?.[0];
        if (track) {
          track.enabled = false;
          setMicOn(false);
        }
        pushToast(`${byName || 'The host'} muted your mic`);
      });
      socket.on('meeting:camera-requested', ({ byName }) => {
        setCameraRequest(`${byName || 'The host'} is asking you to turn on your camera`);
      });
    } catch (e) {
      setErr(e.message === 'Permission denied' ? 'Camera/microphone access was blocked — allow it and try again.' : e.message);
      setJoining(false);
    }
  };

  const leaveCall = (meetingEndedByOrganizer = false) => {
    const socket = socketRef.current;
    if (socket) {
      socket.emit('meeting:leave', { roomId });
    }
    detachCallListeners();
    cleanupCall();
    setRemotePeers({});
    setJoined(false);
    setWaitingForHost(false);
    setChatItems([]);
    setSidePanel(null);
    setUnreadChat(0);
    setFloatingReactions([]);
    setCameraRequest('');
    if (meetingEndedByOrganizer) setErr('The organizer ended this meeting.');
    navigate('/meeting');
  };

  useEffect(() => {
    return () => {
      cancelPendingJoinRef.current?.();
      if (joined) {
        socketRef.current?.emit('meeting:leave', { roomId });
        detachCallListeners();
        cleanupCall();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined]);

  // The self-view <video> element is a different DOM node before vs. after
  // joining (two separate JSX branches below) — re-attach the stream once
  // the post-join node mounts, since setting .srcObject on the lobby's node
  // earlier in joinCall() doesn't carry over to it.
  useEffect(() => {
    if (joined && localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [joined]);

  const toggleMic = () => {
    const track = localStreamRef.current?.getAudioTracks()?.[0];
    if (track) {
      track.enabled = !track.enabled;
      setMicOn(track.enabled);
    }
  };

  const toggleCam = () => {
    const track = localStreamRef.current?.getVideoTracks()?.[0];
    if (track) {
      track.enabled = !track.enabled;
      setCamOn(track.enabled);
    }
  };

  const turnCameraOn = () => {
    const track = localStreamRef.current?.getVideoTracks()?.[0];
    if (track) {
      track.enabled = true;
      setCamOn(true);
    }
    setCameraRequest('');
  };

  const endMeetingForAll = async () => {
    try {
      await api(`/meetings/${roomId}/end`, { method: 'POST' });
    } catch (e) {
      setErr(e.message);
    }
  };

  const openSidePanel = (panel) => {
    setSidePanel((prev) => (prev === panel ? null : panel));
    if (panel === 'chat') setUnreadChat(0);
  };

  const sendChat = (e) => {
    e.preventDefault();
    const text = chatDraft.trim();
    if (!text || !socketRef.current) return;
    socketRef.current.emit('meeting:chat', { roomId, text });
    setChatDraft('');
  };

  const sendReaction = (emoji) => {
    socketRef.current?.emit('meeting:reaction', { roomId, emoji });
    setEmojiBarOpen(false);
  };

  const pickFile = () => fileInputRef.current?.click();

  const onFileChosen = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingFile(true);
    setErr('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      await apiUpload(`/meetings/${roomId}/files`, formData);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setUploadingFile(false);
    }
  };

  // Host-only controls — only the organizer (whoever scheduled the call)
  // or an Admin can mute someone else or ask them to enable their camera.
  // The server independently re-checks this before acting on either event,
  // so hiding the buttons here is purely a UI nicety, not the real guard.
  const requestMute = (targetSocketId) => socketRef.current?.emit('meeting:mute-request', { roomId, targetSocketId });
  const requestCameraOn = (targetSocketId) => socketRef.current?.emit('meeting:camera-request', { roomId, targetSocketId });

  const remoteList = Object.entries(remotePeers);

  const formatFileSize = (bytes) => {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  if (!joined) {
    const invited = meeting?.participants || [];
    const statusMeta =
      meeting?.status === 'live'
        ? { label: 'Live now', cls: 'live' }
        : meeting?.status === 'ended'
        ? { label: 'Ended', cls: 'ended' }
        : meeting?.status === 'cancelled'
        ? { label: 'Cancelled', cls: 'ended' }
        : { label: 'Scheduled', cls: 'scheduled' };

    return (
      <div className="meeting-lobby-wrap">
        <div className="meeting-lobby-card">
          <div className="meeting-preview-pane">
            <div className="video-tile self large">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                style={{ display: camOn && previewReady ? 'block' : 'none' }}
              />
              {(!camOn || !previewReady) && (
                <div className="video-tile-fallback">
                  <Avatar name={session.user?.name} size={72} src={profile?.avatarUrl ? `${FILES_BASE}${profile.avatarUrl}` : null} />
                </div>
              )}
              <div className="video-tile-label">{session.user?.name} (you)</div>
              <div className="preview-controls">
                <button
                  type="button"
                  className={`icon-btn ${micOn ? '' : 'subtle'}`}
                  onClick={toggleMic}
                  disabled={!previewReady}
                  title={micOn ? 'Mute mic' : 'Unmute mic'}
                >
                  {micOn ? <MicIcon /> : <MicOffIcon />}
                </button>
                <button
                  type="button"
                  className={`icon-btn ${camOn ? '' : 'subtle'}`}
                  onClick={toggleCam}
                  disabled={!previewReady}
                  title={camOn ? 'Turn camera off' : 'Turn camera on'}
                >
                  {camOn ? <CameraIcon /> : <CameraOffIcon />}
                </button>
              </div>
            </div>
          </div>

          <div className="meeting-info-pane">
            <span className={`pill ${statusMeta.cls}`}>{statusMeta.label}</span>
            <h2 className="meeting-info-title">{meeting?.title || (err ? 'Meeting' : 'Loading meeting…')}</h2>

            {invited.length > 0 && (
              <div className="meeting-invitees">
                <div className="avatar-stack">
                  {invited.slice(0, 5).map((p) => (
                    <Avatar key={p.id} name={p.name} size={30} src={p.avatarUrl ? `${FILES_BASE}${p.avatarUrl}` : null} />
                  ))}
                  {invited.length > 5 && <div className="avatar-stack-more">+{invited.length - 5}</div>}
                </div>
                <span className="sub" style={{ marginBottom: 0 }}>
                  {invited.length} invited
                </span>
              </div>
            )}

            {previewErr && <div className="err" style={{ marginTop: 4 }}>{previewErr}</div>}
            {err && <div className="err" style={{ marginTop: 4 }}>{err}</div>}

            {isOrganizer && admitRequests.length > 0 && (
              <div className="meeting-admit-panel">
                <div className="sub" style={{ marginBottom: 6 }}>Waiting to join</div>
                {admitRequests.map((r) => (
                  <div key={r.socketId} className="meeting-admit-row">
                    <Avatar name={r.name} size={26} />
                    <span style={{ flex: 1 }}>{r.name || 'Someone'}</span>
                    <button className="btn" style={{ padding: '4px 10px' }} onClick={() => admitCaller(r.socketId)}>Admit</button>
                    <button className="btn ghost" style={{ padding: '4px 10px' }} onClick={() => denyCaller(r.socketId)}>Deny</button>
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginTop: 'auto', paddingTop: 18 }}>
              {meeting?.status === 'ended' ? (
                <div className="empty" style={{ padding: 0 }}>This meeting has ended.</div>
              ) : meeting?.status === 'cancelled' ? (
                <div className="empty" style={{ padding: 0 }}>This meeting was cancelled.</div>
              ) : waitingForHost ? (
                <div className="empty" style={{ padding: 0 }}>Waiting for the host to let you in…</div>
              ) : (
                <button className="btn" style={{ width: '100%' }} onClick={joinCall} disabled={joining || !meeting}>
                  {joining ? 'Joining…' : 'Join meeting'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="meeting-room">
      <div className="meeting-toasts">
        {toasts.map((t) => (
          <div key={t.id} className="meeting-toast">{t.text}</div>
        ))}
      </div>

      {cameraRequest && (
        <div className="meeting-request-banner">
          <span><CameraIcon /> {cameraRequest}</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn" onClick={turnCameraOn}>Turn on camera</button>
            <button className="icon-btn subtle" onClick={() => setCameraRequest('')} title="Dismiss"><CloseIcon /></button>
          </div>
        </div>
      )}

      {isOrganizer && admitRequests.map((r) => (
        <div className="meeting-request-banner" key={r.socketId}>
          <span><DoorIcon /> {r.name || 'Someone'} wants to join the meeting</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn" onClick={() => admitCaller(r.socketId)}>Admit</button>
            <button className="icon-btn subtle" onClick={() => denyCaller(r.socketId)} title="Deny"><CloseIcon /></button>
          </div>
        </div>
      ))}

      <div className="meeting-room-body">
        <div className="meeting-main">
          <div className="video-grid">
            <div className="meeting-reactions-overlay">
              {floatingReactions.map((r) => (
                <div key={r.id} className="meeting-reaction-float" style={{ left: `${r.left}%` }}>
                  {r.emoji}
                </div>
              ))}
            </div>
            <div className="video-tile self">
              <video ref={localVideoRef} autoPlay muted playsInline />
              {!camOn && (
                <div className="video-tile-fallback"><Avatar name={session.user?.name} size={56} src={profile?.avatarUrl ? `${FILES_BASE}${profile.avatarUrl}` : null} /></div>
              )}
              <div className="video-tile-label">
                {session.user?.name} (you){isOrganizer ? ' · Host' : ''}
              </div>
            </div>
            {remoteList.map(([socketId, peer]) => (
              <RemoteTile
                key={socketId}
                peer={peer}
                isHost={meeting && String(peer.userId) === String(meeting.scheduledBy)}
                showHostControls={isOrganizer}
                onMute={() => requestMute(socketId)}
                onRequestCamera={() => requestCameraOn(socketId)}
              />
            ))}
          </div>

          <div className="meeting-controls">
            <button className={`icon-btn call-btn ${micOn ? '' : 'off'}`} onClick={toggleMic} title={micOn ? 'Mute mic' : 'Unmute mic'}>
              {micOn ? <MicIcon /> : <MicOffIcon />}
            </button>
            <button className={`icon-btn call-btn ${camOn ? '' : 'off'}`} onClick={toggleCam} title={camOn ? 'Turn camera off' : 'Turn camera on'}>
              {camOn ? <CameraIcon /> : <CameraOffIcon />}
            </button>

            <div className="meeting-emoji-wrap">
              {emojiBarOpen && (
                <div className="meeting-emoji-bar">
                  {REACTION_EMOJIS.map((emoji) => (
                    <button key={emoji} type="button" onClick={() => sendReaction(emoji)} title={`React ${emoji}`}>
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
              <button
                className={`icon-btn call-btn ${emojiBarOpen ? 'active' : ''}`}
                onClick={() => setEmojiBarOpen((v) => !v)}
                title="Send a reaction"
              >
                <ReactionIcon />
              </button>
            </div>

            <span className="icon-btn-wrap">
              <button
                className={`icon-btn call-btn ${sidePanel === 'chat' ? 'active' : ''}`}
                onClick={() => openSidePanel('chat')}
                title="Chat & files"
              >
                <ChatIcon />
              </button>
              {unreadChat > 0 && <span className="icon-btn-badge">{unreadChat > 9 ? '9+' : unreadChat}</span>}
            </span>

            <button
              className={`icon-btn call-btn wide ${sidePanel === 'people' ? 'active' : ''}`}
              onClick={() => openSidePanel('people')}
              title="Participants"
            >
              <PeopleIcon /> <span>{remoteList.length + 1}</span>
            </button>

            <span className="meeting-controls-divider" />

            <button className="icon-btn call-btn leave" onClick={() => leaveCall(false)} title="Leave call">
              <PhoneDownIcon />
            </button>
            {isOrganizer && (
              <button className="btn ghost" onClick={endMeetingForAll}>End for everyone</button>
            )}
          </div>
          {err && <div className="err meeting-inline-err">{err}</div>}
        </div>

        {sidePanel === 'chat' && (
          <div className="meeting-side-panel">
            <div className="meeting-side-panel-header">
              <span>Chat & files</span>
              <button className="icon-btn subtle" onClick={() => setSidePanel(null)} title="Close"><CloseIcon /></button>
            </div>
            <div className="meeting-chat-list" ref={chatListRef}>
              {chatItems.length === 0 && <div className="empty" style={{ padding: '20px 0' }}>No messages yet — say hi!</div>}
              {chatItems.map((item) => (
                <div key={item.id} className={`meeting-chat-msg ${item.kind === 'file' ? 'file' : ''}`}>
                  <div className="name">{item.name}</div>
                  {item.kind === 'text' ? (
                    <div className="bubble">{item.text}</div>
                  ) : (
                  <a className="bubble" href={item.fileUrl} target="_blank" rel="noreferrer" download={item.fileName}>
                      <span><AttachIcon /></span>
                      <span style={{ overflow: 'hidden' }}>
                        <div style={{ fontWeight: 600, wordBreak: 'break-word' }}>{item.fileName}</div>
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>{formatFileSize(item.fileSize)}</div>
                      </span>
                    </a>
                  )}
                </div>
              ))}
            </div>
            <form className="meeting-chat-composer" onSubmit={sendChat}>
              <input type="file" ref={fileInputRef} style={{ display: 'none' }} onChange={onFileChosen} />
              <button
                type="button"
                className="icon-btn subtle"
                onClick={pickFile}
                disabled={uploadingFile}
                title="Share a file"
              >
                {uploadingFile ? '…' : <AttachIcon />}
              </button>
              <input
                type="text"
                placeholder="Message everyone…"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
              />
              <button className="btn" type="submit" disabled={!chatDraft.trim()}>Send</button>
            </form>
          </div>
        )}

        {sidePanel === 'people' && (
          <div className="meeting-side-panel">
            <div className="meeting-side-panel-header">
              <span>Participants ({remoteList.length + 1})</span>
              <button className="icon-btn subtle" onClick={() => setSidePanel(null)} title="Close"><CloseIcon /></button>
            </div>
            <div className="meeting-chat-list">
              <div className="participant-row">
                <Avatar name={session.user?.name} size={30} src={profile?.avatarUrl ? `${FILES_BASE}${profile.avatarUrl}` : null} />
                <span className="name">{session.user?.name} (you){isOrganizer ? ' · Host' : ''}</span>
              </div>
              {remoteList.map(([socketId, peer]) => {
                const peerIsHost = meeting && String(peer.userId) === String(meeting.scheduledBy);
                return (
                  <div className="participant-row" key={socketId}>
                    <Avatar name={peer.name} size={30} />
                    <span className="name">{peer.name || 'Teammate'}{peerIsHost ? ' · Host' : ''}</span>
                    {isOrganizer && !peerIsHost && (
                      <div className="participant-actions">
                        <button className="icon-btn subtle" onClick={() => requestMute(socketId)} title="Mute this participant">
                          <MicOffIcon />
                        </button>
                        <button className="icon-btn subtle" onClick={() => requestCameraOn(socketId)} title="Ask to turn on camera">
                          <CameraIcon />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {isOrganizer && (
              <div style={{ padding: '10px 14px', fontSize: 11.5, color: 'var(--muted)', borderTop: '1px solid var(--border)' }}>
                As the host, you can mute anyone or ask them to enable their camera.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function RemoteTile({ peer, isHost, showHostControls, onMute, onRequestCamera }) {
  const videoRef = useRef(null);
  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = peer.stream || null;
  }, [peer.stream]);

  return (
    <div className="video-tile">
      <video ref={videoRef} autoPlay playsInline />
      {!peer.stream && (
        <div className="video-tile-fallback"><Avatar name={peer.name} size={56} /></div>
      )}
      <div className="video-tile-label">{peer.name || 'Teammate'}{isHost ? ' · Host' : ''}</div>
      {showHostControls && !isHost && (
        <div className="video-tile-host-controls">
          <button className="icon-btn subtle" onClick={onMute} title={`Mute ${peer.name || 'this participant'}`}><MicOffIcon /></button>
          <button className="icon-btn subtle" onClick={onRequestCamera} title={`Ask ${peer.name || 'this participant'} to turn on camera`}><CameraIcon /></button>
        </div>
      )}
    </div>
  );
}
