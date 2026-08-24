import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, apiUpload } from '../lib/api';

// Shown in the Import modal and used to generate the downloadable sample
// file — keep these two in sync with the columns holidays.routes.js's
// POST /holidays/import actually understands.
const CSV_EXAMPLE = `title,date,type,note
New Year's Day,2027-01-01,public_holiday,
Founders' Day,2027-03-15,company_holiday,Office closed all day
Diwali,2027-11-08,public_holiday,`;

const TYPE_LABELS = {
  public_holiday: 'Public holiday',
  company_holiday: 'Company holiday',
  other: 'Other',
};

const emptyDraft = { title: '', date: '', type: 'public_holiday', note: '' };

function toDraft(h) {
  return { title: h.title, date: h.date ? h.date.slice(0, 10) : '', type: h.type || 'public_holiday', note: h.note || '' };
}

const DAY_MS = 86400000;

export default function Holidays() {
  const [data, setData] = useState(null); // { canManage, holidays }
  const [err, setErr] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null); // holiday object or null (== add mode)
  const [draft, setDraft] = useState(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null); // { imported, skippedDuplicates, errors }
  const fileInputRef = useRef(null);

  const load = async () => {
    setErr('');
    try {
      const res = await api('/holidays');
      setData(res);
    } catch (error) {
      setErr(error.message);
      setData({ canManage: false, holidays: [] });
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openAdd = () => {
    setEditTarget(null);
    setDraft(emptyDraft);
    setFormOpen(true);
  };

  const openEdit = (h) => {
    setEditTarget(h);
    setDraft(toDraft(h));
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setEditTarget(null);
    setErr('');
  };

  const submitForm = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      const body = { title: draft.title.trim(), date: draft.date, type: draft.type, note: draft.note.trim() || null };
      if (editTarget) {
        await api(`/holidays/${editTarget.id}`, { method: 'PATCH', body });
      } else {
        await api('/holidays', { method: 'POST', body });
      }
      setFormOpen(false);
      setEditTarget(null);
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErr('');
    try {
      await api(`/holidays/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setDeleting(false);
    }
  };

  const openImport = () => {
    setImportFile(null);
    setImportResult(null);
    setErr('');
    setImportOpen(true);
  };

  const closeImport = () => {
    if (importing) return;
    setImportOpen(false);
    setImportFile(null);
    setImportResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const downloadTemplate = () => {
    const blob = new Blob([CSV_EXAMPLE + '\n'], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'holidays-template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  const submitImport = async (e) => {
    e.preventDefault();
    if (!importFile) return;
    setImporting(true);
    setErr('');
    setImportResult(null);
    try {
      const formData = new FormData();
      formData.append('file', importFile);
      const res = await apiUpload('/holidays/import', formData);
      setImportResult(res);
      if (res.imported > 0) await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setImporting(false);
    }
  };

  const { upcoming, past } = useMemo(() => {
    if (!data) return { upcoming: [], past: [] };
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const up = [];
    const pa = [];
    data.holidays.forEach((h) => {
      const d = new Date(h.date);
      (d >= startOfToday ? up : pa).push(h);
    });
    pa.sort((a, b) => new Date(b.date) - new Date(a.date));
    return { upcoming: up, past: pa };
  }, [data]);

  const daysAway = (dateStr) => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const d = new Date(dateStr);
    const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diff = Math.round((startOfDay - startOfToday) / DAY_MS);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    return `In ${diff} days`;
  };

  const fmtDate = (dateStr) =>
    new Date(dateStr).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const renderRow = (h, showCountdown) => (
    <tr key={h.id}>
      <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(h.date)}</td>
      <td>{h.title}</td>
      <td><span className={`pill ${h.type === 'public_holiday' ? 'done' : h.type === 'company_holiday' ? 'review' : 'todo'}`}>{TYPE_LABELS[h.type] || h.type}</span></td>
      <td style={{ color: 'var(--muted)' }}>{h.note || '—'}</td>
      {showCountdown && <td style={{ color: 'var(--muted)', fontSize: 11.5 }}>{daysAway(h.date)}</td>}
      {data?.canManage && (
        <td>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn ghost" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => openEdit(h)}>Edit</button>
            <button type="button" className="btn ghost" style={{ padding: '4px 10px', fontSize: 12, color: 'var(--danger)' }} onClick={() => setDeleteTarget(h)}>Delete</button>
          </div>
        </td>
      )}
    </tr>
  );

  return (
    <div className="grid">
      <div className="card span-12" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h3>Non-Working Days</h3>
          <div className="sub">Public holidays and other days the company is closed — visible to everyone</div>
        </div>
        {data?.canManage && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn ghost" onClick={openImport}>Import from CSV</button>
            <button className="btn" onClick={openAdd}>Add non-working day</button>
          </div>
        )}
      </div>

      <div className="card span-12">
        <h4 style={{ fontSize: 13, margin: '0 0 12px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.3px' }}>
          Upcoming · {upcoming.length}
        </h4>
        {data === null ? (
          <div className="empty">Loading…</div>
        ) : upcoming.length === 0 ? (
          <div className="empty">No upcoming non-working days on the calendar.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Title</th>
                <th>Type</th>
                <th>Note</th>
                <th></th>
                {data?.canManage && <th></th>}
              </tr>
            </thead>
            <tbody>{upcoming.map((h) => renderRow(h, true))}</tbody>
          </table>
        )}
      </div>

      {past.length > 0 && (
        <div className="card span-12">
          <h4 style={{ fontSize: 13, margin: '0 0 12px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.3px' }}>
            Past · {past.length}
          </h4>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Title</th>
                <th>Type</th>
                <th>Note</th>
                {data?.canManage && <th></th>}
              </tr>
            </thead>
            <tbody>{past.map((h) => renderRow(h, false))}</tbody>
          </table>
        </div>
      )}

      {!formOpen && !deleteTarget && err && <div className="err span-12">{err}</div>}

      {formOpen && (
        <div className="modal-overlay" onClick={closeForm}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h4>{editTarget ? 'Edit non-working day' : 'Add non-working day'}</h4>
            <div className="sub">Shown to every employee on the Calendar and this page</div>
            <form onSubmit={submitForm}>
              <label>Title</label>
              <input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="e.g. Independence Day"
                required
                autoFocus
                maxLength={200}
              />
              <label style={{ marginTop: 10, display: 'block' }}>Date</label>
              <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} required />
              <label style={{ marginTop: 10, display: 'block' }}>Type</label>
              <select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })}>
                <option value="public_holiday">Public holiday</option>
                <option value="company_holiday">Company holiday</option>
                <option value="other">Other</option>
              </select>
              <label style={{ marginTop: 10, display: 'block' }}>Note (optional)</label>
              <textarea
                value={draft.note}
                onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                rows={3}
                maxLength={1000}
                style={{ width: '100%' }}
              />
              {err && <div className="err">{err}</div>}
              <div className="modal-actions">
                <button type="button" className="btn ghost" disabled={saving} onClick={closeForm}>Cancel</button>
                <button type="submit" className="btn" disabled={saving}>{saving ? 'Saving…' : editTarget ? 'Save changes' : 'Add'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {importOpen && (
        <div className="modal-overlay" onClick={closeImport}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <h4>Import non-working days from CSV</h4>
            <div className="sub">Bulk-add a year's holidays instead of entering them one at a time</div>

            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 6 }}>
                Expected format — a header row, then one holiday per row. <b>title</b> and{' '}
                <b>date</b> (YYYY-MM-DD) are required; <b>type</b> (public_holiday /
                company_holiday / other — defaults to public_holiday) and <b>note</b> are optional:
              </div>
              <pre
                style={{
                  background: 'var(--panel-2, rgba(255,255,255,0.05))',
                  padding: 10,
                  borderRadius: 6,
                  fontSize: 11.5,
                  overflowX: 'auto',
                  margin: 0,
                }}
              >
{CSV_EXAMPLE}
              </pre>
              <button type="button" className="link-btn" style={{ marginTop: 6 }} onClick={downloadTemplate}>
                ⬇ Download this as a template
              </button>
            </div>

            <form onSubmit={submitImport}>
              <label style={{ marginTop: 14, display: 'block' }}>CSV file</label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                required
              />

              {importResult && (
                <div style={{ marginTop: 12, fontSize: 12.5 }}>
                  <div style={{ color: 'var(--success, #4ade80)' }}>
                    Imported {importResult.imported} holiday{importResult.imported === 1 ? '' : 's'}.
                    {importResult.skippedDuplicates > 0 &&
                      ` Skipped ${importResult.skippedDuplicates} already on the calendar.`}
                  </div>
                  {importResult.errors?.length > 0 && (
                    <div style={{ marginTop: 8, color: 'var(--danger)' }}>
                      {importResult.errors.length} row{importResult.errors.length === 1 ? '' : 's'} couldn't be imported:
                      <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                        {importResult.errors.slice(0, 10).map((e, i) => (
                          <li key={i}>Line {e.line}: {e.error}</li>
                        ))}
                        {importResult.errors.length > 10 && <li>…and {importResult.errors.length - 10} more</li>}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {err && <div className="err">{err}</div>}
              <div className="modal-actions">
                <button type="button" className="btn ghost" disabled={importing} onClick={closeImport}>
                  {importResult ? 'Close' : 'Cancel'}
                </button>
                <button type="submit" className="btn" disabled={importing || !importFile}>
                  {importing ? 'Importing…' : 'Import'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="modal-overlay" onClick={() => !deleting && setDeleteTarget(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h4>Remove non-working day</h4>
            <div className="sub">Remove "{deleteTarget.title}" ({new Date(deleteTarget.date).toLocaleDateString()}) from the calendar?</div>
            {err && <div className="err">{err}</div>}
            <div className="modal-actions">
              <button type="button" className="btn ghost" disabled={deleting} onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button type="button" className="btn danger" disabled={deleting} onClick={confirmDelete}>{deleting ? 'Removing…' : 'Remove'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
