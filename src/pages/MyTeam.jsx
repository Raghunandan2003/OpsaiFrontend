import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext.jsx';

const AVAILABILITY = ['available', 'occupied', 'meeting', 'leave'];
const AVAILABILITY_PILL = { available: 'done', occupied: 'in_progress', meeting: 'in_progress', leave: 'urgent' };

export default function MyTeam() {
  const { session } = useAuth();
  const role = session.user?.role;
  const myId = session.user?.id;
  // Only Admin and a Team Lead ever get the "why" behind someone's status —
  // an Employee sees the red "leave" pill on a teammate but never the note.
  const canSeeNotes = role === 'Admin' || role === 'Manager';
  const [team, setTeam] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [err, setErr] = useState('');

  // My own status — every role sets this for themselves, separate from the
  // roster table below, which is now always read-only — everyone's status
  // is self-reported, so a Team Lead sees a teammate's status but never
  // sets it on their behalf (see PATCH /users/:id/availability).
  const [me, setMe] = useState(null);
  const [myNoteDraft, setMyNoteDraft] = useState(false);
  const [myNoteText, setMyNoteText] = useState('');

  const load = async () => {
    const data = await api('/users/my-team').catch(() => []);
    setTeam(data);
  };

  const loadMe = async () => {
    const data = await api('/users/me').catch(() => null);
    setMe(data);
  };

  useEffect(() => {
    load();
    loadMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeAvailability = async (id, availability, note) => {
    setSavingId(id);
    setErr('');
    try {
      const body = { availability };
      if (note !== undefined) body.note = note;
      await api(`/users/${id}/availability`, { method: 'PATCH', body });
      await load();
      await loadMe();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSavingId(null);
    }
  };

  const handleMyAvailabilityChange = (value) => {
    if (value === 'leave') {
      setMyNoteDraft(true);
      setMyNoteText(me?.availabilityNote || '');
    } else {
      setMyNoteDraft(false);
      changeAvailability(myId, value, null);
    }
  };

  const saveMyNote = () => {
    changeAvailability(myId, 'leave', myNoteText.trim() || null);
    setMyNoteDraft(false);
  };

  return (
    <div className="grid">
      <div className="card span-12">
        <h3>My status</h3>
        <div className="sub">What you're up to right now — everyone on your team can see this</div>
        {me ? (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
            <select
              value={me.availability}
              disabled={savingId === myId}
              onChange={(e) => handleMyAvailabilityChange(e.target.value)}
              style={{ width: 160 }}
            >
              {AVAILABILITY.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
            {!myNoteDraft && me.availability === 'leave' && me.availabilityNote && (
              <div className="sub" style={{ margin: 0, fontStyle: 'italic', alignSelf: 'center' }}>
                Note: {me.availabilityNote}
              </div>
            )}
          </div>
        ) : (
          <div className="empty">Loading…</div>
        )}
        {myNoteDraft && (
          <div style={{ marginTop: 10, maxWidth: 320 }}>
            <input
              placeholder="Reason / return date — visible to Admin & Team Lead only"
              value={myNoteText}
              onChange={(e) => setMyNoteText(e.target.value)}
              style={{ fontSize: 12 }}
            />
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              <button className="btn" style={{ padding: '4px 10px', fontSize: 11.5 }} disabled={savingId === myId} onClick={saveMyNote}>
                Save
              </button>
              <button
                className="btn ghost"
                style={{ padding: '4px 10px', fontSize: 11.5 }}
                disabled={savingId === myId}
                onClick={() => setMyNoteDraft(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="card span-12">
        <h3>{role === 'Employee' ? 'My team' : 'My team roster'}</h3>
        <div className="sub">
          {role === 'Employee'
            ? 'Your team lead and teammates, and their current status'
            : "Your direct reports and their current status — everyone sets their own"}
        </div>
        {team === null ? (
          <div className="empty">Loading…</div>
        ) : team.length ? (
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th></tr></thead>
            <tbody>
              {team.map((u) => (
                <tr key={u.id}>
                  <td><Link to={`/profile/${u.id}`}>{u.name}</Link></td>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>
                    <span className={`pill ${AVAILABILITY_PILL[u.availability] || 'todo'}`}>{u.availability}</span>
                    {canSeeNotes && u.availability === 'leave' && u.availabilityNote && (
                      <div className="sub" style={{ marginTop: 4, marginBottom: 0, fontStyle: 'italic' }}>
                        Note: {u.availabilityNote}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No team assigned yet — ask an admin to set your team lead.</div>
        )}
        <div className="sub" style={{ marginTop: 10 }}>
          Team assignments (who reports to whom) are managed by an Admin from Teams Management.
          {canSeeNotes && ' Leave notes you see here are private to Admin and Team Leads — teammates never see them.'}
        </div>
        <div className="err">{err}</div>
      </div>
    </div>
  );
}
