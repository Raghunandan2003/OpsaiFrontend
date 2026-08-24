import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';

export default function TeamsManagement() {
  const [users, setUsers] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [err, setErr] = useState('');

  const load = async () => {
    const data = await api('/users').catch(() => []);
    setUsers(data);
  };

  useEffect(() => {
    load();
  }, []);

  const leads = useMemo(() => (users || []).filter((u) => u.role === 'Manager'), [users]);
  const nonLeads = useMemo(() => (users || []).filter((u) => u.role !== 'Manager'), [users]);

  const assign = async (id, managerId) => {
    setSavingId(id);
    setErr('');
    try {
      await api(`/users/${id}/manager`, { method: 'PATCH', body: { managerId: managerId || null } });
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="grid">
      {leads.map((lead) => {
        const reports = nonLeads.filter((u) => String(u.managerId) === String(lead.id));
        return (
          <div className="card span-6" key={lead.id}>
            <h3><Link to={`/profile/${lead.id}`}>{lead.name}</Link></h3>
            <div className="sub">Team lead · {reports.length} {reports.length === 1 ? 'report' : 'reports'}</div>
            {reports.length ? (
              <table>
                <thead><tr><th>Name</th><th>Role</th><th></th></tr></thead>
                <tbody>
                  {reports.map((u) => (
                    <tr key={u.id}>
                      <td><Link to={`/profile/${u.id}`}>{u.name}</Link></td>
                      <td>{u.role}</td>
                      <td>
                        <button className="btn ghost" disabled={savingId === u.id} onClick={() => assign(u.id, null)} style={{ padding: '4px 10px', fontSize: 12 }}>
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty">No one assigned to this team lead yet.</div>
            )}
          </div>
        );
      })}

      <div className="card span-12">
        <h3>Assign a team lead</h3>
        <div className="sub">Pick a team lead for each person — this is what powers their "My Team" view</div>
        {users === null ? (
          <div className="empty">Loading…</div>
        ) : (
          <table>
            <thead><tr><th>Name</th><th>Role</th><th>Team lead</th></tr></thead>
            <tbody>
              {nonLeads.filter((u) => u.role !== 'Admin').map((u) => (
                <tr key={u.id}>
                  <td><Link to={`/profile/${u.id}`}>{u.name}</Link></td>
                  <td>{u.role}</td>
                  <td>
                    <select
                      value={u.managerId || ''}
                      disabled={savingId === u.id}
                      onChange={(e) => assign(u.id, e.target.value)}
                      style={{ width: 180 }}
                    >
                      <option value="">— none —</option>
                      {leads.map((l) => (
                        <option key={l.id} value={l.id}>{l.name}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="err">{err}</div>
      </div>
    </div>
  );
}
