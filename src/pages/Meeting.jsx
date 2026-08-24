import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, FILES_BASE } from '../lib/api';
import { useAuth } from '../context/AuthContext.jsx';
import { getSocket } from '../lib/socket';
import Avatar from '../components/Avatar.jsx';

function statusPill(m) {
  if (m.status === 'live') return <span className="pill in_progress">Live</span>;
  if (m.status === 'cancelled') return <span className="pill low">Cancelled</span>;
  if (m.status === 'ended') return <span className="pill low">Ended</span>;
  return <span className="pill todo">Scheduled</span>;
}

export default function Meeting() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const canSchedule = ['Admin', 'Manager', 'Client'].includes(session.user?.role);
  const isClient = session.user?.role === 'Client';

  const [meetings, setMeetings] = useState(null);
  const [err, setErr] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [startMode, setStartMode] = useState('now'); // 'now' | 'later'
  const [scheduledAt, setScheduledAt] = useState('');
  const [team, setTeam] = useState(null);
  const [selected, setSelected] = useState([]);
  const [saving, setSaving] = useState(false);

  // Reschedule modal — replaces a window.prompt() with a real datetime picker.
  const [rescheduleTarget, setRescheduleTarget] = useState(null); // the meeting being rescheduled
  const [rescheduleValue, setRescheduleValue] = useState('');
  const [rescheduling, setRescheduling] = useState(false);

  // Cancel-meeting confirmation modal — replaces window.confirm().
  const [cancelTarget, setCancelTarget] = useState(null); // the meeting being cancelled
  const [cancelling, setCancelling] = useState(false);

  const load = async () => {
    try {
      const data = await api('/meetings');
      setMeetings(data);
    } catch (error) {
      setErr(error.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  // Live updates: a newly scheduled/started meeting someone invites you to
  // shows up here without a refresh.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onInvite = () => load();
    socket.on('meeting:invite', onInvite);
    return () => socket.off('meeting:invite', onInvite);
  }, []);

  const openForm = async () => {
    setShowForm(true);
    setTitle('');
    setStartMode('now');
    setScheduledAt('');
    setSelected([]);
    setErr('');
    if (!team) {
      const data = await api('/users/my-team').catch(() => []);
      // Only exclude yourself — a direct report who happens to hold the
      // Manager role (a sub-manager) is still someone you can invite.
      // Excluding them here used to leave organizers with no one to invite
      // (and therefore a permanently-disabled submit button) whenever their
      // only reports were themselves Managers.
      const filtered = data.filter((u) => u.id !== session.user?.id);
      setTeam(filtered);
      // A Client only ever has one possible recipient — their project's
      // manager (see /users/my-team's Client branch) — so there's nothing
      // to pick, just pre-select whoever came back instead of making them
      // tick a single checkbox.
      if (isClient) setSelected(filtered);
    }
  };

  const toggleSelected = (u) => {
    setSelected((prev) => (prev.some((p) => p.id === u.id) ? prev.filter((p) => p.id !== u.id) : [...prev, u]));
  };

  const selectAll = () => setSelected(team || []);

  const scheduleMeeting = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setErr('Give the meeting a title first.');
      return;
    }
    if (selected.length === 0) {
      setErr('Select at least one teammate to invite.');
      return;
    }
    setSaving(true);
    setErr('');
    try {
      const meeting = await api('/meetings', {
        method: 'POST',
        body: {
          title: title.trim(),
          participantIds: selected.map((u) => u.id),
          scheduledAt: startMode === 'later' && scheduledAt ? new Date(scheduledAt).toISOString() : null,
        },
      });
      setShowForm(false);
      await load();
      if (startMode === 'now') navigate(`/meeting/room/${meeting.roomId}`);
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  // Organizer-only meeting actions — reused by every MeetingRow below.
  // Reschedule only applies while the meeting hasn't started yet (status
  // 'scheduled'), same restriction as the chat card in Messages.jsx.
  const openReschedule = (m) => {
    const current = m.scheduledAt ? new Date(m.scheduledAt) : new Date();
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
      await api(`/meetings/${rescheduleTarget.roomId}/reschedule`, { method: 'PATCH', body: { scheduledAt: parsed.toISOString() } });
      setRescheduleTarget(null);
      await load();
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
      await api(`/meetings/${cancelTarget.roomId}/cancel`, { method: 'POST' });
      setCancelTarget(null);
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setCancelling(false);
    }
  };

  // A cancelled meeting is grouped with "past" too — it's never joinable.
  const upcoming = (meetings || []).filter((m) => m.status !== 'ended' && m.status !== 'cancelled');
  const past = (meetings || []).filter((m) => m.status === 'ended' || m.status === 'cancelled');

  return (
    <div className="grid">
      <div className="card span-12">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <div>
            <h3>
              Meetings
              {upcoming.length > 0 && <span className="pill in_progress" style={{ marginLeft: 8 }}>{upcoming.length}</span>}
            </h3>
            <div className="sub" style={{ marginBottom: 0 }}>
              {isClient
                ? 'Start or schedule a call with your project manager.'
                : canSchedule
                ? 'Schedule a video call — invited teammates get a personal message with the join link.'
                : 'Meetings your team lead has invited you to.'}
            </div>
          </div>
          {canSchedule && !showForm && (
            <button className="btn" onClick={openForm}>Schedule meeting</button>
          )}
        </div>

        {showForm && (
          <form onSubmit={scheduleMeeting} className="meeting-form">
            <input placeholder="Meeting title" value={title} onChange={(e) => setTitle(e.target.value)} style={{ marginBottom: 10 }} />

            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <button type="button" className={startMode === 'now' ? 'btn' : 'btn ghost'} style={{ flex: 1 }} onClick={() => setStartMode('now')}>
                Start now
              </button>
              <button type="button" className={startMode === 'later' ? 'btn' : 'btn ghost'} style={{ flex: 1 }} onClick={() => setStartMode('later')}>
                Schedule for later
              </button>
            </div>

            {startMode === 'later' && (
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                style={{ marginBottom: 10 }}
                required
              />
            )}

            <div className="sub" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span>{isClient ? 'Sent to' : `Invite teammates (${selected.length} selected)`}</span>
              {!isClient && team && team.length > 0 && (
                <button type="button" className="icon-btn subtle" style={{ width: 'auto', padding: '2px 10px', fontSize: 11.5 }} onClick={selectAll}>
                  Select all
                </button>
              )}
            </div>

            {team === null ? (
              <div className="empty">Loading your team…</div>
            ) : team.length === 0 ? (
              <div className="empty">
                {isClient
                  ? 'No manager assigned to your project yet — check with your Admin or HR contact.'
                  : 'No teammates yet — assign reports from My Team first.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 220, overflowY: 'auto', marginBottom: 12 }}>
                {team.map((u) => (
                  <label key={u.id} className="compose-check-row">
                    <input type="checkbox" checked={selected.some((p) => p.id === u.id)} onChange={() => toggleSelected(u)} />
                    <Avatar name={u.name} size={26} src={u.avatarUrl ? `${FILES_BASE}${u.avatarUrl}` : null} />
                    {u.name} <span className="pill todo">{u.role}</span>
                  </label>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" disabled={saving}>
                {saving ? 'Scheduling…' : startMode === 'now' ? 'Start meeting' : 'Schedule meeting'}
              </button>
              <button type="button" className="btn ghost" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
            <div className="err">{err}</div>
          </form>
        )}
      </div>

      <div className="card span-12">
        <h3>Upcoming</h3>
        <div className="sub">Meetings that are live now or still to come</div>
        {meetings === null ? (
          <div className="empty">Loading…</div>
        ) : upcoming.length === 0 ? (
          <div className="empty">No upcoming meetings.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {upcoming.map((m) => (
              <MeetingRow
                key={m.id}
                meeting={m}
                onJoin={() => navigate(`/meeting/room/${m.roomId}`)}
                isOrganizer={String(m.scheduledBy) === String(session.user?.id)}
                onReschedule={() => openReschedule(m)}
                onCancel={() => cancelMeeting(m)}
              />
            ))}
          </div>
        )}
      </div>

      {past.length > 0 && (
        <div className="card span-12">
          <h3>Past meetings</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {past.map((m) => (
              <MeetingRow key={m.id} meeting={m} />
            ))}
          </div>
        </div>
      )}

      {!showForm && !rescheduleTarget && !cancelTarget && err && <div className="err span-12">{err}</div>}

      {rescheduleTarget && (
        <div className="modal-overlay" onClick={closeReschedule}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h4>Reschedule meeting</h4>
            <div className="sub">New date &amp; time for "{rescheduleTarget.title}"</div>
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
              {cancelTarget.status === 'live'
                ? `"${cancelTarget.title}" is currently live — cancelling will end the call for anyone on it and notify everyone invited.`
                : `Cancel "${cancelTarget.title}"? Everyone invited will be notified.`}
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

function MeetingRow({ meeting, onJoin, isOrganizer, onReschedule, onCancel }) {
  // Rescheduling only makes sense before a meeting has started. Cancelling
  // stays available once it's 'live' too — someone joining early (or a
  // "Start now" meeting) shouldn't strand the organizer without a way to
  // call it off short of joining the call themselves just to end it.
  const canReschedule = isOrganizer && meeting.status === 'scheduled';
  const canCancel = isOrganizer && (meeting.status === 'scheduled' || meeting.status === 'live');
  const canManage = canReschedule || canCancel;
  return (
    <div className="compose-result" style={{ cursor: 'default', alignItems: canManage ? 'flex-start' : 'center' }}>
      <Avatar name={meeting.title} isGroup size={30} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{meeting.title}</div>
        <div className="sub" style={{ marginBottom: 0 }}>
          {meeting.scheduledAt ? new Date(meeting.scheduledAt).toLocaleString() : 'Instant meeting'} · {meeting.participants?.length || 0} invited
        </div>
        {canManage && (
          <div style={{ display: 'flex', gap: 12, marginTop: 6 }}>
            {canReschedule && <button type="button" className="link-btn" onClick={onReschedule}>🕒 Reschedule</button>}
            {canCancel && <button type="button" className="link-btn danger" onClick={onCancel}>✕ Cancel meeting</button>}
          </div>
        )}
      </div>
      {statusPill(meeting)}
      {meeting.status !== 'ended' && meeting.status !== 'cancelled' && onJoin && (
        <button className="btn" style={{ marginLeft: 10 }} onClick={onJoin}>Join</button>
      )}
    </div>
  );
}
