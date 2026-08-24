import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api, FILES_BASE } from '../lib/api';
import { getSocket } from '../lib/socket';
import Avatar from './Avatar.jsx';

// The backend role is still called "Manager" (see backend/src/config/permissions.js) —
// the UI just presents it as "Team Lead" everywhere a human reads it.
export const ROLE_LABELS = {
  Admin: 'Admin',
  Manager: 'Team Lead',
  HR: 'HR',
  Employee: 'Employee',
  Client: 'Client',
  Vendor: 'Vendor',
};

const NAV_ITEMS = [
  { view: 'dashboard', label: 'Dashboard', key: '01' },
  { view: 'tasks', label: { Admin: 'Task Update', Manager: 'Assign Tasks', default: 'Tasks' }, key: '02' },
  { view: 'deadlines', label: 'Deadlines', key: '03' },
  { view: 'myteam', label: 'My Team', key: '04' },
  // HR gets 'people' instead of 'myteam' — see ROLE_VIEWS.HR below — an
  // org-wide, read-only roster rather than one team lead's direct reports.
  { view: 'people', label: 'People', key: '04a' },
  // Admin/HR-only roster of Client-role users and their project — see
  // ROLE_VIEWS below.
  { view: 'clients', label: 'Client Management', key: '04a1' },
  // Client-only: their own project(s), team size vs. what they've asked
  // for, and the entry point for raising a resource_request.
  { view: 'myprojects', label: 'My Projects', key: '04a2' },
  { view: 'calendar', label: 'Calendar', key: '04b' },
  { view: 'meeting', label: 'Meetings', key: '04c' },
  // Org-wide public holidays / company-closed days — every role gets this
  // (see ROLE_VIEWS below); only Admin/HR can add or edit entries, enforced
  // server-side in holidays.routes.js.
  { view: 'holidays', label: 'Non-Working Days', key: '04d' },
  { view: 'timesheets', label: 'Timesheets', key: '05' },
  { view: 'workload', label: 'Resource Management', key: '06' },
  { view: 'reports', label: { Admin: 'Operations Management', Manager: 'My Reports', default: 'Reports' }, key: '07' },
  { view: 'team', label: 'Employee Management', key: '08' },
  { view: 'teamsmgmt', label: 'Teams Management', key: '09' },
  { view: 'approvals', label: 'Approvals', key: '10' },
  { view: 'messages', label: 'Messages', key: '11' },
  { view: 'ai', label: 'AI Assistant', key: '12' },
  { view: 'alerts', label: 'Alerts', key: '13' },
  // Established/anniversary date + general "about" is shown to every
  // role (see ROLE_VIEWS below); the confidential-notes section within
  // the page itself is further restricted to Admin/HR by the backend.
  { view: 'company', label: 'Company', key: '14' },
];

// Mirrors backend/src/config/permissions.js DEFAULT_ROLE_PERMISSIONS plus the
// new team/messaging endpoints. This is UI-level filtering only — the
// backend still enforces permission codes (and role checks on the new
// endpoints) on every request regardless of what's shown here.
// 'holidays' (Non-Working Days) is added to every role below — the whole
// point of the org's public-holiday calendar is that every employee, plus
// Client/Vendor users working with the org, can see when it's closed.
// Only Admin/HR get write access to it, enforced server-side.
export const ROLE_VIEWS = {
  Admin: ['dashboard', 'tasks', 'deadlines', 'timesheets', 'workload', 'reports', 'team', 'clients', 'teamsmgmt', 'approvals', 'messages', 'ai', 'alerts', 'company', 'holidays'],
  Manager: ['dashboard', 'tasks', 'deadlines', 'myteam', 'calendar', 'meeting', 'messages', 'reports', 'approvals', 'ai', 'alerts', 'company', 'holidays'],
  // HR: 'people' (org-wide roster) instead of 'myteam', and no 'tasks' or
  // 'deadlines' — those are task-assignment views HR doesn't need since
  // HR's job here is org-wide people visibility + leave approvals, not
  // task management. 'clients' (Client Management) is shared with Admin —
  // see clients.routes.js#requireClientManager.
  HR: ['dashboard', 'people', 'clients', 'calendar', 'meeting', 'messages', 'reports', 'approvals', 'ai', 'alerts', 'company', 'holidays'],
  Employee: ['dashboard', 'tasks', 'deadlines', 'myteam', 'calendar', 'meeting', 'approvals', 'messages', 'alerts', 'company', 'holidays'],
  // Client: 'myprojects' (their own project + resource requests) plus
  // calendar/meeting/approvals so a requirement they raise, and any
  // meeting they're invited to about it, all live in the same place a
  // Manager/Admin would use to act on it. 'alerts' so they can actually
  // see the approved/rejected notice notifyRequester() sends once someone
  // acts on their request — without it, the alert exists in the database
  // but the nav badge never polls for it and /alerts redirects away (see
  // RoleRoute in App.jsx), so a Client had no way to see a decision.
  Client: ['dashboard', 'myprojects', 'tasks', 'calendar', 'meeting', 'approvals', 'messages', 'alerts', 'company', 'holidays'],
  Vendor: ['dashboard', 'tasks', 'ai', 'company', 'holidays'],
};

const TITLES = {
  dashboard: 'Dashboard',
  tasks: { Admin: 'Task Update', Manager: 'Assign Tasks', default: 'Tasks' },
  deadlines: 'Deadlines',
  myteam: 'My Team',
  people: 'People',
  clients: 'Client Management',
  myprojects: 'My Projects',
  calendar: 'Calendar',
  meeting: 'Meetings',
  holidays: 'Non-Working Days',
  timesheets: 'Timesheets',
  workload: 'Resource Management',
  reports: { Admin: 'Operations Management', Manager: 'My Reports', default: 'Reports' },
  team: 'Employee Management',
  teamsmgmt: 'Teams Management',
  approvals: 'Approval Management',
  messages: 'Messages',
  company: 'Company',
  profile: 'Profile',
  ai: 'AI Assistant',
  alerts: 'Alerts',
};

function resolveLabel(entry, role) {
  if (!entry) return '';
  if (typeof entry === 'string') return entry;
  return entry[role] || entry.default;
}

export default function AppShell({ children }) {
  const { session, profile, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [org, setOrg] = useState(null);
  const [meetingCount, setMeetingCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [alertCount, setAlertCount] = useState(0);
  const [taskAlertCount, setTaskAlertCount] = useState(0);
  const [approvalAlertCount, setApprovalAlertCount] = useState(0);
  const role = session.user?.role;

  // First path segment only — /profile/<id> should resolve to 'profile',
  // not the whole "profile/<id>" string (which won't match TITLES/NAV_ITEMS).
  const currentView = location.pathname.replace(/^\//, '').split('/')[0] || 'dashboard';

  const refreshOrgBadge = async () => {
    try {
      const data = await api('/orgs/me');
      setOrg(data);
    } catch {
      /* ignore — org badge is non-critical */
    }
  };

  // How many meetings (scheduled or live) the person is invited to — shown
  // as a small red count next to the "Meetings" nav item, same pattern as
  // Messages' unread badge. Skipped entirely for roles that don't get a
  // Meetings nav item in the first place.
  const refreshMeetingCount = async () => {
    if (!(ROLE_VIEWS[role] || ROLE_VIEWS.Employee).includes('meeting')) {
      setMeetingCount(0);
      return;
    }
    try {
      const data = await api('/meetings/count');
      setMeetingCount(data.upcoming || 0);
    } catch {
      /* ignore — nav badge is non-critical */
    }
  };

  // Unread message badge for the "Messages" nav item — same pattern as the
  // Meetings count above. Skipped for roles that don't get Messages at all.
  const refreshUnreadCount = async () => {
    if (!(ROLE_VIEWS[role] || ROLE_VIEWS.Employee).includes('messages')) {
      setUnreadCount(0);
      return;
    }
    try {
      const data = await api('/conversations/unread-count');
      setUnreadCount(data.unread || 0);
    } catch {
      /* ignore — nav badge is non-critical */
    }
  };

  // Unread alert badge for the "Alerts" nav item — e.g. someone getting
  // assigned a task sees a number here right away. Same pattern as the
  // Meetings/Messages counts above.
  const refreshAlertCount = async () => {
    if (!(ROLE_VIEWS[role] || ROLE_VIEWS.Employee).includes('alerts')) {
      setAlertCount(0);
      return;
    }
    try {
      const data = await api('/alerts/unread-count');
      setAlertCount(data.unread || 0);
    } catch {
      /* ignore — nav badge is non-critical */
    }
  };

  // Unread *task_assigned* alert count for the "Tasks" nav item — same data
  // as the Alerts badge above, just narrowed to one type, so someone who
  // just got handed a new task sees it on Tasks too, not only on Alerts.
  // Every role gets Tasks, so no ROLE_VIEWS gate is needed here.
  const refreshTaskAlertCount = async () => {
    try {
      const data = await api('/alerts/unread-count?type=task_assigned');
      setTaskAlertCount(data.unread || 0);
    } catch {
      /* ignore — nav badge is non-critical */
    }
  };

  // Unread approval-related alert count for the "Approvals" nav item —
  // covers both directions: a new request waiting on you as approver
  // (approval_requested) and a decision on something you submitted
  // (approval_decided). Skipped for roles that don't get Approvals at all.
  const refreshApprovalAlertCount = async () => {
    if (!(ROLE_VIEWS[role] || ROLE_VIEWS.Employee).includes('approvals')) {
      setApprovalAlertCount(0);
      return;
    }
    try {
      const data = await api('/alerts/unread-count?type=approval_requested,approval_decided');
      setApprovalAlertCount(data.unread || 0);
    } catch {
      /* ignore — nav badge is non-critical */
    }
  };

  useEffect(() => {
    refreshOrgBadge();
    refreshMeetingCount();
    refreshUnreadCount();
    refreshAlertCount();
    refreshTaskAlertCount();
    refreshApprovalAlertCount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // Live badge: a new message bumps the "Messages" nav count immediately,
  // and reading a thread (which fires message:new to the sender's other
  // tabs too, since loadThreads() re-runs) or a deleted chatroom clears it
  // back down — same live-update pattern as the meeting invite badge above.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onMessage = () => refreshUnreadCount();
    const onDeleted = () => refreshUnreadCount();
    socket.on('message:new', onMessage);
    socket.on('conversation:deleted', onDeleted);
    return () => {
      socket.off('message:new', onMessage);
      socket.off('conversation:deleted', onDeleted);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  // Live badge: a meeting invite that lands while the person is already
  // in the app bumps the count immediately, not just on the next nav click.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onInvite = () => refreshMeetingCount();
    socket.on('meeting:invite', onInvite);
    return () => socket.off('meeting:invite', onInvite);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  // Live badge: getting assigned a task (or reassigned one) bumps the
  // "Alerts" nav count right away — same live-update pattern as the
  // meeting invite badge above.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onAlert = () => {
      refreshAlertCount();
      refreshTaskAlertCount();
      refreshApprovalAlertCount();
    };
    socket.on('alert:new', onAlert);
    return () => socket.off('alert:new', onAlert);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  // Any page that marks alert(s) read (individually or "mark all") fires
  // this so both nav badges drop immediately instead of waiting for the
  // next route change to catch up.
  useEffect(() => {
    const onChanged = () => {
      refreshAlertCount();
      refreshTaskAlertCount();
      refreshApprovalAlertCount();
    };
    window.addEventListener('opsai:alerts-changed', onChanged);
    return () => window.removeEventListener('opsai:alerts-changed', onChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const cap = org?.aiUsage?.ai_query_cap ?? 20;
  const used = org?.aiUsage?.ai_queries_used ?? 0;
  const pct = Math.min(100, (used / cap) * 100);

  const allowedViews = ROLE_VIEWS[role] || ROLE_VIEWS.Employee;
  const visibleNavItems = NAV_ITEMS.filter((item) => allowedViews.includes(item.view));
  const pageTitle = resolveLabel(TITLES[currentView], role) || 'Dashboard';

  return (
    <>
      <aside className="rail">
        <div className="brand">
          {org?.logoUrl ? (
            <img
              src={`${FILES_BASE}${org.logoUrl}`}
              alt={`${org?.name || 'Company'} logo`}
              style={{ width: 20, height: 20, borderRadius: 5, objectFit: 'cover' }}
            />
          ) : (
            <span className="dot"></span>
          )}
          {' '}OpsAI
        </div>
        <nav>
          {visibleNavItems.map((item) => (
            <NavLink key={item.view} to={`/${item.view}`} className={() => (currentView === item.view ? 'active' : '')}>
              <span className="k">{item.key}</span>{resolveLabel(item.label, role)}
              {item.view === 'tasks' && taskAlertCount > 0 && (
                <span className="thread-badge" style={{ marginLeft: 'auto' }}>{taskAlertCount > 99 ? '99+' : taskAlertCount}</span>
              )}
              {item.view === 'approvals' && approvalAlertCount > 0 && (
                <span className="thread-badge" style={{ marginLeft: 'auto' }}>{approvalAlertCount > 99 ? '99+' : approvalAlertCount}</span>
              )}
              {item.view === 'meeting' && meetingCount > 0 && (
                <span className="thread-badge" style={{ marginLeft: 'auto' }}>{meetingCount > 99 ? '99+' : meetingCount}</span>
              )}
              {item.view === 'messages' && unreadCount > 0 && (
                <span className="thread-badge" style={{ marginLeft: 'auto' }}>{unreadCount > 99 ? '99+' : unreadCount}</span>
              )}
              {item.view === 'alerts' && alertCount > 0 && (
                <span className="thread-badge" style={{ marginLeft: 'auto' }}>{alertCount > 99 ? '99+' : alertCount}</span>
              )}
            </NavLink>
          ))}
          {/* Always shown, every role — the only way to reach your own
              Settings/Profile page (name, email, phone, blood group, DOB,
              about, timeline) without already knowing your own user id. */}
          <NavLink to={`/profile/${session.user?.id}`} className={() => (currentView === 'profile' ? 'active' : '')}>
            <span className="k">SET</span>Settings
          </NavLink>
        </nav>
        <div className="rail-foot">
          <div className="quota">AI queries — {used}/{cap}</div>
          <div className="quota-bar"><i style={{ width: `${pct}%` }}></i></div>
          <button className="btn ghost" style={{ width: '100%', marginTop: 14 }} onClick={logout}>Log out</button>
        </div>
      </aside>

      <main>
        <header className="topbar">
          <h1>{pageTitle}</h1>
          <div
            className="who"
            role="button"
            tabIndex={0}
            title="Go to Settings"
            onClick={() => navigate(`/profile/${session.user?.id}`)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') navigate(`/profile/${session.user?.id}`);
            }}
            style={{ cursor: session.user ? 'pointer' : 'default' }}
          >
            <span className="badge">{org?.plan || 'starter'}</span>
            <span>
              {session.user
                ? `${session.user.name} · ${ROLE_LABELS[role] || role}${
                    profile?.profile?.designation ? ` · ${profile.profile.designation}` : ''
                  }`
                : '—'}
            </span>
            {session.user && (
              <Avatar
                name={session.user.name}
                size={28}
                src={profile?.avatarUrl ? `${FILES_BASE}${profile.avatarUrl}` : null}
              />
            )}
          </div>
        </header>
        <div className="content">{children}</div>
      </main>
    </>
  );
}
