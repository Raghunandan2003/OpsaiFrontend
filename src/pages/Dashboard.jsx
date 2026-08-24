import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import TaskTable from '../components/TaskTable.jsx';

export default function Dashboard() {
  const [mis, setMis] = useState(null);
  const [tasks, setTasks] = useState(null);
  const [alerts, setAlerts] = useState(null);

  useEffect(() => {
    Promise.all([
      api('/reports/mis').catch(() => ({})),
      api('/tasks').catch(() => []),
      api('/alerts?unread=true').catch(() => []),
    ]).then(([misData, taskData, alertData]) => {
      setMis(misData);
      setTasks(taskData);
      setAlerts(alertData);
    });
  }, []);

  const loading = mis === null;

  return (
    <div className="grid">
      {loading ? (
        <div className="empty">Loading…</div>
      ) : (
        <>
          <div className="card span-4"><h3>Open tasks</h3><div className="sub">Across all your projects</div><div className="stat">{mis.tasksOpen ?? '—'}</div></div>
          <div className="card span-4"><h3>Completed</h3><div className="sub">All-time</div><div className="stat">{mis.tasksCompleted ?? '—'}</div></div>
          <div className="card span-4"><h3>Approvals pending</h3><div className="sub">Waiting in the chain</div><div className="stat">{mis.approvalsPending ?? '—'}</div></div>
          <div className="card span-8">
            <h3>Recent tasks</h3><div className="sub">Newest first</div>
            <TaskTable tasks={(tasks || []).slice(0, 6)} />
          </div>
          <div className="card span-4">
            <h3>Unread alerts</h3><div className="sub">{(alerts || []).length} waiting</div>
            {alerts && alerts.length ? (
              alerts.slice(0, 6).map((a) => (
                <div key={a._id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: 12.5 }}>
                  {a.message || a.type}
                </div>
              ))
            ) : (
              <div className="empty">Nothing unread. Clean board.</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
