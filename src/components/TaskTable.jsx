import React, { useState } from 'react';
import { api, apiUpload, FILES_BASE } from '../lib/api';
import { useAuth } from '../context/AuthContext.jsx';

export default function TaskTable({ tasks, onChanged }) {
  const { session } = useAuth();
  const myUserId = session.user?.id;
  const [openId, setOpenId] = useState(null);

  if (!tasks.length) {
    return <div className="empty">No tasks yet — create one from the Tasks tab.</div>;
  }

  return (
    <table>
      <thead>
        <tr><th>Title</th><th>Assigned to</th><th>Priority</th><th>Status</th><th>Due</th><th></th></tr>
      </thead>
      <tbody>
        {tasks.map((t) => {
          const id = t._id || t.id;
          const isOpen = openId === id;
          return (
            <React.Fragment key={id}>
              <tr>
                <td>{t.title}</td>
                <td>
                  {t.assignee ? (
                    <div style={{ display: 'grid' }}>
                      <span>{t.assignee.name}</span>
                      <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{t.assignee.email}</span>
                    </div>
                  ) : (
                    <span style={{ color: 'var(--muted)' }}>Unassigned</span>
                  )}
                </td>
                <td><span className={`pill ${t.priority}`}>{t.priority}</span></td>
                <td><span className={`pill ${t.status}`}>{t.status.replace('_', ' ')}</span></td>
                <td>{t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—'}</td>
                <td>
                  <button type="button" className="btn ghost" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setOpenId(isOpen ? null : id)}>
                    {isOpen ? 'Hide' : 'Details'}
                  </button>
                </td>
              </tr>
              {isOpen && (
                <tr>
                  <td colSpan={6}>
                    <TaskDetails task={t} isAssignee={String(t.assigneeId) === String(myUserId)} onChanged={onChanged} />
                  </td>
                </tr>
              )}
            </React.Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

function TaskDetails({ task, isAssignee, onChanged }) {
  const id = task._id || task.id;
  const [note, setNote] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const uploadAttachment = async () => {
    if (!file) return;
    setErr('');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      await apiUpload(`/tasks/${id}/attachments`, fd);
      setFile(null);
      onChanged?.();
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  };

  const startTask = async () => {
    setErr('');
    setBusy(true);
    try {
      await api(`/tasks/${id}`, { method: 'PATCH', body: { status: 'in_progress' } });
      onChanged?.();
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  };

  const markComplete = async () => {
    setErr('');
    setBusy(true);
    try {
      const fd = new FormData();
      if (note) fd.append('completionNote', note);
      if (file) fd.append('file', file);
      await apiUpload(`/tasks/${id}/complete`, fd);
      setNote('');
      setFile(null);
      onChanged?.();
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ padding: '10px 4px', display: 'grid', gap: 10 }}>
      <div>
        <div className="sub" style={{ marginBottom: 2 }}>Description</div>
        <div style={{ fontSize: 13.5 }}>{task.description || 'No description.'}</div>
      </div>

      {!!task.attachments?.length && (
        <div>
          <div className="sub" style={{ marginBottom: 2 }}>Attachments</div>
          <div style={{ display: 'grid', gap: 4 }}>
            {task.attachments.map((a) => (
              <a
                key={a.filename}
                href={`${FILES_BASE}${a.url}`}
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: 13 }}
              >
                📎 {a.originalName}
              </a>
            ))}
          </div>
        </div>
      )}

      {task.status === 'done' && task.completionNote && (
        <div>
          <div className="sub" style={{ marginBottom: 2 }}>Completion note</div>
          <div style={{ fontSize: 13.5 }}>{task.completionNote}</div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} style={{ maxWidth: 220 }} />
        <button type="button" className="btn ghost" style={{ padding: '4px 10px', fontSize: 12 }} disabled={!file || busy} onClick={uploadAttachment}>
          Attach file
        </button>
      </div>

      {isAssignee && task.status !== 'done' && (
        <div style={{ borderTop: '1px solid var(--border-strong)', paddingTop: 10, display: 'grid', gap: 8 }}>
          {task.status === 'todo' && (
            <div>
              <div className="sub" style={{ marginBottom: 6 }}>This task hasn't been started yet</div>
              <button type="button" className="btn ghost" style={{ padding: '5px 12px', fontSize: 12.5 }} disabled={busy} onClick={startTask}>
                {busy ? 'Starting…' : '▶ Start task'}
              </button>
            </div>
          )}
          <div className="sub">Mark this task complete</div>
          <textarea
            rows={2}
            placeholder="What did you do? (optional note the requester will see)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button type="button" className="btn" style={{ width: 'fit-content' }} disabled={busy} onClick={markComplete}>
            {busy ? 'Submitting…' : '✓ Mark complete'}
          </button>
        </div>
      )}

      <div className="err">{err}</div>
    </div>
  );
}
