import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import Avatar from '../components/Avatar.jsx';

// Admin + HR only (enforced server-side in clients.routes.js). Shows every
// Client-role user in the org, how many there are, and — per client — the
// one project tied to them: its name, finance (budget), and how many
// people they've asked for vs. how many are actually staffed on it right
// now (teamSize, derived from task assignees). Edits (name/project/
// finance/headcount) save inline, same pattern as Team.jsx's designation
// column.
export default function ClientManagement() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [drafts, setDrafts] = useState({}); // per-client in-progress edits, keyed by client id

  const load = async () => {
    try {
      setData(await api('/clients'));
    } catch (error) {
      setErr(error.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const draftFor = (c) =>
    drafts[c.id] ?? {
      name: c.name,
      projectName: c.project?.name || '',
      budget: c.project?.budget ?? '',
      peopleRequired: c.project?.peopleRequired ?? '',
    };

  const setDraft = (id, patch) => {
    setDrafts((d) => ({ ...d, [id]: { ...draftFor(data.clients.find((c) => c.id === id)), ...d[id], ...patch } }));
  };

  const discardDraft = (id) => {
    setDrafts((d) => {
      const { [id]: _omit, ...rest } = d;
      return rest;
    });
  };

  const save = async (c) => {
    const draft = draftFor(c);
    setSavingId(c.id);
    setErr('');
    try {
      await api(`/clients/${c.id}`, {
        method: 'PATCH',
        body: {
          name: draft.name.trim() || undefined,
          project: draft.projectName.trim()
            ? {
                name: draft.projectName.trim(),
                budget: draft.budget === '' ? null : Number(draft.budget),
                peopleRequired: draft.peopleRequired === '' ? null : Number(draft.peopleRequired),
              }
            : undefined,
        },
      });
      discardDraft(c.id);
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSavingId(null);
    }
  };

  const loading = data === null;
  const clients = data?.clients || [];
  const withProject = clients.filter((c) => c.project).length;
  const totalBudget = clients.reduce((sum, c) => sum + (c.project?.budget || 0), 0);
  const totalStaffed = clients.reduce((sum, c) => sum + (c.project?.teamSize || 0), 0);

  return (
    <div className="grid">
      <div className="card span-4">
        <h3>Total clients</h3>
        <div className="sub">Users with the Client role in this org</div>
        <div className="stat">{loading ? '—' : clients.length}</div>
      </div>
      <div className="card span-4">
        <h3>With a project assigned</h3>
        <div className="sub">Clients missing one show up below too</div>
        <div className="stat">{loading ? '—' : `${withProject}/${clients.length || 0}`}</div>
      </div>
      <div className="card span-4">
        <h3>Combined finance &amp; staffing</h3>
        <div className="sub">Across every client project</div>
        <div className="stat small">${loading ? '—' : totalBudget.toLocaleString()}</div>
        <div className="trend" style={{ marginTop: 4 }}>{loading ? '—' : totalStaffed} people currently staffed</div>
      </div>

      <div className="card span-12">
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h3>Clients</h3>
            <div className="sub">
              Edit a client's name, or their project's name, finance, and headcount — new clients are added from{' '}
              <b>Employee Management</b> (invite with role "Client").
            </div>
          </div>
        </div>

        {err && <div className="err" style={{ marginTop: 4 }}>{err}</div>}

        {loading ? (
          <div className="empty">Loading…</div>
        ) : clients.length ? (
          <table style={{ marginTop: 6 }}>
            <thead>
              <tr>
                <th>Client</th>
                <th>Status</th>
                <th>Project</th>
                <th>Finance ($)</th>
                <th>People required</th>
                <th>Team now</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => {
                const draft = draftFor(c);
                const dirty = drafts[c.id] !== undefined;
                const understaffed = c.project?.peopleRequired != null && c.project.teamSize < c.project.peopleRequired;
                return (
                  <tr key={c.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 200 }}>
                        <Avatar name={c.name} size={30} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <input
                            value={draft.name}
                            disabled={savingId === c.id}
                            onChange={(e) => setDraft(c.id, { name: e.target.value })}
                            style={{ width: '100%', padding: '5px 8px', fontWeight: 600 }}
                          />
                          <div className="sub" style={{ margin: '3px 0 0', fontSize: 11.5 }}>{c.email}</div>
                        </div>
                      </div>
                    </td>
                    <td><span className={`pill ${c.status === 'active' ? 'done' : 'todo'}`}>{c.status}</span></td>
                    <td>
                      <input
                        value={draft.projectName}
                        placeholder="e.g. Website Revamp"
                        disabled={savingId === c.id}
                        onChange={(e) => setDraft(c.id, { projectName: e.target.value })}
                        style={{ width: '100%', minWidth: 150 }}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft.budget}
                        placeholder="—"
                        disabled={savingId === c.id}
                        onChange={(e) => setDraft(c.id, { budget: e.target.value })}
                        style={{ width: 100 }}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={draft.peopleRequired}
                        placeholder="—"
                        disabled={savingId === c.id}
                        onChange={(e) => setDraft(c.id, { peopleRequired: e.target.value })}
                        style={{ width: 80 }}
                      />
                    </td>
                    <td>
                      {c.project ? (
                        <div style={{ minWidth: 140 }}>
                          <span className={`pill ${understaffed ? 'urgent' : 'done'}`}>{c.project.teamSize}</span>
                          {c.project.teamMembers?.length > 0 && (
                            <div className="sub" style={{ marginTop: 4, fontSize: 11.5, lineHeight: 1.4 }}>
                              {c.project.teamMembers.map((m) => m.name).join(', ')}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: 'var(--muted-2)' }}>—</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        {dirty && (
                          <button
                            className="btn ghost"
                            disabled={savingId === c.id}
                            onClick={() => discardDraft(c.id)}
                            style={{ padding: '4px 10px', fontSize: 12 }}
                          >
                            Cancel
                          </button>
                        )}
                        <button
                          className="btn ghost"
                          disabled={savingId === c.id || !dirty}
                          onClick={() => save(c)}
                          style={{ padding: '4px 10px', fontSize: 12 }}
                        >
                          {savingId === c.id ? '…' : 'Save'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              gap: 6,
              padding: '48px 20px',
              color: 'var(--muted)',
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                background: 'var(--blue-100)',
                color: 'var(--blue-600)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 22,
                marginBottom: 6,
              }}
            >
              👥
            </div>
            <div style={{ fontWeight: 700, color: 'var(--text)', fontSize: 14.5 }}>No clients yet</div>
            <div style={{ fontSize: 12.5, maxWidth: 360 }}>
              Invite one from <b>Employee Management</b> with role "Client" — they'll show up here so you can
              assign a project, set finance, and track headcount.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
