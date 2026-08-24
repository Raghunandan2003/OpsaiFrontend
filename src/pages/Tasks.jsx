import React, { useEffect, useState } from 'react';
import { api, apiUpload } from '../lib/api';
import { useAuth } from '../context/AuthContext.jsx';
import { getSocket } from '../lib/socket';
import TaskTable from '../components/TaskTable.jsx';

export default function Tasks() {
  const { session } = useAuth();
  const canAssign = ['Admin', 'Manager'].includes(session.user?.role);

  const [tasks, setTasks] = useState(null);
  const [assignees, setAssignees] = useState([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const [generating, setGenerating] = useState(false);
  // Set once the backend (or the pre-check below) says the picked assignee
  // already has an active task — surfaces a warning + "assign anyway" opt-in
  // instead of silently overloading them.
  const [conflict, setConflict] = useState(null);
  const [forceAssign, setForceAssign] = useState(false);
  // A task assigned to me while I'm sitting on this page — shown as a
  // banner right away instead of only bumping the Alerts nav badge, since
  // that's easy to miss if you're already looking at your task list.
  const [notice, setNotice] = useState(null);
  // How many unread task_assigned alerts I have — drives the "Mark all
  // read" button below, same underlying alerts the Alerts page shows.
  const [unreadTaskAlerts, setUnreadTaskAlerts] = useState(0);
  const [markingAll, setMarkingAll] = useState(false);

  const loadTasks = async () => {
    const data = await api('/tasks').catch(() => []);
    setTasks(data);
  };

  const loadUnreadTaskAlerts = async () => {
    try {
      const data = await api('/alerts/unread-count?type=task_assigned');
      setUnreadTaskAlerts(data.unread || 0);
    } catch {
      /* ignore — non-critical */
    }
  };

  const loadAssignees = async () => {
    if (!canAssign) return;
    const path = session.user?.role === 'Admin' ? '/users' : '/users/my-team';
    const data = await api(path).catch(() => []);
    setAssignees(data);
  };

  useEffect(() => {
    loadTasks();
    loadAssignees();
    loadUnreadTaskAlerts();
  }, []);

  // Live: a new/reassigned task lands on my plate while I'm on this page.
  // Pull the fresh task list right away and surface a banner so it's not
  // easy to miss, on top of the Alerts nav badge bumping in the background.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onAlert = (alert) => {
      if (alert?.type !== 'task_assigned') return;
      setNotice(alert.message || 'You were assigned a new task.');
      loadTasks();
      loadUnreadTaskAlerts();
    };
    socket.on('alert:new', onAlert);
    return () => socket.off('alert:new', onAlert);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onAssigneeChange = (value) => {
    setAssigneeId(value);
    setConflict(null);
    setForceAssign(false);
  };

  const selectedAssignee = assignees.find((u) => String(u.id) === String(assigneeId));
  const assigneeLooksBusy = selectedAssignee?.availability === 'occupied';

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const created = await api('/tasks', {
        method: 'POST',
        body: {
          title,
          description: description || undefined,
          priority,
          dueDate: dueDate || undefined,
          assigneeId: assigneeId || undefined,
          force: forceAssign || undefined,
        },
      });
      if (file) {
        const fd = new FormData();
        fd.append('file', file);
        await apiUpload(`/tasks/${created._id || created.id}/attachments`, fd).catch(
          // Task itself was created fine — surface the attachment failure
          // separately so it doesn't look like the whole submit failed.
          (uploadErr) => setErr(`Task created, but the file didn't attach: ${uploadErr.message}`)
        );
      }
      setTitle('');
      setDescription('');
      setPriority('medium');
      setDueDate('');
      setAssigneeId('');
      setFile(null);
      setConflict(null);
      setForceAssign(false);
      await loadTasks();
      await loadAssignees(); // availability may have just changed
    } catch (error) {
      if (error.status === 409 && error.data?.occupied) {
        setConflict(error.data.activeTask);
        setErr(error.message);
      } else {
        setErr(error.message);
      }
    }
  };

  // Clears every unread task-assignment alert in one go — same underlying
  // alerts the Alerts page lists, just scoped to task_assigned here so
  // marking them read from Tasks doesn't touch unrelated alert types.
  const markAllTaskAlertsRead = async () => {
    setMarkingAll(true);
    try {
      await api('/alerts/read-all?type=task_assigned', { method: 'POST' });
      setUnreadTaskAlerts(0);
      setNotice(null);
      window.dispatchEvent(new CustomEvent('opsai:alerts-changed'));
    } catch (error) {
      setErr(error.message);
    } finally {
      setMarkingAll(false);
    }
  };

  const onGenerateDescription = async () => {
    if (!title.trim()) {
      setErr('Enter a task title first, then generate a description from it.');
      return;
    }
    setErr('');
    setGenerating(true);
    try {
      const { description: generated } = await api('/tasks/ai-describe', {
        method: 'POST',
        body: { title, notes: description || undefined },
      });
      setDescription(generated);
    } catch (error) {
      setErr(error.message);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="grid">
      <div className={canAssign ? 'card span-8' : 'card span-12'}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h3>All tasks</h3>
            <div className="sub">Filtered to what you can see</div>
          </div>
          {unreadTaskAlerts > 0 && (
            <button type="button" className="btn ghost" onClick={markAllTaskAlertsRead} disabled={markingAll}>
              {markingAll ? 'Marking…' : `Mark all read (${unreadTaskAlerts})`}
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
        {tasks === null ? <div className="empty">Loading…</div> : <TaskTable tasks={tasks} onChanged={loadTasks} />}
      </div>
      {canAssign && (
        <div className="card span-4">
          <h3>New task</h3>
          <div className="sub">Assign it to someone on your team, with a deadline</div>
          <form onSubmit={onSubmit}>
            <label>Title</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} />
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>Description</span>
              <button
                type="button"
                className="btn ghost"
                style={{ padding: '4px 10px', fontSize: 12 }}
                onClick={onGenerateDescription}
                disabled={generating}
              >
                {generating ? 'Writing…' : '✨ Write with AI'}
              </button>
            </label>
            <textarea
              rows={4}
              placeholder="What needs to be done — or just add a title above and click Write with AI"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <label>Assign to</label>
            <select value={assigneeId} onChange={(e) => onAssigneeChange(e.target.value)}>
              <option value="">— unassigned —</option>
              {assignees.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}{u.email ? ` (${u.email})` : ''}{u.availability === 'occupied' ? ' — occupied' : u.availability === 'leave' ? ' — on leave' : u.availability === 'meeting' ? ' — in a meeting' : ''}
                </option>
              ))}
            </select>
            {selectedAssignee && (
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                {selectedAssignee.name}{selectedAssignee.email ? ` · ${selectedAssignee.email}` : ''}
              </div>
            )}
            {(assigneeLooksBusy || conflict) && (
              <div
                style={{
                  background: 'var(--warning-bg)',
                  color: 'var(--warning)',
                  fontSize: 12.5,
                  padding: '8px 10px',
                  borderRadius: 8,
                  marginTop: 6,
                  display: 'grid',
                  gap: 6,
                }}
              >
                <span>
                  {conflict
                    ? `${selectedAssignee?.name || 'This person'} is already working on "${conflict.title}".`
                    : `${selectedAssignee?.name} is marked occupied with another task.`}
                </span>
                <label className="checkbox-row">
                  <input type="checkbox" checked={forceAssign} onChange={(e) => setForceAssign(e.target.checked)} />
                  Assign anyway
                </label>
              </div>
            )}
            <label>Priority</label>
            <select value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <label>Deadline</label>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            <label>Attach a document (optional)</label>
            <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            <button className="btn" style={{ marginTop: 14, width: '100%' }}>Create task</button>
            <div className="err">{err}</div>
          </form>
        </div>
      )}
    </div>
  );
}
