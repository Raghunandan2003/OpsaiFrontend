import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { api, apiUpload, FILES_BASE } from '../lib/api';
import { useAuth } from '../context/AuthContext.jsx';
import { getSocket } from '../lib/socket';
import Avatar from '../components/Avatar.jsx';

// "824 KB", "3.1 MB" etc. for the file-attachment bubble.
function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Messages() {
  const { session, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  // Team Lead is the "Manager" role under the hood — see AppShell's
  // ROLE_LABELS. Admin, Team Lead, and HR all get the full compose panel
  // (direct message + new chatroom) — HR reaches anyone org-wide, same as
  // Admin (see backend/src/modules/messages/messages.routes.js
  // #reachableUserIds); everyone else just reaches their team lead + teammates.
  const canCompose = ['Admin', 'Manager', 'HR'].includes(session.user?.role);
  const canMessageLead = !canCompose;

  const [searchParams, setSearchParams] = useSearchParams();
  const [threads, setThreads] = useState(null);
  const [tab, setTab] = useState('rooms'); // 'rooms' (chatrooms) | 'inbox' (direct)
  const [sidebarView, setSidebarView] = useState('list'); // 'list' | 'compose'
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState(null);
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState('');
  const [teammates, setTeammates] = useState(null);

  // compose state (Admin/Team Lead)
  const [composeMode, setComposeMode] = useState('direct'); // 'direct' | 'group'
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null); // null = not loaded yet, [] = loaded & empty
  const [selected, setSelected] = useState([]); // [{id, name, role}]
  const [groupName, setGroupName] = useState('');

  // Room info panel (member list) for the currently open group thread.
  const [showRoomInfo, setShowRoomInfo] = useState(false);
  // "⋮" dropdown menus: one for whichever sidebar thread row's menu is
  // open, one for the active thread's header menu.
  const [roomMenuOpenId, setRoomMenuOpenId] = useState(null);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);

  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  // Poll composer (the "📊 Poll" button next to the file-attach button).
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  // Reschedule modal for a meeting card — replaces a window.prompt() with a
  // real datetime picker.
  const [rescheduleTarget, setRescheduleTarget] = useState(null); // the meeting message being rescheduled
  const [rescheduleValue, setRescheduleValue] = useState('');
  const [rescheduling, setRescheduling] = useState(false);

  // Cancel-meeting confirmation modal — replaces window.confirm().
  const [cancelTarget, setCancelTarget] = useState(null); // the meeting message being cancelled
  const [cancelling, setCancelling] = useState(false);

  const activeIdRef = useRef(null);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  // Close any open "⋮" menu on the next click anywhere else on the page.
  useEffect(() => {
    if (roomMenuOpenId === null && !headerMenuOpen) return;
    const closeMenus = () => {
      setRoomMenuOpenId(null);
      setHeaderMenuOpen(false);
    };
    window.addEventListener('click', closeMenus);
    return () => window.removeEventListener('click', closeMenus);
  }, [roomMenuOpenId, headerMenuOpen]);

  const loadThreads = async () => {
    const data = await api('/conversations').catch(() => []);
    setThreads(data);
    return data;
  };

  const openThread = async (id) => {
    setActiveId(id);
    setSidebarView('list');
    setShowRoomInfo(false);
    const data = await api(`/conversations/${id}/messages`).catch(() => []);
    setMessages(data);
    await loadThreads(); // opening a thread clears its unread badge server-side
  };

  useEffect(() => {
    loadThreads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deep link from Profile's "Chat" button: /messages?open=<conversationId>
  useEffect(() => {
    const openId = searchParams.get('open');
    if (openId) {
      openThread(openId);
      const next = new URLSearchParams(searchParams);
      next.delete('open');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Employee/Client/Vendor: load the roster used for direct teammate
  // messaging (same list MyTeam shows — team lead + everyone sharing it).
  useEffect(() => {
    if (!canMessageLead) return;
    api('/users/my-team')
      .then((data) => setTeammates(data.filter((u) => u.role !== 'Manager')))
      .catch(() => setTeammates([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canMessageLead]);

  // Real-time incoming messages.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onMessage = (msg) => {
      if (String(msg.conversationId) === String(activeIdRef.current)) {
        setMessages((prev) => [...(prev || []), msg]);
        // Re-mark the open thread as read now that we've seen the new message.
        api(`/conversations/${activeIdRef.current}/messages`).catch(() => {});
      }
      loadThreads();
    };

    // A meeting card got rewritten in place (rescheduled/cancelled/ended) —
    // patch that one message instead of a full thread reload.
    const onMessageUpdated = (msg) => {
      if (String(msg.conversationId) === String(activeIdRef.current)) {
        setMessages((prev) => (prev || []).map((m) => (String(m.id) === String(msg.id) ? msg : m)));
      }
      loadThreads();
    };

    // Someone else voted on a poll that's open in the current thread —
    // patch just the vote counts, not the whole message list.
    const onPollUpdated = ({ pollId, results, totalVotes }) => {
      setMessages((prev) =>
        (prev || []).map((m) =>
          m.meta?.pollId && String(m.meta.pollId) === String(pollId)
            ? { ...m, meta: { ...m.meta, results, totalVotes } }
            : m
        )
      );
    };

    // A team lead deleted a chatroom we were in — drop it from the list and,
    // if we had it open, back out to the empty state.
    const onDeleted = ({ conversationId }) => {
      if (String(conversationId) === String(activeIdRef.current)) {
        setActiveId(null);
        setMessages(null);
        setShowRoomInfo(false);
      }
      loadThreads();
    };

    // A team lead renamed a chatroom — just refresh the list/header, no
    // need to touch which thread is open.
    const onRenamed = () => loadThreads();

    socket.on('message:new', onMessage);
    socket.on('message:updated', onMessageUpdated);
    socket.on('poll:updated', onPollUpdated);
    socket.on('conversation:deleted', onDeleted);
    socket.on('conversation:renamed', onRenamed);
    return () => {
      socket.off('message:new', onMessage);
      socket.off('message:updated', onMessageUpdated);
      socket.off('poll:updated', onPollUpdated);
      socket.off('conversation:deleted', onDeleted);
      socket.off('conversation:renamed', onRenamed);
    };
  }, []);


  // For an Employee/Client/Vendor: jump straight into the thread with their
  // team lead, which /users/me already ensured exists.
  const openLeadThread = async () => {
    if (profile?.managerConversationId) {
      await openThread(profile.managerConversationId);
    } else {
      await refreshProfile();
    }
  };

  const messageTeammate = async (id) => {
    setErr('');
    try {
      const convo = await api('/conversations', { method: 'POST', body: { participantIds: [id] } });
      await openThread(convo._id || convo.id);
    } catch (error) {
      setErr(error.message);
    }
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!draft.trim() || !activeId) return;
    try {
      await api(`/conversations/${activeId}/messages`, { method: 'POST', body: { body: draft } });
      setDraft('');
      await openThread(activeId);
    } catch (error) {
      setErr(error.message);
    }
  };

  // q='' is intentional and expected here: it loads the full reachable
  // roster (an Admin's whole org, or a Team Lead's own direct reports) so
  // the compose panel never opens to a blank "type to search" dead end.
  const runSearch = async (q) => {
    setQuery(q);
    try {
      const data = await api(`/employees/search?q=${encodeURIComponent(q)}`);
      setResults(data);
    } catch (error) {
      setResults([]);
      setErr(error.message);
    }
  };

  const toggleSelected = (u) => {
    setSelected((prev) =>
      prev.some((p) => p.id === u.id) ? prev.filter((p) => p.id !== u.id) : [...prev, { id: u.id, name: u.name, role: u.role }]
    );
  };

  const removeSelected = (id) => {
    setSelected((prev) => prev.filter((p) => p.id !== id));
  };

  const resetCompose = () => {
    setComposeMode('direct');
    setQuery('');
    setResults(null);
    setSelected([]);
    setGroupName('');
    setErr('');
  };

  const openCompose = (mode) => {
    resetCompose();
    setComposeMode(mode);
    setSidebarView('compose');
    runSearch('');
  };

  // Direct mode: clicking a search result starts (or opens) the 1:1 thread
  // right away — no separate "message" button needed.
  const startDirect = async (id) => {
    setErr('');
    try {
      const convo = await api('/conversations', { method: 'POST', body: { participantIds: [id] } });
      resetCompose();
      await openThread(convo._id || convo.id);
    } catch (error) {
      setErr(error.message);
    }
  };

  // Chatroom management (rename/delete) is Team-Lead-only (backend enforces
  // this too — this is just so the option only ever shows up for people who
  // can use it).
  const canManageRoom = session.user?.role === 'Manager';

  const deleteRoom = async (t) => {
    if (!window.confirm(`Delete "${t.name}"? This removes the chatroom and its messages for everyone — this cannot be undone.`)) {
      return;
    }
    setErr('');
    try {
      await api(`/conversations/${t.id}`, { method: 'DELETE' });
      if (activeId === t.id) {
        setActiveId(null);
        setMessages(null);
        setShowRoomInfo(false);
      }
      await loadThreads();
    } catch (error) {
      setErr(error.message);
    }
  };

  const renameRoom = async (t) => {
    const input = window.prompt('Rename chatroom', t.name);
    if (input === null) return; // cancelled
    const name = input.trim();
    if (!name || name === t.name) return;
    setErr('');
    try {
      await api(`/conversations/${t.id}`, { method: 'PATCH', body: { name } });
      await loadThreads();
    } catch (error) {
      setErr(error.message);
    }
  };

  // Meeting card actions (organizer only — see the JSX below).
  const openReschedule = (m) => {
    const current = m.meta?.scheduledAt ? new Date(m.meta.scheduledAt) : new Date();
    const pad = (n) => String(n).padStart(2, '0');
    setRescheduleValue(`${current.getFullYear()}-${pad(current.getMonth() + 1)}-${pad(current.getDate())}T${pad(current.getHours())}:${pad(current.getMinutes())}`);
    setErr('');
    setRescheduleTarget(m);
  };

  const closeReschedule = () => {
    if (rescheduling) return;
    setRescheduleTarget(null);
  };

  const submitReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleValue) return;
    const parsed = new Date(rescheduleValue);
    if (Number.isNaN(parsed.getTime())) {
      setErr('Pick a valid date and time.');
      return;
    }
    setRescheduling(true);
    setErr('');
    try {
      await api(`/meetings/${rescheduleTarget.meta.roomId}/reschedule`, { method: 'PATCH', body: { scheduledAt: parsed.toISOString() } });
      setRescheduleTarget(null);
      await openThread(activeId);
    } catch (error) {
      setErr(error.message);
    } finally {
      setRescheduling(false);
    }
  };

  const cancelMeeting = (m) => {
    setErr('');
    setCancelTarget(m);
  };

  const closeCancelModal = () => {
    if (cancelling) return;
    setCancelTarget(null);
  };

  const confirmCancelMeeting = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setErr('');
    try {
      await api(`/meetings/${cancelTarget.meta.roomId}/cancel`, { method: 'POST' });
      setCancelTarget(null);
      await openThread(activeId);
    } catch (error) {
      setErr(error.message);
    } finally {
      setCancelling(false);
    }
  };

  // Poll composer.
  const openPollComposer = () => {
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollOpen(true);
  };
  const closePollComposer = () => setPollOpen(false);
  const setPollOptionText = (i, value) => setPollOptions((prev) => prev.map((o, idx) => (idx === i ? value : o)));
  const addPollOption = () => setPollOptions((prev) => (prev.length < 8 ? [...prev, ''] : prev));
  const removePollOption = (i) => setPollOptions((prev) => (prev.length > 2 ? prev.filter((_, idx) => idx !== i) : prev));

  const createPoll = async (e) => {
    e.preventDefault();
    const question = pollQuestion.trim();
    const options = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!question || options.length < 2 || !activeId) return;
    setErr('');
    try {
      await api(`/conversations/${activeId}/polls`, { method: 'POST', body: { question, options } });
      closePollComposer();
      await openThread(activeId);
    } catch (error) {
      setErr(error.message);
    }
  };

  const votePoll = async (pollId, optionId) => {
    setErr('');
    try {
      const result = await api(`/polls/${pollId}/vote`, { method: 'POST', body: { optionId } });
      setMessages((prev) =>
        (prev || []).map((m) =>
          m.meta?.pollId && String(m.meta.pollId) === String(pollId)
            ? { ...m, meta: { ...m.meta, results: result.results, totalVotes: result.totalVotes, myVote: result.myVote } }
            : m
        )
      );
    } catch (error) {
      setErr(error.message);
    }
  };

  const pickFile = () => fileInputRef.current?.click();

  const sendFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // clear so picking the same file again still fires onChange
    if (!file || !activeId) return;
    setErr('');
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      await apiUpload(`/conversations/${activeId}/attachments`, fd);
      await openThread(activeId);
    } catch (error) {
      setErr(error.message);
    } finally {
      setUploading(false);
    }
  };

  const createGroup = async () => {
    if (!groupName.trim() || selected.length < 2) return;
    setErr('');
    try {
      const convo = await api('/conversations', {
        method: 'POST',
        body: { participantIds: selected.map((p) => p.id), isGroup: true, name: groupName.trim() },
      });
      resetCompose();
      await openThread(convo._id || convo.id);
    } catch (error) {
      setErr(error.message);
    }
  };

  const roomThreads = (threads || []).filter((t) => t.isGroup);
  const inboxThreads = (threads || []).filter((t) => !t.isGroup);
  const visibleThreads = canCompose ? (tab === 'rooms' ? roomThreads : inboxThreads) : threads || [];

  const activeThread = (threads || []).find((t) => t.id === activeId);

  return (
    <div className="messages-page">
      {/* ---------- Left: conversation list / compose ---------- */}
      <div className="messages-sidebar">
        <div className="messages-sidebar-head">
          <div className="messages-sidebar-head-row">
            <h3>Messages</h3>
            {canCompose && sidebarView === 'list' && (
              <button className="icon-btn" title="New message" onClick={() => openCompose('direct')}>+</button>
            )}
          </div>
          {canCompose && sidebarView === 'compose' && (
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button
                className={composeMode === 'direct' ? 'btn' : 'btn ghost'}
                style={{ flex: 1, fontSize: 12.5, padding: '7px 8px' }}
                onClick={() => { setComposeMode('direct'); setSelected([]); setGroupName(''); setErr(''); runSearch(query); }}
              >
                New message
              </button>
              <button
                className={composeMode === 'group' ? 'btn' : 'btn ghost'}
                style={{ flex: 1, fontSize: 12.5, padding: '7px 8px' }}
                onClick={() => { setComposeMode('group'); setErr(''); runSearch(query); }}
              >
                New chatroom
              </button>
            </div>
          )}
          {canCompose && sidebarView === 'list' && (
            <div className="messages-tabs" style={{ padding: '10px 0 0' }}>
              <button
                className={tab === 'rooms' ? 'btn' : 'btn ghost'}
                onClick={() => setTab('rooms')}
              >
                Chatrooms {roomThreads.length > 0 && <span className="pill todo" style={{ marginLeft: 6 }}>{roomThreads.length}</span>}
              </button>
              <button
                className={tab === 'inbox' ? 'btn' : 'btn ghost'}
                onClick={() => setTab('inbox')}
              >
                Inbox {inboxThreads.length > 0 && <span className="pill todo" style={{ marginLeft: 6 }}>{inboxThreads.length}</span>}
              </button>
            </div>
          )}
        </div>

        {sidebarView === 'compose' ? (
          <div className="compose-panel">
            <button className="compose-back" onClick={() => { resetCompose(); setSidebarView('list'); }}>
              &larr; Back to conversations
            </button>

            {composeMode === 'group' && (
              <input
                placeholder="Chatroom name"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                style={{ marginBottom: 10 }}
              />
            )}

            {composeMode === 'group' && selected.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <div className="sub" style={{ marginBottom: 6 }}>Selected ({selected.length})</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {selected.map((p) => (
                    <span key={p.id} className="pill todo" style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '4px 6px 4px 9px' }}>
                      {p.name}
                      <button
                        type="button"
                        onClick={() => removeSelected(p.id)}
                        style={{ all: 'unset', cursor: 'pointer', fontWeight: 700, lineHeight: 1, padding: '0 2px' }}
                        title="Remove"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="sub" style={{ marginBottom: 6 }}>
              {canCompose && session.user?.role === 'Manager'
                ? 'Search your team by name or ID'
                : 'Search by name or ID'}
            </div>
            <input placeholder="Search employees…" value={query} onChange={(e) => runSearch(e.target.value)} />

            {results === null ? (
              <div className="empty">Loading people…</div>
            ) : results.length > 0 ? (
              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 2 }}>
                {results.map((u) =>
                  composeMode === 'direct' ? (
                    <button key={u.id} type="button" className="compose-result" onClick={() => startDirect(u.id)}>
                      <Avatar name={u.name} size={26} src={u.avatarUrl ? `${FILES_BASE}${u.avatarUrl}` : null} />
                      <span style={{ fontSize: 13 }}>{u.name}</span>
                      <span className="pill todo" style={{ marginLeft: 'auto' }}>{u.role}</span>
                    </button>
                  ) : (
                    <label key={u.id} className="compose-check-row">
                      <input
                        type="checkbox"
                        checked={selected.some((p) => p.id === u.id)}
                        onChange={() => toggleSelected(u)}
                      />
                      <Avatar name={u.name} size={26} src={u.avatarUrl ? `${FILES_BASE}${u.avatarUrl}` : null} />
                      {u.name} <span className="pill todo">{u.role}</span>
                    </label>
                  )
                )}
              </div>
            ) : (
              <div className="empty">
                {session.user?.role === 'Manager'
                  ? "No matches — you can only message people who report to you. Assign reports from My Team first."
                  : 'No matches for that search.'}
              </div>
            )}

            {composeMode === 'group' && (
              <div style={{ marginTop: 14 }}>
                <button className="btn" style={{ width: '100%' }} disabled={!groupName.trim() || selected.length < 2} onClick={createGroup}>
                  Create chatroom ({selected.length})
                </button>
                {selected.length < 2 && <div className="sub" style={{ marginTop: 6 }}>Pick at least 2 people for a chatroom.</div>}
              </div>
            )}
            <div className="err">{err}</div>
          </div>
        ) : (
          <div className="messages-list">
            {canMessageLead && (
              <div style={{ marginBottom: 14 }}>
                {profile === null ? (
                  <div className="sub" style={{ padding: '0 6px' }}>Loading…</div>
                ) : profile?.managerConversationId ? (
                  <button className="btn" style={{ width: '100%' }} onClick={openLeadThread}>
                    Message your team lead
                  </button>
                ) : (
                  <div className="empty" style={{ padding: '4px 6px' }}>
                    No team lead assigned yet — set one from My Team.
                  </div>
                )}
                {teammates && teammates.length > 0 && (
                  <div style={{ marginTop: 10, padding: '0 6px' }}>
                    <div className="sub" style={{ marginBottom: 4 }}>Teammates</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {teammates.map((u) => (
                        <button key={u.id} type="button" className="compose-result" onClick={() => messageTeammate(u.id)}>
                          <Avatar name={u.name} size={24} src={u.avatarUrl ? `${FILES_BASE}${u.avatarUrl}` : null} />
                          <span style={{ fontSize: 12.5 }}>{u.name}</span>
                          <span className="pill todo" style={{ marginLeft: 'auto' }}>{u.role}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {threads === null ? (
              <div className="empty" style={{ padding: '0 6px' }}>Loading…</div>
            ) : visibleThreads.length ? (
              visibleThreads.map((t) => (
                <div key={t.id} className={`thread-item-row${activeId === t.id ? ' active' : ''}`} style={{ display: 'flex', alignItems: 'stretch' }}>
                  <button
                    onClick={() => openThread(t.id)}
                    className={`thread-item${activeId === t.id ? ' active' : ''}`}
                    style={{ flex: 1, minWidth: 0 }}
                  >
                    <Avatar name={t.name} isGroup={t.isGroup} size={38} src={t.avatarUrl ? `${FILES_BASE}${t.avatarUrl}` : null} />
                    <div className="meta">
                      <div className="name-row">
                        <span className="name">{t.name}</span>
                        {t.unreadCount > 0 && (
                          <span className="thread-badge">{t.unreadCount > 99 ? '99+' : t.unreadCount}</span>
                        )}
                      </div>
                      <div className="preview">{t.lastMessagePreview || 'No messages yet'}</div>
                    </div>
                  </button>
                  {t.isGroup && canManageRoom && (
                    <div className="room-menu-wrap" style={{ alignSelf: 'center', marginRight: 6 }}>
                      <button
                        type="button"
                        className="icon-btn subtle"
                        title="Chatroom options"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRoomMenuOpenId((id) => (id === t.id ? null : t.id));
                        }}
                      >
                        ⋮
                      </button>
                      {roomMenuOpenId === t.id && (
                        <div className="room-menu" style={{ right: 0, left: 'auto' }} onClick={(e) => e.stopPropagation()}>
                          <button type="button" onClick={() => { setRoomMenuOpenId(null); renameRoom(t); }}>
                            ✏️ Rename
                          </button>
                          <button type="button" className="danger" onClick={() => { setRoomMenuOpenId(null); deleteRoom(t); }}>
                            🗑 Delete
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="empty" style={{ padding: '0 6px' }}>
                {canCompose
                  ? tab === 'rooms'
                    ? 'No chatrooms yet — start one with the + button above.'
                    : 'No direct messages yet.'
                  : 'No conversations yet.'}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ---------- Right: active thread, full-height ---------- */}
      <div className="messages-thread">
        {activeId && activeThread ? (
          <>
            <div
              className="thread-header"
              onClick={activeThread.isGroup ? () => setShowRoomInfo((v) => !v) : undefined}
              style={activeThread.isGroup ? { cursor: 'pointer' } : undefined}
              title={activeThread.isGroup ? 'View room info' : undefined}
            >
              <Avatar name={activeThread.name} isGroup={activeThread.isGroup} size={40} src={activeThread.avatarUrl ? `${FILES_BASE}${activeThread.avatarUrl}` : null} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="name">{activeThread.name}</div>
                <div className="sub" style={{ marginBottom: 0 }}>
                  {activeThread.isGroup
                    ? `${activeThread.participants?.length || 0} members · click here for more info`
                    : 'Direct message'}
                </div>
              </div>
              {activeThread.isGroup && canManageRoom && (
                <div className="room-menu-wrap" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="icon-btn subtle"
                    title="Chatroom options"
                    onClick={() => setHeaderMenuOpen((v) => !v)}
                  >
                    ⋮
                  </button>
                  {headerMenuOpen && (
                    <div className="room-menu" style={{ right: 0, left: 'auto' }}>
                      <button type="button" onClick={() => { setHeaderMenuOpen(false); renameRoom(activeThread); }}>
                        ✏️ Rename
                      </button>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => { setHeaderMenuOpen(false); deleteRoom(activeThread); }}
                      >
                        🗑 Delete
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="messages-body">
              {(messages || []).map((m) =>
                m.type === 'meeting' ? (
                  <div key={m.id} className="meeting-card-msg">
                    <div className="meeting-card-icon">🎥</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 3 }}>{m.senderName}</div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{m.body}</div>
                      {m.meta?.scheduledAt && m.meta?.status !== 'cancelled' && (
                        <div className="sub" style={{ marginBottom: 0, marginTop: 2 }}>
                          {new Date(m.meta.scheduledAt).toLocaleString()}
                        </div>
                      )}
                      {String(m.senderId) === String(session.user.id) && (m.meta?.status === 'scheduled' || m.meta?.status === 'live') && (
                        <div style={{ display: 'flex', gap: 12, marginTop: 6 }}>
                          {m.meta?.status === 'scheduled' && (
                            <button type="button" className="link-btn" onClick={() => openReschedule(m)}>
                              🕒 Reschedule
                            </button>
                          )}
                          <button type="button" className="link-btn danger" onClick={() => cancelMeeting(m)}>
                            ✕ Cancel meeting
                          </button>
                        </div>
                      )}
                    </div>
                    {m.meta?.status === 'cancelled' ? (
                      <span className="pill ended" style={{ flex: '0 0 auto' }}>Cancelled</span>
                    ) : m.meta?.status === 'ended' ? (
                      <span className="pill ended" style={{ flex: '0 0 auto' }}>Ended</span>
                    ) : (
                      <button className="btn" style={{ flex: '0 0 auto' }} onClick={() => navigate(`/meeting/room/${m.meta?.roomId}`)}>
                        Join
                      </button>
                    )}
                  </div>
                ) : m.type === 'poll' ? (
                  <div key={m.id} className="poll-card-msg">
                    <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 3 }}>{m.senderName}</div>
                    <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 8 }}>📊 {m.meta?.question || m.body}</div>
                    {(m.meta?.options || []).map((opt) => {
                      const count = m.meta?.results?.find((r) => r.id === opt.id)?.count || 0;
                      const total = m.meta?.totalVotes || 0;
                      const pct = total ? Math.round((count / total) * 100) : 0;
                      const mine = m.meta?.myVote === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          className={`poll-option${mine ? ' voted' : ''}`}
                          onClick={() => votePoll(m.meta.pollId, opt.id)}
                        >
                          <span className="poll-option-fill" style={{ width: `${pct}%` }} />
                          <span className="poll-option-label">{mine ? '✓ ' : ''}{opt.text}</span>
                          <span className="poll-option-pct">{count} · {pct}%</span>
                        </button>
                      );
                    })}
                    <div className="sub" style={{ marginTop: 6, marginBottom: 0 }}>
                      {m.meta?.totalVotes || 0} vote{(m.meta?.totalVotes || 0) === 1 ? '' : 's'}
                    </div>
                  </div>
                ) : m.type === 'image' ? (
                  <div key={m.id} className={`msg msg-media ${String(m.senderId) === String(session.user.id) ? 'user' : 'ai'}`}>
                    <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 5 }}>{m.senderName}</div>
                    <a href={`${FILES_BASE}${m.meta?.fileUrl}`} target="_blank" rel="noreferrer">
                      <img className="msg-image" src={`${FILES_BASE}${m.meta?.fileUrl}`} alt={m.meta?.fileName || 'Photo'} />
                    </a>
                  </div>
                ) : m.type === 'file' ? (
                  <div key={m.id} className={`msg ${String(m.senderId) === String(session.user.id) ? 'user' : 'ai'}`}>
                    <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 3 }}>{m.senderName}</div>
                    <a className="msg-file-link" href={`${FILES_BASE}${m.meta?.fileUrl}`} target="_blank" rel="noreferrer">
                      <span className="msg-file-icon">📎</span>
                      <span className="msg-file-name">{m.meta?.fileName || m.body}</span>
                      {m.meta?.fileSize != null && <span className="msg-file-size">{formatFileSize(m.meta.fileSize)}</span>}
                    </a>
                  </div>
                ) : (
                  <div key={m.id} className={`msg ${String(m.senderId) === String(session.user.id) ? 'user' : 'ai'}`}>
                    <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 3 }}>{m.senderName}</div>
                    {m.body}
                  </div>
                )
              )}
              {messages && messages.length === 0 && <div className="empty">No messages yet — say hello.</div>}
            </div>

            {pollOpen && (
              <form onSubmit={createPoll} className="poll-composer">
                <input
                  placeholder="Ask a question…"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  autoFocus
                />
                {pollOptions.map((opt, i) => (
                  <div key={i} style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    <input
                      placeholder={`Option ${i + 1}`}
                      value={opt}
                      onChange={(e) => setPollOptionText(i, e.target.value)}
                      style={{ flex: 1 }}
                    />
                    {pollOptions.length > 2 && (
                      <button type="button" className="icon-btn subtle" onClick={() => removePollOption(i)}>×</button>
                    )}
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                  {pollOptions.length < 8 ? (
                    <button type="button" className="link-btn" onClick={addPollOption}>+ Add option</button>
                  ) : <span />}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="btn ghost" onClick={closePollComposer}>Cancel</button>
                    <button
                      className="btn"
                      disabled={!pollQuestion.trim() || pollOptions.filter((o) => o.trim()).length < 2}
                    >
                      Post poll
                    </button>
                  </div>
                </div>
              </form>
            )}

            <form onSubmit={sendMessage} className="messages-input-row">
              <input type="file" ref={fileInputRef} onChange={sendFile} style={{ display: 'none' }} />
              <button
                type="button"
                className="icon-btn subtle"
                title="Send a file or photo"
                onClick={pickFile}
                disabled={uploading}
                style={{ flex: '0 0 auto' }}
              >
                📎
              </button>
              <button
                type="button"
                className="icon-btn subtle"
                title="Create a poll"
                onClick={openPollComposer}
                disabled={uploading}
                style={{ flex: '0 0 auto' }}
              >
                📊
              </button>
              <input
                placeholder={uploading ? 'Uploading…' : 'Type a message…'}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={uploading}
              />
              <button className="btn" style={{ flex: '0 0 auto' }} disabled={uploading}>Send</button>
            </form>
            <div className="err" style={{ padding: '0 22px 10px' }}>{!rescheduleTarget && !cancelTarget ? err : ''}</div>
          </>
        ) : (
          <div className="messages-empty-state">
            <div style={{ fontSize: 32 }}>💬</div>
            <div>Pick a conversation to view it</div>
          </div>
        )}
      </div>

      {/* ---------- Right: room info / member list ---------- */}
      {showRoomInfo && activeThread?.isGroup && (
        <div className="room-info-panel">
          <div className="room-info-head">
            <button className="icon-btn subtle" title="Close" onClick={() => setShowRoomInfo(false)}>×</button>
            <h3>Room info</h3>
          </div>
          <div className="room-info-body">
            <div className="sub" style={{ margin: '2px 0 10px' }}>
              {activeThread.participants?.length || 0} members
            </div>
            {(activeThread.participants || [])
              .slice()
              .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
              .map((p) => (
                <div key={p.id} className="room-member-row">
                  <Avatar name={p.name} size={34} src={p.avatarUrl ? `${FILES_BASE}${p.avatarUrl}` : null} />
                  <div className="meta">
                    <div className="name">
                      {p.name}
                      {String(p.id) === String(session.user.id) && <span className="sub" style={{ marginLeft: 6 }}>(you)</span>}
                    </div>
                    {p.role && <div className="preview">{p.role}</div>}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {rescheduleTarget && (
        <div className="modal-overlay" onClick={closeReschedule}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h4>Reschedule meeting</h4>
            <div className="sub">New date &amp; time for "{rescheduleTarget.meta?.title || 'this meeting'}"</div>
            <form onSubmit={submitReschedule}>
              <input
                type="datetime-local"
                value={rescheduleValue}
                onChange={(e) => setRescheduleValue(e.target.value)}
                required
                autoFocus
              />
              {err && <div className="err">{err}</div>}
              <div className="modal-actions">
                <button type="button" className="btn ghost" onClick={closeReschedule} disabled={rescheduling}>Cancel</button>
                <button type="submit" className="btn" disabled={rescheduling}>{rescheduling ? 'Saving…' : 'Reschedule'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {cancelTarget && (
        <div className="modal-overlay" onClick={closeCancelModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h4>Cancel meeting</h4>
            <div className="sub">
              {cancelTarget.meta?.status === 'live'
                ? `"${cancelTarget.meta?.title || cancelTarget.body}" is currently live — cancelling will end the call for anyone on it and notify everyone invited.`
                : `Cancel "${cancelTarget.meta?.title || cancelTarget.body}"? Everyone invited will be notified.`}
            </div>
            {err && <div className="err">{err}</div>}
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={closeCancelModal} disabled={cancelling}>Keep meeting</button>
              <button type="button" className="btn danger" onClick={confirmCancelMeeting} disabled={cancelling}>
                {cancelling ? 'Cancelling…' : 'Cancel meeting'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
