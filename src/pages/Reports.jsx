import React, { useEffect, useState } from 'react';
import { api, apiDownload } from '../lib/api';
import { useAuth } from '../context/AuthContext.jsx';

const STATUS_LABELS = { todo: 'To do', in_progress: 'In progress', review: 'Review', done: 'Done' };
const STATUS_COLORS = { todo: '#8a94a6', in_progress: '#a45b0a', review: '#2f6fed', done: '#1c7c4d' };
const PRIORITY_LABELS = { low: 'Low', medium: 'Medium', high: 'High', urgent: 'Urgent' };
const PRIORITY_COLORS = { low: '#8a94a6', medium: '#a45b0a', high: '#b3261e', urgent: '#b3261e' };

// Minimal horizontal bar chart — no charting library in this app, and these
// are simple enough not to warrant pulling one in.
function BarBreakdown({ data, labels, colors, total }) {
  const entries = Object.entries(data).filter(([, count]) => count >= 0);
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {entries.map(([key, count]) => {
        const pct = total ? Math.round((count / total) * 100) : 0;
        return (
          <div key={key}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
              <span>{labels[key] || key}</span>
              <span className="sub" style={{ margin: 0 }}>{count}</span>
            </div>
            <div style={{ background: 'var(--surface-2, #eef1f6)', borderRadius: 6, height: 8, overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, background: colors[key] || '#8a94a6', height: '100%', borderRadius: 6 }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Simple 7-day trend as vertical bars — enough to see the shape of the week
// without a charting dependency.
function TrendChart({ points }) {
  const max = Math.max(1, ...points.map((p) => p.count));
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 110 }}>
      {points.map((p, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flex: 1 }}>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{p.count || ''}</div>
          <div
            style={{
              width: '100%',
              maxWidth: 26,
              height: `${Math.max(4, (p.count / max) * 70)}px`,
              background: 'var(--blue-600, #2f6fed)',
              borderRadius: 4,
            }}
          />
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{p.label}</div>
        </div>
      ))}
    </div>
  );
}

export default function Reports() {
  const { session } = useAuth();
  const role = session.user?.role;
  const [mis, setMis] = useState(null);
  const [err, setErr] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    api('/reports/mis').catch(() => null).then(setMis);
  }, []);

  const isTeamScoped = mis?.scope === 'team';

  const onDownload = async () => {
    setErr('');
    setDownloading(true);
    try {
      await apiDownload('/reports/export', 'opsai-report.csv');
    } catch (error) {
      setErr(error.message);
    } finally {
      setDownloading(false);
    }
  };

  const taskTotal = mis ? mis.tasksOpen + mis.tasksCompleted : 0;
  const approvalTotal = mis ? mis.approvalsPending + mis.approvalsApproved + (mis.approvalsRejected || 0) : 0;

  return (
    <div className="grid">
      <div className="card span-12">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h3>{role === 'Admin' ? 'Operations overview' : 'Team performance'}</h3>
            <div className="sub">
              {mis === null ? 'Loading…' : isTeamScoped ? 'Scoped to your direct reports' : 'Across the whole organization'}
            </div>
          </div>
          <button className="btn" disabled={!mis || downloading} onClick={onDownload}>
            {downloading ? 'Preparing…' : '⬇ Download report (CSV)'}
          </button>
        </div>
        <div className="err">{err}</div>
      </div>

      {mis && (
        <>
          <div className="card span-3"><h3>Open tasks</h3><div className="stat">{mis.tasksOpen}</div></div>
          <div className="card span-3"><h3>Completed</h3><div className="stat">{mis.tasksCompleted}</div></div>
          <div className="card span-3"><h3>Overdue</h3><div className="stat" style={{ color: mis.tasksOverdue ? 'var(--danger)' : undefined }}>{mis.tasksOverdue}</div></div>
          <div className="card span-3"><h3>Approvals pending</h3><div className="stat">{mis.approvalsPending}</div></div>

          <div className="card span-6">
            <h3>Completions — last 7 days</h3>
            <div className="sub">Tasks marked done, by day</div>
            <TrendChart points={mis.completionTrend || []} />
          </div>

          <div className="card span-3">
            <h3>Tasks by status</h3>
            <div className="sub">&nbsp;</div>
            <BarBreakdown data={mis.tasksByStatus} labels={STATUS_LABELS} colors={STATUS_COLORS} total={taskTotal} />
          </div>

          <div className="card span-3">
            <h3>Tasks by priority</h3>
            <div className="sub">&nbsp;</div>
            <BarBreakdown data={mis.tasksByPriority} labels={PRIORITY_LABELS} colors={PRIORITY_COLORS} total={taskTotal} />
          </div>

          <div className="card span-6">
            <h3>By team member</h3>
            <div className="sub">Open vs. completed tasks</div>
            {mis.byAssignee?.length ? (
              <table>
                <thead><tr><th>Name</th><th>Open</th><th>Completed</th></tr></thead>
                <tbody>
                  {mis.byAssignee.map((a) => (
                    <tr key={a.id}>
                      <td>{a.name}</td>
                      <td>{a.open}</td>
                      <td>{a.completed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty">No tasks assigned yet.</div>
            )}
          </div>

          <div className="card span-6">
            <h3>Approvals</h3>
            <div className="sub">&nbsp;</div>
            <BarBreakdown
              data={{ pending: mis.approvalsPending, approved: mis.approvalsApproved, rejected: mis.approvalsRejected || 0 }}
              labels={{ pending: 'Pending', approved: 'Approved', rejected: 'Rejected' }}
              colors={{ pending: '#a45b0a', approved: '#1c7c4d', rejected: '#b3261e' }}
              total={approvalTotal}
            />
          </div>
        </>
      )}
    </div>
  );
}
