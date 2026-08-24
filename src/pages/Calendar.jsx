import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext.jsx';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function ymd(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

// Builds a 6-week (42-day) grid for the given month, padded with the
// trailing days of the previous month and the leading days of the next —
// the standard "big calendar" month layout.
function buildMonthGrid(year, month) {
  const firstOfMonth = new Date(year, month, 1);
  const gridStart = new Date(year, month, 1 - firstOfMonth.getDay());
  const days = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    days.push(d);
  }
  return days;
}

export default function Calendar() {
  const { session } = useAuth();
  const myId = session.user?.id;
  const today = startOfDay(new Date());
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [holidays, setHolidays] = useState(null);
  const [tasks, setTasks] = useState(null);
  const [meetings, setMeetings] = useState(null);
  const [leaves, setLeaves] = useState(null);
  const [err, setErr] = useState('');
  const [selected, setSelected] = useState(today);

  const load = async () => {
    setErr('');
    try {
      // Deadlines on the calendar are always just the logged-in person's
      // own assigned tasks — even for Admin/Manager, who otherwise have
      // task.view_all and would see every open task in the org here
      // (GET /tasks with no filter). Explicitly scoping to assigneeId
      // keeps this a personal schedule view; see Deadlines.jsx for the
      // org-wide equivalent that's intentionally role-scoped instead.
      const [holidayRes, taskRes, meetingRes, leaveRes] = await Promise.all([
        api('/holidays'),
        myId ? api(`/tasks?assigneeId=${encodeURIComponent(myId)}`) : Promise.resolve([]),
        api('/meetings'),
        api('/leaves'),
      ]);
      setHolidays(holidayRes.holidays);
      setTasks(taskRes);
      setMeetings(meetingRes);
      setLeaves(leaveRes);
    } catch (error) {
      setErr(error.message);
      setHolidays([]);
      setTasks([]);
      setMeetings([]);
      setLeaves([]);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId]);

  const holidayByDate = useMemo(() => {
    const map = {};
    (holidays || []).forEach((h) => {
      const key = ymd(new Date(h.date));
      (map[key] = map[key] || []).push(h);
    });
    return map;
  }, [holidays]);

  const tasksByDate = useMemo(() => {
    const map = {};
    (tasks || []).forEach((t) => {
      if (!t.dueDate || t.status === 'done') return;
      const key = ymd(new Date(t.dueDate));
      (map[key] = map[key] || []).push(t);
    });
    return map;
  }, [tasks]);

  // Meetings the API already scopes to "you're a participant" (see GET
  // /meetings) — for a Manager that's meetings they scheduled with their
  // own reports, for an Employee it's meetings they were personally
  // invited to. So the calendar naturally only ever shows a team's own
  // meetings, never the whole org's, with no extra filtering needed here.
  const meetingsByDate = useMemo(() => {
    const map = {};
    (meetings || []).forEach((m) => {
      if (m.status === 'cancelled') return;
      const when = m.scheduledAt || m.startedAt || m.createdAt;
      if (!when) return;
      const key = ymd(new Date(when));
      (map[key] = map[key] || []).push(m);
    });
    return map;
  }, [meetings]);

  // Approved leave, scoped server-side already (see GET /leaves) — a Team
  // Lead gets their own reports' leave here, so it just needs spreading
  // across every day the leave covers, not filtering again here.
  const leavesByDate = useMemo(() => {
    const map = {};
    (leaves || []).forEach((l) => {
      const start = startOfDay(new Date(l.startDate));
      const end = startOfDay(new Date(l.endDate));
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const key = ymd(d);
        (map[key] = map[key] || []).push(l);
      }
    });
    return map;
  }, [leaves]);

  const days = useMemo(() => buildMonthGrid(cursor.getFullYear(), cursor.getMonth()), [cursor]);

  const goPrevMonth = () => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1));
  const goNextMonth = () => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1));
  const goToday = () => {
    setCursor(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelected(today);
  };

  const selectedKey = ymd(selected);
  const selectedHolidays = holidayByDate[selectedKey] || [];
  const selectedTasks = tasksByDate[selectedKey] || [];
  const selectedMeetings = meetingsByDate[selectedKey] || [];
  const selectedLeaves = leavesByDate[selectedKey] || [];

  const upcomingHolidays = useMemo(
    () => (holidays || []).filter((h) => startOfDay(new Date(h.date)) >= today).slice(0, 6),
    [holidays, today]
  );

  const loading = holidays === null || tasks === null || meetings === null || leaves === null;

  return (
    <div className="grid">
      <div className="card span-8">
        <div className="calendar-head">
          <div>
            <h3 style={{ margin: 0 }}>{MONTH_NAMES[cursor.getMonth()]} {cursor.getFullYear()}</h3>
            <div className="sub" style={{ margin: '4px 0 0' }}>Team meetings, leave and non-working days, plus your own task deadlines</div>
          </div>
          <div className="calendar-nav">
            <button type="button" className="btn ghost" onClick={goPrevMonth}>‹ Prev</button>
            <button type="button" className="btn ghost" onClick={goToday}>Today</button>
            <button type="button" className="btn ghost" onClick={goNextMonth}>Next ›</button>
          </div>
        </div>

        {loading ? (
          <div className="empty">Loading…</div>
        ) : (
          <>
            <div className="calendar-grid calendar-weekdays">
              {WEEKDAYS.map((w) => (
                <div key={w} className="calendar-weekday">{w}</div>
              ))}
            </div>
            <div className="calendar-grid">
              {days.map((d) => {
                const key = ymd(d);
                const isOtherMonth = d.getMonth() !== cursor.getMonth();
                const isToday = key === ymd(today);
                const isSelected = key === selectedKey;
                const dayHolidays = holidayByDate[key] || [];
                const dayTasks = tasksByDate[key] || [];
                const dayMeetings = meetingsByDate[key] || [];
                const dayLeaves = leavesByDate[key] || [];
                const classes = ['calendar-cell'];
                if (isOtherMonth) classes.push('other-month');
                if (isToday) classes.push('today');
                if (isSelected) classes.push('selected');
                if (dayHolidays.length) classes.push('holiday');
                return (
                  <button
                    type="button"
                    key={key}
                    className={classes.join(' ')}
                    onClick={() => setSelected(d)}
                  >
                    <span className="calendar-daynum">{d.getDate()}</span>
                    {dayHolidays.slice(0, 1).map((h) => (
                      <span key={h.id} className="calendar-holiday-tag">{h.title}</span>
                    ))}
                    {dayMeetings.slice(0, 1).map((m) => (
                      <span key={m.id} className="calendar-meeting-tag">{m.title}</span>
                    ))}
                    {dayMeetings.length > 1 && (
                      <span className="calendar-meeting-tag more">+{dayMeetings.length - 1} more meeting{dayMeetings.length - 1 === 1 ? '' : 's'}</span>
                    )}
                    {dayLeaves.slice(0, 1).map((l) => (
                      <span key={l.id} className="calendar-leave-tag">{l.userName} on leave</span>
                    ))}
                    {dayLeaves.length > 1 && (
                      <span className="calendar-leave-tag more">+{dayLeaves.length - 1} more on leave</span>
                    )}
                    {dayTasks.slice(0, 1).map((t) => (
                      <span key={(t._id || t.id) + '-deadline'} className="calendar-deadline-tag" title={t.title}>
                        {t.title}
                      </span>
                    ))}
                    {dayTasks.length > 1 && (
                      <span className="calendar-deadline-tag more">+{dayTasks.length - 1} more deadline{dayTasks.length - 1 === 1 ? '' : 's'}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}
        <div className="err">{err}</div>
      </div>

      <div className="card span-4">
        <h3>{selected.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
        <div className="sub">{ymd(selected) === ymd(today) ? 'Today' : ''}</div>

        {selectedHolidays.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            {selectedHolidays.map((h) => (
              <div key={h.id} className="pill done" style={{ marginRight: 6, marginBottom: 6 }}>{h.title}</div>
            ))}
            <div className="sub" style={{ marginTop: 6 }}>Company non-working day</div>
          </div>
        )}

        {selectedMeetings.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {selectedMeetings.map((m) => (
              <div key={m.id} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--blue-100)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{m.title}</div>
                <div style={{ marginTop: 4, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className={`pill ${m.status === 'live' ? 'in_progress' : m.status === 'ended' ? 'low' : 'todo'}`}>
                    {m.status === 'live' ? 'Live' : m.status === 'ended' ? 'Ended' : 'Scheduled'}
                  </span>
                  {m.scheduledAt && (
                    <span className="sub" style={{ margin: 0 }}>
                      {new Date(m.scheduledAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                    </span>
                  )}
                  {m.status === 'live' && (
                    <Link to={`/meeting/room/${m.roomId}`} className="btn" style={{ padding: '3px 10px', fontSize: 11.5 }}>Join</Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {selectedLeaves.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {selectedLeaves.map((l) => (
              <div key={l.id} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--warning-bg)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{l.userName} — on leave</div>
                <div className="sub" style={{ margin: '4px 0 0' }}>
                  {l.reason} · {new Date(l.startDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  {' – '}
                  {new Date(l.endDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </div>
              </div>
            ))}
          </div>
        )}

        {selectedTasks.length === 0 && selectedHolidays.length === 0 && selectedMeetings.length === 0 && selectedLeaves.length === 0 ? (
          <div className="empty">Nothing scheduled on this day.</div>
        ) : selectedTasks.length > 0 ? (
          <div style={{ marginBottom: 16 }}>
            <h4 style={{ fontSize: 13, margin: '0 0 8px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.3px' }}>
              Deadlines · {selectedTasks.length}
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {selectedTasks.map((t) => (
                <div key={t._id || t.id} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--panel-2)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{t.title}</div>
                  <div style={{ marginTop: 4, display: 'flex', gap: 6 }}>
                    <span className={`pill ${t.priority}`}>{t.priority}</span>
                    <span className={`pill ${t.status}`}>{t.status.replace('_', ' ')}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <h4 style={{ fontSize: 13, margin: '20px 0 10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.3px' }}>
          Upcoming non-working days
        </h4>
        {upcomingHolidays.length === 0 ? (
          <div className="empty">None on the calendar yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {upcomingHolidays.map((h) => (
              <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                <span>{h.title}</span>
                <span style={{ color: 'var(--muted)' }}>{new Date(h.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
              </div>
            ))}
          </div>
        )}
        <Link to="/holidays" className="btn ghost" style={{ display: 'inline-block', marginTop: 14, textAlign: 'center' }}>
          View all non-working days
        </Link>
      </div>
    </div>
  );
}
