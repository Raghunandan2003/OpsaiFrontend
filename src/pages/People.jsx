import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';

// HR's org-wide roster — every employee, read-only (no invite/role/status
// controls; that's Employee Management, Admin-only). Position is the app
// role, Team is profile.department, Manager is who they report to — the
// same three things Teams Management/MyTeam derive from, just laid out flat
// so HR can see the whole org at a glance instead of one team-lead's roster
// at a time.
export default function People() {
  const [users, setUsers] = useState(null);
  const [err, setErr] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    api('/users')
      .then(setUsers)
      .catch((error) => setErr(error.message));
  }, []);

  // managerId -> name, built from the same list so a second request isn't
  // needed just to resolve "who do they report to" into something readable.
  const managerNameById = useMemo(() => {
    const map = {};
    (users || []).forEach((u) => {
      map[u.id] = u.name;
    });
    return map;
  }, [users]);

  const filtered = useMemo(() => {
    if (!users) return null;
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      [u.name, u.email, u.role, u.department].some((field) => field?.toLowerCase().includes(q))
    );
  }, [users, query]);

  return (
    <div className="grid">
      <div className="card span-12">
        <h3>People</h3>
        <div className="sub">Everyone in the org — position, team, and who they report to</div>
        <input
          placeholder="Search by name, email, position, or team…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 320, marginBottom: 14 }}
        />
        {filtered === null ? (
          <div className="empty">Loading…</div>
        ) : filtered.length ? (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Position</th>
                <th>Team</th>
                <th>Manager</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id}>
                  <td><Link to={`/profile/${u.id}`}>{u.name}</Link></td>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>{u.department || '—'}</td>
                  <td>{u.managerId ? managerNameById[u.managerId] || '—' : '—'}</td>
                  <td><span className={`pill ${u.status === 'active' ? 'done' : 'todo'}`}>{u.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No matching people.</div>
        )}
        <div className="err">{err}</div>
      </div>
    </div>
  );
}
