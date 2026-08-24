import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, apiUpload, FILES_BASE } from '../lib/api';
import Avatar from '../components/Avatar.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const emptyDraft = { bio: '', timeline: '', phone: '', bloodGroup: '', dob: '' };
const emptyPwDraft = { currentPassword: '', newPassword: '', confirmPassword: '' };

export default function Profile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { refreshProfile, setPassword } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [starting, setStarting] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Change-password form, shown in the Security card below (self only).
  const [changingPw, setChangingPw] = useState(false);
  const [pwDraft, setPwDraft] = useState(emptyPwDraft);
  const [pwErr, setPwErr] = useState('');
  const [pwSuccess, setPwSuccess] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);

  const load = async () => {
    setErr('');
    setData(null);
    try {
      const profile = await api(`/users/${id}/profile`);
      setData(profile);
      setDraft({
        bio: profile.profile?.bio || '',
        timeline: profile.profile?.timeline || '',
        phone: profile.profile?.phone || '',
        bloodGroup: profile.profile?.bloodGroup || '',
        dob: profile.profile?.dob ? profile.profile.dob.slice(0, 10) : '',
      });
    } catch (error) {
      setErr(error.message);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const saveProfile = async () => {
    setSaving(true);
    try {
      await api('/users/me/profile', {
        method: 'PATCH',
        body: {
          bio: draft.bio || null,
          timeline: draft.timeline || null,
          phone: draft.phone || null,
          bloodGroup: draft.bloodGroup || null,
          dob: draft.dob || null,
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

  const changePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // let picking the same file again re-fire onChange
    if (!file) return;
    setUploadingPhoto(true);
    setErr('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      await apiUpload('/users/me/avatar', formData);
      await Promise.all([load(), refreshProfile()]);
    } catch (error) {
      setErr(error.message);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPwErr('');
    setPwSuccess(false);
    if (pwDraft.newPassword.length < 10) {
      setPwErr('New password must be at least 10 characters.');
      return;
    }
    if (pwDraft.newPassword !== pwDraft.confirmPassword) {
      setPwErr('New passwords do not match.');
      return;
    }
    setPwSaving(true);
    try {
      await setPassword({ currentPassword: pwDraft.currentPassword, newPassword: pwDraft.newPassword });
      setPwSuccess(true);
      setPwDraft(emptyPwDraft);
      setChangingPw(false);
    } catch (error) {
      setPwErr(error.message || 'Something went wrong. Please try again.');
    } finally {
      setPwSaving(false);
    }
  };

  const startChat = async () => {
    setStarting(true);
    try {
      const convo = await api('/conversations', { method: 'POST', body: { participantIds: [id] } });
      navigate(`/messages?open=${convo._id || convo.id}`);
    } catch (error) {
      setErr(error.message);
    } finally {
      setStarting(false);
    }
  };

  if (err) {
    return (
      <div className="grid">
        <div className="card span-12">
          <div className="empty">{err}</div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="grid">
        <div className="card span-12">
          <div className="empty">Loading…</div>
        </div>
      </div>
    );
  }

  // Personal fields (phone/blood group/DOB) only come back from the API at
  // all when the viewer is allowed to see them (self, Admin, or HR) — see
  // backend/src/modules/users/users.routes.js. Everyone else just doesn't
  // get a Personal card.
  const canSeePersonal = data.canSeePersonal;

  return (
    <div className="grid">
      <div className="card span-12" style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '0 0 auto' }}>
          <Avatar name={data.name} size={72} src={data.avatarUrl ? `${FILES_BASE}${data.avatarUrl}` : null} />
          {data.isSelf && (
            <label
              title="Change photo"
              style={{
                position: 'absolute',
                bottom: -2,
                right: -2,
                width: 24,
                height: 24,
                borderRadius: '50%',
                background: '#111827',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 12,
                cursor: uploadingPhoto ? 'default' : 'pointer',
                border: '2px solid #fff',
              }}
            >
              {uploadingPhoto ? '…' : '✎'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={changePhoto}
                disabled={uploadingPhoto}
                style={{ display: 'none' }}
              />
            </label>
          )}
        </div>
        <div style={{ flex: 1 }}>
          <h3 style={{ marginBottom: 4 }}>{data.name}</h3>
          <div className="sub">
            {data.role} · <span className={`pill ${data.status === 'active' ? 'done' : 'todo'}`}>{data.status}</span>
          </div>
          {data.profile?.designation && (
            <div className="sub" style={{ marginTop: 2 }}>{data.profile.designation}</div>
          )}
          <div className="sub" style={{ marginTop: 4 }}>{data.email}</div>
        </div>
        {!data.isSelf && (
          <button className="btn" disabled={starting} onClick={startChat}>
            {starting ? 'Opening…' : 'Chat'}
          </button>
        )}
        {data.isSelf && !editing && (
          <button className="btn ghost" onClick={() => setEditing(true)}>Edit profile</button>
        )}
      </div>

      {editing ? (
        <div className="card span-12">
          <h3>Edit your profile</h3>
          <div className="sub">Name and email are managed by your organization's admin — everything below is yours to edit.</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginTop: 12 }}>
            <div>
              <label>Phone number</label>
              <input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
            </div>
            <div>
              <label>Blood group</label>
              <select value={draft.bloodGroup} onChange={(e) => setDraft({ ...draft, bloodGroup: e.target.value })}>
                <option value="">— not set —</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Date of birth</label>
              <input type="date" value={draft.dob} onChange={(e) => setDraft({ ...draft, dob: e.target.value })} />
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <label>About yourself</label>
            <textarea
              value={draft.bio}
              maxLength={500}
              rows={4}
              onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
              style={{ width: '100%' }}
            />
          </div>
          <div style={{ marginTop: 14 }}>
            <label>Timeline</label>
            <div className="sub" style={{ marginTop: -4, marginBottom: 6 }}>Career milestones, past roles, anything you'd like on record</div>
            <textarea
              value={draft.timeline}
              maxLength={1000}
              rows={4}
              onChange={(e) => setDraft({ ...draft, timeline: e.target.value })}
              style={{ width: '100%' }}
            />
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn" disabled={saving} onClick={saveProfile}>{saving ? 'Saving…' : 'Save'}</button>
            <button className="btn ghost" disabled={saving} onClick={() => { setEditing(false); load(); }}>Cancel</button>
          </div>
        </div>
      ) : (
        <>
          <div className="card span-8">
            <h3>About</h3>
            <div className="sub">{data.profile?.bio || 'Not added yet.'}</div>
            {data.profile?.timeline && (
              <>
                <h3 style={{ marginTop: 18 }}>Timeline</h3>
                <div className="sub" style={{ whiteSpace: 'pre-wrap' }}>{data.profile.timeline}</div>
              </>
            )}
            <div className="sub" style={{ marginTop: 14 }}>
              Joined on {data.joinedAt ? new Date(data.joinedAt).toLocaleDateString() : '—'}
            </div>
          </div>

          <div className="card span-4">
            <h3>Details</h3>
            {data.profile?.designation && <div className="sub">Designation: {data.profile.designation}</div>}
            {data.profile?.department && <div className="sub" style={{ marginTop: 6 }}>Team: {data.profile.department}</div>}
            {data.profile?.skills?.length > 0 && (
              <div className="sub" style={{ marginTop: 6 }}>Skills: {data.profile.skills.join(', ')}</div>
            )}
            {canSeePersonal ? (
              <>
                <div className="sub" style={{ marginTop: 6 }}>Phone: {data.profile?.phone || '—'}</div>
                <div className="sub" style={{ marginTop: 6 }}>Blood group: {data.profile?.bloodGroup || '—'}</div>
                <div className="sub" style={{ marginTop: 6 }}>
                  Date of birth: {data.profile?.dob ? new Date(data.profile.dob).toLocaleDateString() : '—'}
                </div>
              </>
            ) : (
              <div className="sub" style={{ marginTop: 6 }}>Phone, blood group, and date of birth are only visible to this person, Admin, and HR.</div>
            )}
          </div>

          {data.isSelf && (
            <div className="card span-12">
              <h3>Security</h3>
              <div className="sub" style={{ marginTop: -2, marginBottom: 12 }}>
                Change the password you use to log in.
              </div>

              {pwSuccess && !changingPw && (
                <div className="sub" style={{ color: '#16a34a', marginBottom: 10 }}>Password updated.</div>
              )}

              {!changingPw ? (
                <button className="btn ghost" onClick={() => { setChangingPw(true); setPwSuccess(false); }}>
                  Reset password
                </button>
              ) : (
                <form onSubmit={changePassword} noValidate style={{ maxWidth: 360 }}>
                  <label htmlFor="pw-current">Current password</label>
                  <input
                    id="pw-current"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={pwDraft.currentPassword}
                    onChange={(e) => setPwDraft({ ...pwDraft, currentPassword: e.target.value })}
                  />
                  <label htmlFor="pw-new" style={{ marginTop: 10, display: 'block' }}>New password (min 10 chars)</label>
                  <input
                    id="pw-new"
                    type="password"
                    minLength={10}
                    required
                    autoComplete="new-password"
                    value={pwDraft.newPassword}
                    onChange={(e) => setPwDraft({ ...pwDraft, newPassword: e.target.value })}
                  />
                  <label htmlFor="pw-confirm" style={{ marginTop: 10, display: 'block' }}>Confirm new password</label>
                  <input
                    id="pw-confirm"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={pwDraft.confirmPassword}
                    onChange={(e) => setPwDraft({ ...pwDraft, confirmPassword: e.target.value })}
                  />
                  <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                    <button className="btn" disabled={pwSaving}>{pwSaving ? 'Saving…' : 'Save new password'}</button>
                    <button
                      type="button"
                      className="btn ghost"
                      disabled={pwSaving}
                      onClick={() => { setChangingPw(false); setPwDraft(emptyPwDraft); setPwErr(''); }}
                    >
                      Cancel
                    </button>
                  </div>
                  {pwErr && <div className="err" role="alert" style={{ marginTop: 10 }}>{pwErr}</div>}
                </form>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
