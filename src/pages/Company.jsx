import React, { useEffect, useState } from 'react';
import { api, apiUpload, FILES_BASE } from '../lib/api';

const emptyDraft = { name: '', establishedAt: '', anniversaryAt: '', about: '', confidentialNotes: '' };

export default function Company() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const load = async () => {
    setErr('');
    try {
      const info = await api('/company');
      setData(info);
      setDraft({
        name: info.name || '',
        establishedAt: info.establishedAt ? info.establishedAt.slice(0, 10) : '',
        anniversaryAt: info.anniversaryAt ? info.anniversaryAt.slice(0, 10) : '',
        about: info.about || '',
        confidentialNotes: info.confidentialNotes || '',
      });
    } catch (error) {
      setErr(error.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setSaving(true);
    setErr('');
    try {
      await api('/company', {
        method: 'PATCH',
        body: {
          // Omit if left blank rather than sending an empty string — the
          // backend requires a non-empty name (it's also the org's display
          // name across the app), so a blank field just leaves the
          // existing name untouched instead of erroring.
          ...(draft.name.trim() ? { name: draft.name.trim() } : {}),
          establishedAt: draft.establishedAt || null,
          anniversaryAt: draft.anniversaryAt || null,
          about: draft.about || null,
          confidentialNotes: draft.confidentialNotes || null,
        },
      });
      setEditing(false);
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const changeLogo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    setErr('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      await apiUpload('/company/logo', formData);
      await load();
    } catch (error) {
      setErr(error.message);
    } finally {
      setUploadingLogo(false);
    }
  };

  if (!data && !err) {
    return (
      <div className="grid">
        <div className="card span-12"><div className="empty">Loading…</div></div>
      </div>
    );
  }

  if (err && !data) {
    return (
      <div className="grid">
        <div className="card span-12"><div className="empty">{err}</div></div>
      </div>
    );
  }

  const fmt = (d) => (d ? new Date(d).toLocaleDateString() : 'Not set yet');

  return (
    <div className="grid">
      <div className="card span-12" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          {data.logoUrl ? (
            <img
              src={`${FILES_BASE}${data.logoUrl}`}
              alt={`${data.name || 'Company'} logo`}
              style={{ width: 56, height: 56, borderRadius: 12, objectFit: 'cover', flex: '0 0 auto' }}
            />
          ) : null}
          <div>
            <h3>{data.name || 'About the company'}</h3>
            <div className="sub">Visible to everyone in the org</div>
            {data.canEdit && (
              <label className="btn ghost" style={{ display: 'inline-block', marginTop: 8, cursor: uploadingLogo ? 'default' : 'pointer' }}>
                {uploadingLogo ? 'Uploading…' : data.logoUrl ? 'Change logo' : 'Add logo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={changeLogo}
                  disabled={uploadingLogo}
                  style={{ display: 'none' }}
                />
              </label>
            )}
          </div>
        </div>
        {data.canEdit && !editing && (
          <button className="btn ghost" onClick={() => setEditing(true)}>Edit</button>
        )}
      </div>

      {editing ? (
        <div className="card span-12">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div>
              <label>Company name</label>
              <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </div>
            <div>
              <label>Established on</label>
              <input type="date" value={draft.establishedAt} onChange={(e) => setDraft({ ...draft, establishedAt: e.target.value })} />
            </div>
            <div>
              <label>Anniversary date</label>
              <input type="date" value={draft.anniversaryAt} onChange={(e) => setDraft({ ...draft, anniversaryAt: e.target.value })} />
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <label>About the company</label>
            <div className="sub" style={{ marginTop: -4, marginBottom: 6 }}>Shown to every employee</div>
            <textarea
              value={draft.about}
              maxLength={4000}
              rows={6}
              onChange={(e) => setDraft({ ...draft, about: e.target.value })}
              style={{ width: '100%' }}
            />
          </div>
          {data.canSeeConfidential && (
            <div style={{ marginTop: 14 }}>
              <label>Confidential notes</label>
              <div className="sub" style={{ marginTop: -4, marginBottom: 6 }}>Only Admin and HR can see this section</div>
              <textarea
                value={draft.confidentialNotes}
                maxLength={4000}
                rows={6}
                onChange={(e) => setDraft({ ...draft, confidentialNotes: e.target.value })}
                style={{ width: '100%' }}
              />
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</button>
            <button className="btn ghost" disabled={saving} onClick={() => { setEditing(false); load(); }}>Cancel</button>
          </div>
          <div className="err">{err}</div>
        </div>
      ) : (
        <>
          <div className="card span-8">
            <h3>Overview</h3>
            <div className="sub">{data.about || 'Not added yet.'}</div>
          </div>
          <div className="card span-4">
            <h3>Details</h3>
            <div className="sub">Established: {fmt(data.establishedAt)}</div>
            <div className="sub" style={{ marginTop: 6 }}>Anniversary: {fmt(data.anniversaryAt)}</div>
          </div>
          {data.canSeeConfidential && (
            <div className="card span-12">
              <h3>Confidential notes</h3>
              <div className="sub">Only Admin and HR can see this section</div>
              <div className="sub" style={{ marginTop: 10, whiteSpace: 'pre-wrap' }}>
                {data.confidentialNotes || 'Nothing added yet.'}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
