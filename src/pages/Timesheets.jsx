import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext.jsx';

export default function Timesheets() {
  const { session } = useAuth();
  const canApprove = ['Admin', 'Manager'].includes(session.user?.role);
  const [entries, setEntries] = useState(null);
  const [date, setDate] = useState('');
  const [hours, setHours] = useState('');
  const [err, setErr] = useState('');
  const [actingId, setActingId] = useState(null);

  const load = async () => {
    const data = await api('/timesheets').catch(() => []);
    setEntries(data);
  };

  useEffect(() => {
    load();
  }, []);

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await api('/timesheets', { method: 'POST', body: { date, hours: Number(hours) } });
      setDate('');
      setHours('');
      await load();
    } catch (error) {
      setErr(error.message);
    }
  };

  const act = async (id, decision) => {
    setActingId(id);
    try {
      await api(`/timesheets/${id}/approve`, { method: 'POST', body: { decision } });
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="grid">
      <div className="card span-8">
        <h3>Timesheet entries</h3>
        <div className="sub">{canApprove ? 'Everyone in your scope' : 'Your submitted hours'}</div>
        {entries === null ? (
          <div className="empty">Loading…</div>
        ) : entries.length ? (
          <table>
            <thead>
              <tr>
                <th>Person</th><th>Date</th><th>Hours</th><th>Status</th>{canApprove && <th></th>}
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id}>
                  <td>{e.user_name || '—'}</td>
                  <td>{new Date(e.date).toLocaleDateString()}</td>
                  <td>{e.hours}</td>
                  <td><span className={`pill ${e.status === 'approved' ? 'done' : e.status === 'rejected' ? 'urgent' : 'in_progress'}`}>{e.status}</span></td>
                  {canApprove && (
                    <td>
                      {e.status === 'submitted' ? (
                        <div className="row" style={{ gap: 6 }}>
                          <button className="btn ghost" disabled={actingId === e.id} onClick={() => act(e.id, 'approved')} style={{ padding: '4px 10px', fontSize: 12 }}>Approve</button>
                          <button className="btn ghost" disabled={actingId === e.id} onClick={() => act(e.id, 'rejected')} style={{ padding: '4px 10px', fontSize: 12 }}>Reject</button>
                        </div>
                      ) : null}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No timesheet entries yet.</div>
        )}
      </div>
      <div className="card span-4">
        <h3>Log hours</h3>
        <div className="sub">Submit a day's hours for approval</div>
        <form onSubmit={onSubmit}>
          <label>Date</label>
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          <label>Hours</label>
          <input type="number" min="0.5" max="24" step="0.5" required value={hours} onChange={(e) => setHours(e.target.value)} />
          <button className="btn" style={{ marginTop: 14, width: '100%' }}>Submit hours</button>
          <div className="err">{err}</div>
        </form>
      </div>
    </div>
  );
}
