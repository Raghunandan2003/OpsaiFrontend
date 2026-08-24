import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Landing from './pages/Landing.jsx';
import EmployeeLogin from './pages/EmployeeLogin.jsx';
import AdminLogin from './pages/AdminLogin.jsx';
import MagicLogin from './pages/MagicLogin.jsx';
import CreatePassword from './pages/CreatePassword.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import AppShell, { ROLE_VIEWS } from './components/AppShell.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Tasks from './pages/Tasks.jsx';
import Deadlines from './pages/Deadlines.jsx';
import Approvals from './pages/Approvals.jsx';
import Workload from './pages/Workload.jsx';
import AiAssistant from './pages/AiAssistant.jsx';
import Alerts from './pages/Alerts.jsx';
import Team from './pages/Team.jsx';
import ClientManagement from './pages/ClientManagement.jsx';
import MyProjects from './pages/MyProjects.jsx';
import MyTeam from './pages/MyTeam.jsx';
import People from './pages/People.jsx';
import Calendar from './pages/Calendar.jsx';
import Holidays from './pages/Holidays.jsx';
import Meeting from './pages/Meeting.jsx';
import MeetingRoom from './pages/MeetingRoom.jsx';
import Timesheets from './pages/Timesheets.jsx';
import Reports from './pages/Reports.jsx';
import TeamsManagement from './pages/TeamsManagement.jsx';
import Messages from './pages/Messages.jsx';
import Profile from './pages/Profile.jsx';
import Company from './pages/Company.jsx';

// Small guard so a direct URL visit to a view outside the user's role
// bounces to the dashboard instead of rendering a page with no nav access.
// The backend's permission-code checks are the real enforcement; this just
// keeps the UI consistent with what the sidebar shows.
function RoleRoute({ view, role, children }) {
  const allowed = ROLE_VIEWS[role] || ROLE_VIEWS.Employee;
  if (!allowed.includes(view)) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  const { isAuthed, session } = useAuth();
  const location = useLocation();

  // Reachable whether or not the browser already has a session — e.g. an
  // Admin testing an invite in the same browser they're logged in with.
  // The page itself clears any existing session, redeems the token, then
  // navigates to /dashboard on success — so this branch only needs to
  // handle the "still working on it" state, not post-login routing.
  // Reachable regardless of auth state, same reasoning as /auth/magic below —
  // neither of these establishes/depends on a session, so they shouldn't get
  // swallowed by the authed or unauthed route sets.
  if (location.pathname === '/auth/magic' || location.pathname === '/auth/reset') {
    return (
      <Routes>
        <Route path="/auth/magic" element={<MagicLogin />} />
        <Route path="/auth/reset" element={<ResetPassword />} />
      </Routes>
    );
  }

  if (!isAuthed) {
    return (
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login/employee" element={<EmployeeLogin />} />
        <Route path="/login/admin" element={<AdminLogin />} />
        <Route path="/auth/magic" element={<MagicLogin />} />
        <Route path="/auth/reset" element={<ResetPassword />} />
        <Route path="/auth/forgot-password" element={<ForgotPassword />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  // A first-time magic-link login lands here with mustChangePassword still
  // true (see MagicLogin.jsx / auth.service.js#verifyMagicLoginOtp). Force
  // the create-password screen ahead of everything else in the app until
  // they've set one — otherwise a direct URL visit (or back-button) could
  // skip past it into the dashboard.
  if (session.user?.mustChangePassword) {
    return (
      <Routes>
        <Route path="*" element={<CreatePassword />} />
      </Routes>
    );
  }

  const role = session.user?.role;

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/tasks" element={<Tasks />} />
        <Route path="/deadlines" element={<RoleRoute view="deadlines" role={role}><Deadlines /></RoleRoute>} />
        <Route path="/approvals" element={<RoleRoute view="approvals" role={role}><Approvals /></RoleRoute>} />
        <Route path="/workload" element={<RoleRoute view="workload" role={role}><Workload /></RoleRoute>} />
        <Route path="/ai" element={<RoleRoute view="ai" role={role}><AiAssistant /></RoleRoute>} />
        <Route path="/alerts" element={<RoleRoute view="alerts" role={role}><Alerts /></RoleRoute>} />
        <Route path="/team" element={<RoleRoute view="team" role={role}><Team /></RoleRoute>} />
        <Route path="/clients" element={<RoleRoute view="clients" role={role}><ClientManagement /></RoleRoute>} />
        <Route path="/myprojects" element={<RoleRoute view="myprojects" role={role}><MyProjects /></RoleRoute>} />
        <Route path="/myteam" element={<RoleRoute view="myteam" role={role}><MyTeam /></RoleRoute>} />
        <Route path="/people" element={<RoleRoute view="people" role={role}><People /></RoleRoute>} />
        <Route path="/calendar" element={<RoleRoute view="calendar" role={role}><Calendar /></RoleRoute>} />
        <Route path="/holidays" element={<RoleRoute view="holidays" role={role}><Holidays /></RoleRoute>} />
        <Route path="/meeting" element={<RoleRoute view="meeting" role={role}><Meeting /></RoleRoute>} />
        <Route path="/meeting/room/:roomId" element={<RoleRoute view="meeting" role={role}><MeetingRoom /></RoleRoute>} />
        <Route path="/timesheets" element={<RoleRoute view="timesheets" role={role}><Timesheets /></RoleRoute>} />
        <Route path="/reports" element={<RoleRoute view="reports" role={role}><Reports /></RoleRoute>} />
        <Route path="/teamsmgmt" element={<RoleRoute view="teamsmgmt" role={role}><TeamsManagement /></RoleRoute>} />
        <Route path="/messages" element={<RoleRoute view="messages" role={role}><Messages /></RoleRoute>} />
        <Route path="/company" element={<RoleRoute view="company" role={role}><Company /></RoleRoute>} />
        <Route path="/profile/:id" element={<Profile />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AppShell>
  );
}
