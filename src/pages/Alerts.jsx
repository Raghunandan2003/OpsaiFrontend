import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';

export default function Alerts() {
  const [alerts, setAlerts] = useState(null);
  const [err, setErr] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  // A fresh alert that landed while this page is open — shown as a banner
  // right away, same pattern as the Tasks page's live notice, instead of
  // only being visible once you notice a new row appear in the table.
  const [notice, setNotice] = useState(null);

  const load = async () => {
    const data = await api('/alerts').catch(() => []);
    setAlerts(data);
  };

  useEffect(() => {
    load();
  }, []);

  // Live: any alert created for me while I'm already looking at this page
  // (task assigned, meeting cancelled, etc.) — pull the fresh list right
  // away and surface a banner so a new row landing above the fold isn't
  // easy to miss.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onAlert = (alert) => {
      setNotice(alert?.message || 'You have a new alert.');
      load();
    };
    socket.on('alert:new', onAlert);
    return () => socket.off('alert:new', onAlert);
  }, []);

  const markRead = async (id) => {
    setErr('');
    try {
      await api(`/alerts/${id}/read`, { method: 'POST' });
      await load();
      window.dispatchEvent(new CustomEvent('opsai:alerts-changed'));
    } catch (error) {
      setErr(error.message);
    }
  };

  const markAllRead = async () => {
    setErr('');
    setMarkingAll(true);
    try {
      await api('/alerts/read-all', { method: 'POST' });
      await load();
      window.dispatchEvent(new CustomEvent('opsai:alerts-changed'));
    } catch (error) {
      setErr(error.message);
    } finally {
      setMarkingAll(false);
    }
  };

  const hasUnread = (alerts || []).some((a) => !a.isRead);

  return (
    <div className="grid">
      <div className="card span-12">
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h3>Alerts</h3>
            <div className="sub">SLA breaches, assignments, anomalies</div>
          </div>
          {hasUnread && (
            <button type="button" className="btn ghost" onClick={markAllRead} disabled={markingAll}>
              {markingAll ? 'Marking…' : 'Mark all read'}
            </button>
          )}
        </div>
        {notice && (
          <div
            style={{
              background: 'var(--accent-bg, #eef2ff)',
              color: 'var(--accent, #4f46e5)',
              fontSize: 13,
              padding: '8px 12px',
              borderRadius: 8,
              marginTop: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <span>🔔 {notice}</span>
            <button type="button" className="link-btn" onClick={() => setNotice(null)}>Dismiss</button>
          </div>
        )}
        {err && <div className="err" style={{ marginTop: 10 }}>{err}</div>}
        {alerts === null ? (
          <div className="empty">Loading…</div>
        ) : alerts.length ? (
          <table>
            <thead><tr><th>Type</th><th>Message</th><th>Severity</th><th></th></tr></thead>
            <tbody>
              {alerts.map((a) => (
                <tr key={a._id}>
                  <td>{a.type}</td>
                  <td>{a.message || ''}</td>
                  <td><span className={`pill ${a.severity === 'high' ? 'urgent' : 'medium'}`}>{a.severity}</span></td>
                  <td>{!a.isRead && <button className="btn ghost" onClick={() => markRead(a._id)}>Mark read</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No alerts yet.</div>
        )}
      </div>
    </div>
  );
}
