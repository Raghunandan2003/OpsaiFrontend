import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, apiUpload, FILES_BASE } from '../lib/api';

// Client-only view (see AppShell's ROLE_VIEWS.Client). Shows the project(s)
// tied to this client (GET /projects auto-scopes to Project.clientId ===
// me — see tasks.routes.js), how many people are actually staffed on each
// vs. what's been asked for, and a form to raise a new requirement — which
// by default goes to the project's manager first, then an Admin, or
// straight to just one of them if picked via the "Send to" field (see
// approvals.routes.js's resource_request branch). Meetings/calendar for
// discussing any of this live on the Meetings/Calendar nav items, same as
// every other role — this page just links out to Approvals for full
// history.
export default function MyProjects() {
  const [projects, setProjects] = useState(null);
  const [requests, setRequests] = useState(null);
  const [taskRequests, setTaskRequests] = useState(null);
  const [projectId, setProjectId] = useState('');
  const [peopleNeeded, setPeopleNeeded] = useState('');
  const [note, setNote] = useState('');
  // 'chain' (default) goes to the project's manager first, then Admin;
  // 'manager'/'admin' skip straight to just that one approver instead —
  // see approvals.routes.js's resource_request branch.
  const [target, setTarget] = useState('chain');
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');

  // Separate state for the "send a task to your manager" form below —
  // deliberately a different, simpler flow than the requirement request
  // above: single-step (manager only, no Admin), see approvals.routes.js's
  // `type === 'task' && req.roleName === 'Client'` branch.
  const [taskProjectId, setTaskProjectId] = useState('');
  const [taskNote, setTaskNote] = useState('');
  const [taskFile, setTaskFile] = useState(null);
  const [taskErr, setTaskErr] = useState('');
  const [taskSubmitting, setTaskSubmitting] = useState(false);
  const [taskNotice, setTaskNotice] = useState('');

  const load = async () => {
    const [p, r] = await Promise.all([
      api('/projects').catch(() => []),
      api('/approvals/mine').catch(() => []),
    ]);
    setProjects(p);
    setRequests(r.filter((x) => x.type === 'resource_request'));
    setTaskRequests(r.filter((x) => x.type === 'task' && x.resourceDetails));
    if (p.length && !projectId) setProjectId(String(p[0].id || p[0]._id));
    if (p.length && !taskProjectId) setTaskProjectId(String(p[0].id || p[0]._id));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setNotice('');
    if (!projectId) {
      setErr('Pick which project this is for.');
      return;
    }
    if (!note.trim() && !peopleNeeded) {
      setErr('Say what you need — a note, a headcount, or both.');
      return;
    }
    setSubmitting(true);
    try {
      if (file) {
        // Multipart when a file is attached — the backend reconstructs
        // resourceDetails from these flat fields (see
        // approvals.routes.js#maybeParseApprovalUpload).
        const formData = new FormData();
        formData.append('type', 'resource_request');
        formData.append('projectId', projectId);
        if (note.trim()) formData.append('note', note.trim());
        if (peopleNeeded) formData.append('peopleNeeded', peopleNeeded);
        formData.append('target', target);
        formData.append('file', file);
        await apiUpload('/approvals', formData);
      } else {
        await api('/approvals', {
          method: 'POST',
          body: {
            type: 'resource_request',
            note: note.trim() || undefined,
            resourceDetails: {
              projectId,
              peopleNeeded: peopleNeeded ? Number(peopleNeeded) : undefined,
              target,
            },
          },
        });
      }
      setNote('');
      setPeopleNeeded('');
      setFile(null);
      setNotice(
        target === 'manager'
          ? 'Sent — it goes straight to your project manager only.'
          : target === 'admin'
          ? 'Sent — it goes straight to an Admin only.'
          : 'Sent — it goes to your project manager first, then an Admin for final sign-off.'
      );
      setTarget('chain');
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const submitTask = async (e) => {
    e.preventDefault();
    setTaskErr('');
    setTaskNotice('');
    if (!taskProjectId) {
      setTaskErr('Pick which project this task is for.');
      return;
    }
    if (!taskNote.trim()) {
      setTaskErr('Describe what you need looked at.');
      return;
    }
    setTaskSubmitting(true);
    try {
      if (taskFile) {
        const formData = new FormData();
        formData.append('type', 'task');
        formData.append('projectId', taskProjectId);
        formData.append('note', taskNote.trim());
        formData.append('file', taskFile);
        await apiUpload('/approvals', formData);
      } else {
        await api('/approvals', {
          method: 'POST',
          body: {
            type: 'task',
            note: taskNote.trim(),
            resourceDetails: { projectId: taskProjectId },
          },
        });
      }
      setTaskNote('');
      setTaskFile(null);
      setTaskNotice('Sent directly to your project manager.');
      await load();
    } catch (error) {
      setTaskErr(error.message);
    } finally {
      setTaskSubmitting(false);
    }
  };

  return (
    <div className="grid">
      <div className="card span-12">
        <h3>My projects</h3>
        <div className="sub">Projects assigned to you, and how they're staffed right now.</div>
        {projects === null ? (
          <div className="empty">Loading…</div>
        ) : projects.length ? (
          <table style={{ marginTop: 10 }}>
            <thead><tr><th>Project</th><th>Status</th><th>Team now</th><th>People required</th></tr></thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id || p._id}>
                  <td>{p.name}</td>
                  <td><span className="pill done">{p.status}</span></td>
                  <td>
                    {p.teamSize ?? '—'}
                    {p.teamMembers?.length > 0 && (
                      <div className="sub" style={{ marginTop: 2, fontSize: 11.5 }}>
                        {p.teamMembers.map((m) => m.name).join(', ')}
                      </div>
                    )}
                  </td>
                  <td>{p.peopleRequired ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty" style={{ marginTop: 10 }}>
            No project assigned to you yet — check with your Admin or HR contact.
          </div>
        )}
      </div>

      {!!projects?.length && (
        <div className="card span-4">
          <h3>Need more people, or something else?</h3>
          <div className="sub">
            {target === 'manager'
              ? 'Goes straight to your project manager only.'
              : target === 'admin'
              ? 'Goes straight to an Admin only.'
              : "Goes to your project's manager first, then an Admin — same as any other approval."}
          </div>
          <form onSubmit={submit}>
            {projects.length > 1 && (
              <>
                <label>Project</label>
                <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                  {projects.map((p) => (
                    <option key={p.id || p._id} value={p.id || p._id}>{p.name}</option>
                  ))}
                </select>
              </>
            )}
            <label>Additional people needed (optional)</label>
            <input
              type="number"
              min="1"
              step="1"
              value={peopleNeeded}
              onChange={(e) => setPeopleNeeded(e.target.value)}
              placeholder="e.g. 2"
            />
            <label>Note</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What do you need, and why?"
            />
            <label>Send to</label>
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="chain">Manager, then Admin (recommended)</option>
              <option value="manager">Manager only</option>
              <option value="admin">Admin only</option>
            </select>
            <label>Attach a file (optional)</label>
            <input
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            {file && (
              <div className="sub" style={{ marginTop: 4, fontSize: 12 }}>
                {file.name} <button type="button" className="link-btn" onClick={() => setFile(null)} style={{ marginLeft: 6 }}>Remove</button>
              </div>
            )}
            <button className="btn" style={{ marginTop: 14, width: '100%' }} disabled={submitting}>
              {submitting ? <span className="btn-spinner" /> : 'Send request'}
            </button>
            {notice && <div className="sub" style={{ marginTop: 10, color: 'var(--accent, #4f46e5)' }}>{notice}</div>}
            <div className="err">{err}</div>
          </form>
        </div>
      )}

      {!!projects?.length && (
        <div className="card span-4">
          <h3>Send a task to your manager</h3>
          <div className="sub">
            Goes straight to your project's manager only — no Admin approval needed for this one.
          </div>
          <form onSubmit={submitTask}>
            {projects.length > 1 && (
              <>
                <label>Project</label>
                <select value={taskProjectId} onChange={(e) => setTaskProjectId(e.target.value)}>
                  {projects.map((p) => (
                    <option key={p.id || p._id} value={p.id || p._id}>{p.name}</option>
                  ))}
                </select>
              </>
            )}
            <label>What do you need done?</label>
            <input
              value={taskNote}
              onChange={(e) => setTaskNote(e.target.value)}
              placeholder="e.g. Update the homepage banner"
            />
            <label>Attach a file (optional)</label>
            <input
              type="file"
              onChange={(e) => setTaskFile(e.target.files?.[0] || null)}
            />
            {taskFile && (
              <div className="sub" style={{ marginTop: 4, fontSize: 12 }}>
                {taskFile.name} <button type="button" className="link-btn" onClick={() => setTaskFile(null)} style={{ marginLeft: 6 }}>Remove</button>
              </div>
            )}
            <button className="btn" style={{ marginTop: 14, width: '100%' }} disabled={taskSubmitting}>
              {taskSubmitting ? <span className="btn-spinner" /> : 'Send to manager'}
            </button>
            {taskNotice && <div className="sub" style={{ marginTop: 10, color: 'var(--accent, #4f46e5)' }}>{taskNotice}</div>}
            <div className="err">{taskErr}</div>
          </form>
        </div>
      )}

      {!!projects?.length && (
        <div className="card span-4">
          <h3>My tasks sent to manager</h3>
          <div className="sub">
            Full history (including other approval types) is on the{' '}
            <Link to="/approvals">Approvals</Link> page.
          </div>
          {taskRequests === null ? (
            <div className="empty">Loading…</div>
          ) : taskRequests.length ? (
            <table style={{ marginTop: 10 }}>
              <thead><tr><th>Details</th><th>Status</th></tr></thead>
              <tbody>
                {taskRequests.map((r) => (
                  <tr key={r.id}>
                    <td style={{ maxWidth: 220 }}>
                      {r.note || ''}
                      {r.resourceDetails?.fileUrl && (
                        <div style={{ marginTop: 3 }}>
                          <a href={`${FILES_BASE}${r.resourceDetails.fileUrl}`} target="_blank" rel="noreferrer">
                            📎 {r.resourceDetails.fileName || 'Attachment'}
                          </a>
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`pill ${r.status === 'approved' ? 'done' : r.status === 'rejected' ? 'urgent' : 'todo'}`}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty" style={{ marginTop: 10 }}>You haven't sent any tasks yet.</div>
          )}
        </div>
      )}

      {!!projects?.length && (
        <div className="card span-8">
          <h3>My requirement requests</h3>
          <div className="sub">
            Full history (including other approval types) is on the{' '}
            <Link to="/approvals">Approvals</Link> page.
          </div>
          {requests === null ? (
            <div className="empty">Loading…</div>
          ) : requests.length ? (
            <table style={{ marginTop: 10 }}>
              <thead><tr><th>Project</th><th>Details</th><th>Sent to</th><th>Requested</th><th>Status</th></tr></thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td>{r.resourceDetails?.projectName || '—'}</td>
                    <td style={{ maxWidth: 260 }}>
                      {r.resourceDetails?.peopleNeeded != null && <b>{r.resourceDetails.peopleNeeded} people</b>}
                      {r.resourceDetails?.peopleNeeded != null && r.note ? ' — ' : ''}
                      {r.note || ''}
                      {r.resourceDetails?.fileUrl && (
                        <div style={{ marginTop: 3 }}>
                          <a href={`${FILES_BASE}${r.resourceDetails.fileUrl}`} target="_blank" rel="noreferrer">
                            📎 {r.resourceDetails.fileName || 'Attachment'}
                          </a>
                        </div>
                      )}
                    </td>
                    <td>{r.approverName || '—'}</td>
                    <td>{new Date(r.createdAt).toLocaleDateString()}</td>
                    <td>
                      <span className={`pill ${r.status === 'approved' ? 'done' : r.status === 'rejected' ? 'urgent' : 'todo'}`}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty" style={{ marginTop: 10 }}>You haven't sent any requests yet.</div>
          )}
        </div>
      )}
    </div>
  );
}
