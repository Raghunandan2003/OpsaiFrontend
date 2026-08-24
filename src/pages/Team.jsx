import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext.jsx';

const ROLES = ['Admin', 'Manager', 'HR', 'Employee', 'Client', 'Vendor'];

export default function Team() {
  const { session } = useAuth();
  const myId = session.user?.id;
  const [users, setUsers] = useState(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Employee');
  const [designation, setDesignation] = useState('');
  const [err, setErr] = useState('');
  const [savingId, setSavingId] = useState(null);
  // Local text while someone's mid-edit on a row's designation field, keyed
  // by user id — lets the input stay controlled/responsive without saving
  // on every keystroke. Cleared once the save lands and `load()` refreshes
  // `users` with the new value.
  const [designationDrafts, setDesignationDrafts] = useState({});

  const load = async () => {
    const data = await api('/users').catch(() => []);
    setUsers(data);
  };

  useEffect(() => {
    load();
  }, []);

  const onInvite = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await api('/users/invite', { method: 'POST', body: { name, email, role, designation: designation.trim() || null } });
      setName('');
      setEmail('');
      setRole('Employee');
      setDesignation('');
      await load();
    } catch (error) {
      setErr(error.message);
    }
  };

  const changeRole = async (id, newRole) => {
    setSavingId(id);
    try {
      await api(`/users/${id}/role`, { method: 'PATCH', body: { role: newRole } });
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSavingId(null);
    }
  };

  // Saves an edited job title. Called on blur / Enter rather than per
  // keystroke (see designationDrafts above). No-ops if the value didn't
  // actually change, so tabbing through the column without editing anything
  // doesn't fire a request per row.
  const saveDesignation = async (u) => {
    const draft = designationDrafts[u.id];
    if (draft === undefined) return;
    const next = draft.trim() || null;
    if (next === (u.designation || null)) {
      setDesignationDrafts((d) => {
        const { [u.id]: _omit, ...rest } = d;
        return rest;
      });
      return;
    }
    setSavingId(u.id);
    try {
      await api(`/users/${u.id}/designation`, { method: 'PATCH', body: { designation: next } });
      setDesignationDrafts((d) => {
        const { [u.id]: _omit, ...rest } = d;
        return rest;
      });
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSavingId(null);
    }
  };

  // Offboard (or reinstate) someone who has left — blocks their login but
  // keeps their tasks/timesheets/history intact. Reactivating also emails
  // them a fresh login link.
  const setStatus = async (id, status) => {
    setSavingId(id);
    setErr('');
    try {
      const result = await api(`/users/${id}/status`, { method: 'PATCH', body: { status } });
      if (status === 'active' && result?.emailSent === false) {
        setErr('Reactivated, but the login-link email failed to send — try again from the invite flow if needed.');
      }
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSavingId(null);
    }
  };

  // Permanent delete — only allowed once a user is already disabled.
  // Their tasks/timesheets/messages stay in place; just the account itself
  // is removed, so double-check with the admin since this can't be undone.
  const deleteUser = async (u) => {
    if (!window.confirm(`Permanently delete ${u.name}? This cannot be undone — their account record will be gone for good (their tasks/timesheets/messages stay).`)) {
      return;
    }
    setSavingId(u.id);
    setErr('');
    try {
      await api(`/users/${u.id}`, { method: 'DELETE' });
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="grid">
      <div className="card span-8">
        <h3>Team members</h3>
        <div className="sub">Change a role and it applies immediately — needs the role.manage permission</div>
        {users === null ? (
          <div className="empty">Loading…</div>
        ) : users.length ? (
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Role</th><th>Designation</th><th></th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><Link to={`/profile/${u.id}`}>{u.name}</Link></td>
                  <td>{u.email}</td>
                  <td><span className={`pill ${u.status === 'active' ? 'done' : 'todo'}`}>{u.status}</span></td>
                  <td>
                    <select
                      value={u.role || ''}
                      disabled={savingId === u.id}
                      onChange={(e) => changeRole(u.id, e.target.value)}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      type="text"
                      placeholder="e.g. Software Engineer"
                      value={designationDrafts[u.id] ?? u.designation ?? ''}
                      disabled={savingId === u.id}
                      onChange={(e) => setDesignationDrafts((d) => ({ ...d, [u.id]: e.target.value }))}
                      onBlur={() => saveDesignation(u)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur();
                      }}
                      style={{ width: '100%', minWidth: 140 }}
                    />
                  </td>
                  <td>
                    {String(u.id) === String(myId) ? null : u.status === 'disabled' ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          className="btn ghost"
                          disabled={savingId === u.id}
                          onClick={() => setStatus(u.id, 'active')}
                          style={{ padding: '4px 10px', fontSize: 12 }}
                        >
                          Reactivate
                        </button>
                        <button
                          className="btn ghost"
                          disabled={savingId === u.id}
                          onClick={() => deleteUser(u)}
                          style={{ padding: '4px 10px', fontSize: 12, color: '#c0392b' }}
                        >
                          Delete
                        </button>
                      </div>
                    ) : (
                      <button
                        className="btn ghost"
                        disabled={savingId === u.id}
                        onClick={() => setStatus(u.id, 'disabled')}
                        style={{ padding: '4px 10px', fontSize: 12 }}
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No team members yet.</div>
        )}
        <div className="err">{err}</div>
      </div>

      <div className="card span-4">
        <h3>Invite a teammate</h3>
        <div className="sub">Creates an account with an "invited" status — needs the user.invite permission</div>
        <form onSubmit={onInvite}>
          <label>Name</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} />
          <label>Work email</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label>Role</label>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <label>Designation (optional)</label>
          <input
            type="text"
            placeholder="e.g. Software Engineer"
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
          />
          <button className="btn" style={{ marginTop: 14, width: '100%' }}>Send invite</button>
          <div className="err">{err}</div>
        </form>
      </div>
    </div>
  );
}
