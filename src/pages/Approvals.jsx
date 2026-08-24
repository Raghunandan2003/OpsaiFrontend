import React, { useEffect, useState } from 'react';
import { api, FILES_BASE } from '../lib/api';
import { useAuth } from '../context/AuthContext.jsx';
import { getSocket } from '../lib/socket';

const TYPES = ['task', 'leave', 'expense', 'purchase', 'other'];
const AMOUNT_TYPES = ['expense', 'purchase']; // types where auto-routing rules can key off an amount
const APPROVAL_ALERT_TYPES = 'approval_requested,approval_requested_confirmation,approval_decided';

function formatLeaveRange(details) {
  if (!details) return null;
  const start = new Date(details.startDate).toLocaleDateString();
  const end = new Date(details.endDate).toLocaleDateString();
  return start === end ? start : `${start} – ${end}`;
}

const TYPE_LABELS = { other: 'Other', resource_request: 'Resource Request', task: 'Task' };
function typeLabel(t, resourceDetails) {
  if (t === 'task' && resourceDetails) return 'Client Task Request';
  return TYPE_LABELS[t] || t;
}

// Which single-approver targets a given role may pick for a
// resource_request instead of the full Manager -> Admin -> Client chain —
// always the other two roles in that chain (a role can't target itself).
// HR isn't part of the chain at all, so it's the only role offered all
// three. Client isn't listed here — Client submits from My Projects
// instead, with its own narrower option set (Manager/Admin only, no
// "Client only").
const RESOURCE_TARGET_OPTIONS = {
  Manager: [['admin', 'Admin only'], ['client', 'Client only']],
  Admin: [['manager', 'Manager only'], ['client', 'Client only']],
  HR: [['manager', 'Manager only'], ['admin', 'Admin only'], ['client', 'Client only']],
};
const TARGET_LABEL = { manager: 'the Manager', admin: 'the Admin', client: 'the Client' };

// resource_request has its own structured details (project + headcount),
// same reasoning as leave's formatLeaveRange above — shown here so it
// renders the same in both the "pending your action" queue (Manager/
// Admin, where resourceDetails.projectId comes back populate()d as an
// object) and "my requests" history (where the backend already flattens
// it to a plain projectName string) without duplicating this per table.
function ResourceRequestDetails({ note, projectName, peopleNeeded, fileUrl, fileName }) {
  return (
    <>
      {projectName && <div><b>{projectName}</b></div>}
      <span style={{ color: note ? 'inherit' : 'var(--muted, #888)' }}>
        {peopleNeeded != null && <b>{peopleNeeded} people</b>}
        {peopleNeeded != null && note ? ' — ' : ''}
        {note || (peopleNeeded == null ? '—' : '')}
      </span>
      {fileUrl && (
        <div style={{ marginTop: 3 }}>
          <a href={`${FILES_BASE}${fileUrl}`} target="_blank" rel="noreferrer">📎 {fileName || 'Attachment'}</a>
        </div>
      )}
    </>
  );
}

// Who a request goes to isn't fully picked here — the backend resolves the
// default from the requester's role and request type: leave -> your
// manager, then HR (HR has the final say either way); Employee/Client/
// Vendor (other types) -> their team lead; Manager -> an Admin in the org;
// resource_request (Admin/Manager/HR/Client) -> the project's manager,
// then Admin, then Client by default, skipping any step that would land
// on the requester themselves — or, if the requester picks one via the
// "Send to" field below, straight to that single approver instead. See
// approvals.routes.js#resolveApprover / resolveLeaveApprovers /
// resolveResourceApprovers.
export default function Approvals() {
  const { session } = useAuth();
  const role = session.user?.role;
  // Client raises requirements from the dedicated My Projects page instead
  // (it needs a project picker + headcount field, which this form now also
  // has for Admin/Manager/HR) — so Client isn't offered this form; Client's
  // queues below (mostly empty, since Client never holds an approver step)
  // still work the same way.
  const canSubmit = role !== 'Client';
  const isAdmin = role === 'Admin'; // only Admin configures auto-routing rules (org.manage)
  // Admin is otherwise the top of the chain (nothing to route a task/leave/
  // expense/purchase/other request to), so a "requirement request" against
  // a project — which always starts at that project's manager, not at
  // Admin's own level — is the only type Admin can submit here. Manager
  // and HR get the full set plus resource_request; Employee/Vendor are
  // unchanged (this wasn't something they asked for).
  const canSubmitResourceRequest = ['Admin', 'Manager', 'HR'].includes(role);
  const submittableTypes = isAdmin ? ['resource_request'] : canSubmitResourceRequest ? [...TYPES, 'resource_request'] : TYPES;

  const [pending, setPending] = useState(null);
  const [mine, setMine] = useState(null);
  const [type, setType] = useState(isAdmin ? 'resource_request' : 'leave');
  const [note, setNote] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [amount, setAmount] = useState('');
  // resource_request fields (Admin/Manager/HR only — Client uses My Projects)
  const [projects, setProjects] = useState([]);
  const [resourceProjectId, setResourceProjectId] = useState('');
  const [peopleNeeded, setPeopleNeeded] = useState('');
  // 'chain' (default) walks the full Manager -> Admin -> Client sequence;
  // any other value sends straight to that one approver instead — see
  // RESOURCE_TARGET_OPTIONS above.
  const [resourceTarget, setResourceTarget] = useState('chain');
  const [err, setErr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // A new request waiting on me, or a decision on something I submitted,
  // that landed while I'm already on this page — same live-notice pattern
  // as Tasks/Alerts, so it's not easy to miss.
  const [notice, setNotice] = useState(null);
  const [unreadApprovalAlerts, setUnreadApprovalAlerts] = useState(0);
  const [markingAll, setMarkingAll] = useState(false);
  // Tracks which pending row has an act() in flight, and any error from
  // the most recent attempt — previously act() had no try/catch at all,
  // so a failed approve/reject (wrong approver, leave-needs-Admin, a
  // stale row, network blip) just threw an unhandled promise rejection:
  // the button did nothing and the only trace was a console error.
  const [actingId, setActingId] = useState(null);
  const [actErr, setActErr] = useState('');

  // Admin-only "preset business rules" panel — see approval-rules routes.
  const [rules, setRules] = useState(null);
  const [ruleType, setRuleType] = useState('expense');
  const [ruleMinAmount, setRuleMinAmount] = useState('');
  const [ruleRouteTo, setRuleRouteTo] = useState('Admin');
  const [ruleSaving, setRuleSaving] = useState(false);
  const [ruleErr, setRuleErr] = useState('');
  const [busyRuleId, setBusyRuleId] = useState(null);

  const loadRules = async () => {
    try {
      setRules(await api('/approval-rules'));
    } catch (error) {
      setRuleErr(error.message);
    }
  };

  const load = async () => {
    const [p, m] = await Promise.all([
      api('/approvals/pending').catch(() => []),
      canSubmit ? api('/approvals/mine').catch(() => []) : Promise.resolve([]),
    ]);
    setPending(p);
    setMine(m);
  };

  const loadUnreadApprovalAlerts = async () => {
    try {
      const data = await api(`/alerts/unread-count?type=${APPROVAL_ALERT_TYPES}`);
      setUnreadApprovalAlerts(data.unread || 0);
    } catch {
      /* ignore — non-critical */
    }
  };

  useEffect(() => {
    load();
    loadUnreadApprovalAlerts();
    if (isAdmin) loadRules();
    if (canSubmitResourceRequest) api('/projects').then(setProjects).catch(() => setProjects([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live: someone submits a request that needs my sign-off, or my approver
  // acts on something I submitted — refresh both lists right away and show
  // a banner, instead of only bumping the Approvals nav badge.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onAlert = (alert) => {
      if (
        alert?.type !== 'approval_requested' &&
        alert?.type !== 'approval_requested_confirmation' &&
        alert?.type !== 'approval_decided'
      )
        return;
      setNotice(alert.message || 'You have a new approval update.');
      load();
      loadUnreadApprovalAlerts();
    };
    socket.on('alert:new', onAlert);
    return () => socket.off('alert:new', onAlert);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const markAllApprovalAlertsRead = async () => {
    setMarkingAll(true);
    try {
      await api(`/alerts/read-all?type=${APPROVAL_ALERT_TYPES}`, { method: 'POST' });
      setUnreadApprovalAlerts(0);
      setNotice(null);
      window.dispatchEvent(new CustomEvent('opsai:alerts-changed'));
    } catch (error) {
      setErr(error.message);
    } finally {
      setMarkingAll(false);
    }
  };

  const act = async (id, decision) => {
    setActErr('');
    setActingId(id);
    try {
      await api(`/approvals/${id}/act`, { method: 'POST', body: { decision } });
      await load();
    } catch (error) {
      setActErr(error.message);
    } finally {
      setActingId(null);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (type === 'other' && !note.trim()) {
      setErr('A note is required for "Other" requests — let your approver know what this is for.');
      return;
    }
    if (AMOUNT_TYPES.includes(type) && (!amount || Number(amount) <= 0)) {
      setErr('An amount is required for expense/purchase requests.');
      return;
    }
    if (type === 'leave') {
      if (!leaveReason.trim() || !leaveStart || !leaveEnd) {
        setErr('Reason, start date, and end date are all required for a leave request.');
        return;
      }
      if (leaveEnd < leaveStart) {
        setErr('End date must be on or after the start date.');
        return;
      }
    }
    if (type === 'resource_request') {
      if (!resourceProjectId) {
        setErr('Pick which project this requirement is for.');
        return;
      }
      if (!note.trim() && !peopleNeeded) {
        setErr('Say what you need — a note, a headcount, or both.');
        return;
      }
    }
    setSubmitting(true);
    try {
      const body = { type, note: note.trim() || undefined };
      if (AMOUNT_TYPES.includes(type)) body.amount = Number(amount);
      if (type === 'leave') {
        body.leaveDetails = { reason: leaveReason.trim(), startDate: leaveStart, endDate: leaveEnd };
      }
      if (type === 'resource_request') {
        body.resourceDetails = {
          projectId: resourceProjectId,
          peopleNeeded: peopleNeeded ? Number(peopleNeeded) : undefined,
          target: resourceTarget,
        };
      }
      const res = await api('/approvals', { method: 'POST', body });
      setNote('');
      setAmount('');
      setLeaveReason('');
      setLeaveStart('');
      setLeaveEnd('');
      setResourceProjectId('');
      setPeopleNeeded('');
      setResourceTarget('chain');
      if (res.autoRouted) {
        setNotice(
          `Auto-routed to ${res.autoRouted.routedToRole} — this ${type} is $${res.autoRouted.minAmount}+ and skips the usual chain, per your org's routing rules.`
        );
      }
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const addRule = async (e) => {
    e.preventDefault();
    setRuleErr('');
    if (!ruleMinAmount || Number(ruleMinAmount) < 0) {
      setRuleErr('Enter a minimum amount of 0 or more.');
      return;
    }
    setRuleSaving(true);
    try {
      await api('/approval-rules', {
        method: 'POST',
        body: { type: ruleType, minAmount: Number(ruleMinAmount), routeToRole: ruleRouteTo },
      });
      setRuleMinAmount('');
      await loadRules();
    } catch (error) {
      setRuleErr(error.message);
    } finally {
      setRuleSaving(false);
    }
  };

  const toggleRule = async (rule) => {
    setBusyRuleId(rule.id);
    setRuleErr('');
    try {
      await api(`/approval-rules/${rule.id}`, { method: 'PATCH', body: { active: !rule.active } });
      await loadRules();
    } catch (error) {
      setRuleErr(error.message);
    } finally {
      setBusyRuleId(null);
    }
  };

  const deleteRule = async (rule) => {
    setBusyRuleId(rule.id);
    setRuleErr('');
    try {
      await api(`/approval-rules/${rule.id}`, { method: 'DELETE' });
      await loadRules();
    } catch (error) {
      setRuleErr(error.message);
    } finally {
      setBusyRuleId(null);
    }
  };

  return (
    <div className="grid">
      <div className="card span-12">
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h3>Pending your action</h3>
            <div className="sub">Requests waiting on you as approver</div>
          </div>
          {unreadApprovalAlerts > 0 && (
            <button type="button" className="btn ghost" onClick={markAllApprovalAlertsRead} disabled={markingAll}>
              {markingAll ? 'Marking…' : `Mark all read (${unreadApprovalAlerts})`}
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
        {actErr && (
          <div className="err" style={{ marginTop: 10 }}>{actErr}</div>
        )}
        {pending === null ? (
          <div className="empty">Loading…</div>
        ) : pending.length ? (
          <table>
            <thead><tr><th>Type</th><th>Details</th><th>Requested</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {pending.map((p) => (
                <tr key={p._id}>
                  <td>{typeLabel(p.type, p.resourceDetails)}</td>
                  <td style={{ maxWidth: 260 }}>
                    {p.type === 'leave' && p.leaveDetails ? (
                      <>
                        <div>{p.leaveDetails.reason}</div>
                        <div className="sub" style={{ marginTop: 2 }}>{formatLeaveRange(p.leaveDetails)}</div>
                      </>
                    ) : p.type === 'resource_request' || (p.type === 'task' && p.resourceDetails) ? (
                      <ResourceRequestDetails
                        note={p.note}
                        projectName={p.resourceDetails?.projectId?.name}
                        peopleNeeded={p.resourceDetails?.peopleNeeded}
                        fileUrl={p.resourceDetails?.fileUrl}
                        fileName={p.resourceDetails?.fileName}
                      />
                    ) : (
                      <span style={{ color: p.note ? 'inherit' : 'var(--muted, #888)' }}>
                        {p.amount != null && <b>${p.amount}</b>}
                        {p.amount != null && p.note ? ' — ' : ''}
                        {p.note || (p.amount == null ? '—' : '')}
                      </span>
                    )}
                  </td>
                  <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                  <td><span className="pill todo">{p.status}</span></td>
                  <td>
                    <button className="btn ghost" disabled={actingId === p._id} onClick={() => act(p._id, 'approved')}>
                      {actingId === p._id ? '…' : 'Approve'}
                    </button>{' '}
                    <button className="btn ghost" disabled={actingId === p._id} onClick={() => act(p._id, 'rejected')}>
                      {actingId === p._id ? '…' : 'Reject'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">Nothing waiting on you right now.</div>
        )}
      </div>

      {isAdmin && (
        <div className="card span-12">
          <h3>Auto-routing rules</h3>
          <div className="sub">
            Preset business rules — when a request matches, it's sent straight to the chosen role,
            skipping the requester's normal manager/team-lead chain. E.g. any <b>expense</b> of{' '}
            <b>$5,000 or more</b> routes directly to <b>Admin</b> instead of the requester's team lead.
          </div>

          {ruleErr && <div className="err" style={{ marginTop: 10 }}>{ruleErr}</div>}

          {rules === null ? (
            <div className="empty">Loading…</div>
          ) : rules.length ? (
            <table style={{ marginTop: 10 }}>
              <thead><tr><th>Type</th><th>Minimum amount</th><th>Routes to</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td>{r.type === 'other' ? 'Other' : r.type}</td>
                    <td>${r.minAmount}+</td>
                    <td>{r.routeToRole}</td>
                    <td><span className={`pill ${r.active ? 'done' : 'todo'}`}>{r.active ? 'Active' : 'Paused'}</span></td>
                    <td>
                      <button className="btn ghost" disabled={busyRuleId === r.id} onClick={() => toggleRule(r)}>
                        {busyRuleId === r.id ? '…' : r.active ? 'Pause' : 'Activate'}
                      </button>{' '}
                      <button className="btn ghost" style={{ color: 'var(--danger)' }} disabled={busyRuleId === r.id} onClick={() => deleteRule(r)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty" style={{ marginTop: 10 }}>
              No routing rules yet — every request follows the default manager/team-lead chain.
            </div>
          )}

          <form onSubmit={addRule} style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginTop: 16 }}>
            <div>
              <label>Request type</label>
              <select value={ruleType} onChange={(e) => setRuleType(e.target.value)}>
                <option value="expense">Expense</option>
                <option value="purchase">Purchase</option>
                <option value="task">Task</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label>Minimum amount ($)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={ruleMinAmount}
                onChange={(e) => setRuleMinAmount(e.target.value)}
                placeholder="e.g. 5000"
                style={{ width: 140 }}
              />
            </div>
            <div>
              <label>Route to</label>
              <select value={ruleRouteTo} onChange={(e) => setRuleRouteTo(e.target.value)}>
                <option value="Admin">Admin</option>
                <option value="HR">HR</option>
                <option value="Manager">Manager</option>
              </select>
            </div>
            <button className="btn" disabled={ruleSaving}>{ruleSaving ? 'Adding…' : 'Add rule'}</button>
          </form>
        </div>
      )}

      {canSubmit && (
        <>
          <div className="card span-4">
            <h3>Request approval</h3>
            <div className="sub">
              {type === 'leave'
                ? 'Goes to your manager first, then HR. HR has the final say — if your manager hasn\'t acted, HR approving still marks it approved.'
                : type === 'resource_request'
                ? resourceTarget !== 'chain'
                  ? `Goes straight to ${TARGET_LABEL[resourceTarget]} only.`
                  : 'Goes to the project\'s manager, then Admin, then Client — skipping any step that would land on you.'
                : role === 'Manager'
                ? 'Sent to an Admin for sign-off'
                : 'Sent to your team lead for sign-off'}
            </div>
            <form onSubmit={submit}>
              <label>Type</label>
              <select value={type} onChange={(e) => { setType(e.target.value); setResourceTarget('chain'); }}>
                {submittableTypes.map((t) => (
                  <option key={t} value={t}>{TYPE_LABELS[t] || (t === 'other' ? 'Other' : t)}</option>
                ))}
              </select>

              {type === 'leave' ? (
                <>
                  <label>Reason (required)</label>
                  <input
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    placeholder="Why are you taking leave?"
                  />
                  <label>Start date</label>
                  <input type="date" value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} />
                  <label>End date</label>
                  <input type="date" value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} />
                </>
              ) : (
                <>
                  {type === 'resource_request' && (
                    <>
                      <label>Project</label>
                      <select value={resourceProjectId} onChange={(e) => setResourceProjectId(e.target.value)}>
                        <option value="">Select a project…</option>
                        {projects.map((p) => (
                          <option key={p._id} value={p._id}>{p.name}</option>
                        ))}
                      </select>
                      <label>Additional people needed (optional)</label>
                      <input
                        type="number"
                        min="1"
                        value={peopleNeeded}
                        onChange={(e) => setPeopleNeeded(e.target.value)}
                        placeholder="e.g. 2"
                      />
                      {RESOURCE_TARGET_OPTIONS[role] && (
                        <>
                          <label>Send to</label>
                          <select value={resourceTarget} onChange={(e) => setResourceTarget(e.target.value)}>
                            <option value="chain">Full chain (recommended)</option>
                            {RESOURCE_TARGET_OPTIONS[role].map(([val, label]) => (
                              <option key={val} value={val}>{label}</option>
                            ))}
                          </select>
                        </>
                      )}
                    </>
                  )}
                  {AMOUNT_TYPES.includes(type) && (
                    <>
                      <label>Amount (required)</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="e.g. 5000"
                      />
                    </>
                  )}
                  <label>Note {type === 'other' ? '(required)' : '(optional)'}</label>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={type === 'other' ? "What's this for?" : "What's this for? (optional)"}
                  />
                </>
              )}

              <button className="btn" style={{ marginTop: 14, width: '100%' }} disabled={submitting}>
                {submitting ? <span className="btn-spinner" /> : 'Submit request'}
              </button>
              <div className="err">{err}</div>
            </form>
          </div>

          <div className="card span-8">
            <h3>My requests</h3>
            <div className="sub">Your approval history — every request you've submitted and where it stands</div>
            {mine === null ? (
              <div className="empty">Loading…</div>
            ) : mine.length ? (
              <table>
                <thead><tr><th>Type</th><th>Details</th><th>Sent to</th><th>Requested</th><th>Status</th></tr></thead>
                <tbody>
                  {mine.map((r) => (
                    <tr key={r.id}>
                      <td>{typeLabel(r.type, r.resourceDetails)}</td>
                      <td style={{ maxWidth: 260 }}>
                        {r.type === 'leave' && r.leaveDetails ? (
                          <>
                            <div>{r.leaveDetails.reason}</div>
                            <div className="sub" style={{ marginTop: 2 }}>{formatLeaveRange(r.leaveDetails)}</div>
                          </>
                        ) : r.type === 'resource_request' || (r.type === 'task' && r.resourceDetails) ? (
                          <ResourceRequestDetails
                            note={r.note}
                            projectName={r.resourceDetails?.projectName}
                            peopleNeeded={r.resourceDetails?.peopleNeeded}
                            fileUrl={r.resourceDetails?.fileUrl}
                            fileName={r.resourceDetails?.fileName}
                          />
                        ) : (
                          <span style={{ color: r.note ? 'inherit' : 'var(--muted, #888)' }}>
                            {r.amount != null && <b>${r.amount}</b>}
                            {r.amount != null && r.note ? ' — ' : ''}
                            {r.note || (r.amount == null ? '—' : '')}
                          </span>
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
              <div className="empty">You haven't submitted any requests yet.</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
