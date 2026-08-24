import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext.jsx';

// Buckets a due date relative to "now" into the same groups the page
// renders as sections — kept as a pure function so it's easy to reason
// about (and test) independent of the component.
function bucketFor(dueDate, status) {
  if (status === 'done') return 'done';
  if (!dueDate) return 'none';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const due = new Date(dueDate);
  const startOfDue = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diffDays = Math.round((startOfDue - startOfToday) / 86400000);

  if (diffDays < 0) return 'overdue';
  if (diffDays === 0) return 'today';
  if (diffDays <= 7) return 'week';
  return 'later';
}

function dueLabel(dueDate, status) {
  if (!dueDate) return null;
  if (status === 'done') return null;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const due = new Date(dueDate);
  const startOfDue = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diffDays = Math.round((startOfDue - startOfToday) / 86400000);

  if (diffDays < 0) return `${Math.abs(diffDays)} day${Math.abs(diffDays) === 1 ? '' : 's'} overdue`;
  if (diffDays === 0) return 'Due today';
  if (diffDays === 1) return 'Due tomorrow';
  return `Due in ${diffDays} days`;
}

const SECTIONS = [
  { key: 'overdue', title: 'Overdue', empty: 'Nothing overdue.' },
  { key: 'today', title: 'Due today', empty: 'Nothing due today.' },
  { key: 'week', title: 'Due this week', empty: 'Nothing due in the next 7 days.' },
  { key: 'later', title: 'Later', empty: 'Nothing further out.' },
  { key: 'none', title: 'No deadline set', empty: 'Every open task has a deadline.' },
];

export default function Deadlines() {
  const { session } = useAuth();
  const canSeeAssignee = ['Admin', 'Manager'].includes(session.user?.role);

  const [tasks, setTasks] = useState(null);
  const [userMap, setUserMap] = useState({});
  const [includeDone, setIncludeDone] = useState(false);
  const [err, setErr] = useState('');

  const load = async () => {
    try {
      const data = await api('/tasks');
      setTasks(data);
    } catch (error) {
      setErr(error.message);
      setTasks([]);
    }
  };

  const loadUsers = async () => {
    if (!canSeeAssignee) return;
    try {
      const data = await api('/users');
      const map = {};
      data.forEach((u) => {
        map[u.id] = u.name;
      });
      setUserMap(map);
    } catch {
      /* names are a nice-to-have — task list still works without them */
    }
  };

  useEffect(() => {
    load();
    loadUsers();
  }, []);

  const grouped = useMemo(() => {
    if (!tasks) return null;
    const out = { overdue: [], today: [], week: [], later: [], none: [], done: [] };
    tasks.forEach((t) => {
      out[bucketFor(t.dueDate, t.status)].push(t);
    });
    Object.keys(out).forEach((k) => {
      out[k].sort((a, b) => {
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return new Date(a.dueDate) - new Date(b.dueDate);
      });
    });
    return out;
  }, [tasks]);

  const overdueCount = grouped?.overdue.length || 0;
  const todayCount = grouped?.today.length || 0;

  return (
    <div className="grid">
      <div className="card span-12">
        <h3>Deadlines</h3>
        <div className="sub">
          {canSeeAssignee ? "Every open task across the org, by when it's due" : "Your tasks, by when they're due"}
        </div>

        {(overdueCount > 0 || todayCount > 0) && tasks !== null && (
          <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
            {overdueCount > 0 && (
              <span
                className="pill urgent"
                style={{ fontSize: 12, padding: '5px 12px' }}
              >
                {overdueCount} overdue
              </span>
            )}
            {todayCount > 0 && (
              <span
                className="pill medium"
                style={{ fontSize: 12, padding: '5px 12px' }}
              >
                {todayCount} due today
              </span>
            )}
          </div>
        )}

        <label className="checkbox-row" style={{ marginBottom: 16 }}>
          <input type="checkbox" checked={includeDone} onChange={(e) => setIncludeDone(e.target.checked)} />
          Also show completed tasks
        </label>

        {tasks === null ? (
          <div className="empty">Loading…</div>
        ) : tasks.length === 0 ? (
          <div className="empty">No tasks yet.</div>
        ) : (
          <>
            {SECTIONS.map((section) => {
              const rows = grouped[section.key];
              if (!rows.length) return null;
              return (
                <div key={section.key} style={{ marginBottom: 22 }}>
                  <h4 style={{ fontSize: 13, margin: '0 0 8px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.3px' }}>
                    {section.title} · {rows.length}
                  </h4>
                  <table>
                    <thead>
                      <tr>
                        <th>Title</th>
                        {canSeeAssignee && <th>Assigned to</th>}
                        <th>Priority</th>
                        <th>Status</th>
                        <th>Deadline</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((t) => {
                        const id = t._id || t.id;
                        const label = dueLabel(t.dueDate, t.status);
                        return (
                          <tr key={id}>
                            <td>{t.title}</td>
                            {canSeeAssignee && <td>{t.assigneeId ? userMap[t.assigneeId] || '—' : 'Unassigned'}</td>}
                            <td><span className={`pill ${t.priority}`}>{t.priority}</span></td>
                            <td><span className={`pill ${t.status}`}>{t.status.replace('_', ' ')}</span></td>
                            <td>
                              {t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—'}
                              {label && (
                                <span
                                  style={{
                                    marginLeft: 8,
                                    fontSize: 11.5,
                                    color: section.key === 'overdue' ? 'var(--danger)' : 'var(--muted)',
                                  }}
                                >
                                  {label}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })}

            {includeDone && !!grouped.done.length && (
              <div style={{ marginBottom: 22 }}>
                <h4 style={{ fontSize: 13, margin: '0 0 8px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.3px' }}>
                  Completed · {grouped.done.length}
                </h4>
                <table>
                  <thead>
                    <tr>
                      <th>Title</th>
                      {canSeeAssignee && <th>Assigned to</th>}
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Deadline</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grouped.done.map((t) => {
                      const id = t._id || t.id;
                      return (
                        <tr key={id}>
                          <td>{t.title}</td>
                          {canSeeAssignee && <td>{t.assigneeId ? userMap[t.assigneeId] || '—' : 'Unassigned'}</td>}
                          <td><span className={`pill ${t.priority}`}>{t.priority}</span></td>
                          <td><span className={`pill ${t.status}`}>{t.status.replace('_', ' ')}</span></td>
                          <td>{t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        <div className="err">{err}</div>
      </div>
    </div>
  );
}
