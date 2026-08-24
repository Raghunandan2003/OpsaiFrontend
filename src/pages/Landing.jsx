import React from 'react';
import { Link } from 'react-router-dom';

const MODULES = [
  { code: 'TSK', title: 'Task & Project Tracking', body: 'Kanban-style task boards with owners, priorities, and status pills across every project in the org.' },
  { code: 'APR', title: 'Approval Chains', body: 'Multi-step approval requests with a clear audit trail — submit, route, and act in one place.' },
  { code: 'WLD', title: 'Workload & Allocation', body: 'See utilization per person at a glance and rebalance before anyone is overbooked.' },
  { code: 'AI', title: 'AI Assistant', body: 'Ask natural-language questions about tasks, workload, and approvals — scoped to your role and org.' },
  { code: 'TSH', title: 'Timesheets', body: 'Employees submit hours, managers approve them, and reports roll them up automatically.' },
  { code: 'RBAC', title: 'Alerts & Access Control', body: 'Two platform entry points — Admin and Employee — each backed by permission codes and a full audit log.' },
];

const BENEFITS = [
  {
    stat: '4.5 hrs',
    label: 'saved per manager, weekly',
    title: 'No more status-update meetings',
    body: 'Task status, workload, and approvals live in one platform — managers see the real picture without chasing anyone for an update.',
  },
  {
    stat: '1 login',
    label: 'per person, role-aware',
    title: 'Right access, automatically',
    body: 'Admins see the whole org; Employees see their own work. No spreadsheets shared by mistake, no manual permission juggling.',
  },
  {
    stat: '100%',
    label: 'of approvals traced',
    title: 'Every decision has a paper trail',
    body: 'Approval chains and an audit log mean you can always answer "who approved this, and when" — without digging through email.',
  },
  {
    stat: '0',
    label: 'spreadsheets to reconcile',
    title: 'One source of truth',
    body: 'Tasks, timesheets, workload and alerts read from the same data — so reports roll up automatically instead of being rebuilt by hand.',
  },
];

const HOW_IT_WORKS = [
  { step: '01', title: 'Admin creates the org', body: 'Sign up once, invite your team, and set who can see and do what — permission codes, not guesswork.' },
  { step: '02', title: 'Team works from one platform', body: 'Employees log tasks, hours, and requests; managers track workload and clear approvals in the same place.' },
  { step: '03', title: 'Leadership sees it live', body: 'Utilization, alerts, and reports update automatically — no end-of-week rollup, no chasing spreadsheets.' },
];

const CONSOLE_ROWS = [
  { label: 'Task board', value: '18 open', state: 'ok' },
  { label: 'Approvals queue', value: '3 pending', state: 'warn' },
  { label: 'Team utilization', value: '82%', state: 'ok' },
  { label: 'Alerts', value: '1 active', state: 'warn' },
];

export default function Landing() {
  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="brand"><span className="dot"></span> OpsAI</div>
        <nav className="landing-nav-links">
          <a href="#modules">Modules</a>
          <a href="#benefits">Why OpsAI</a>
          <a href="#access">Access</a>
        </nav>
        <div className="landing-nav-cta">
          <Link className="btn ghost" to="/login/employee">Employee login</Link>
          <Link className="btn" to="/login/admin">Admin login</Link>
        </div>
      </header>

      <div className="landing-hero-band">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <div className="eyebrow">Operations platform</div>
            <h1>One platform. Two logins. Zero spreadsheet sprawl.</h1>
            <p className="landing-sub">
              OpsAI runs tasks, approvals, workload, and timesheets from a single
              role-aware platform. Admins get full control of the org and the team
              roster; Employees get a focused view of their own work.
            </p>
            <div className="landing-cta-row">
              <Link className="btn" to="/login/admin">Admin login →</Link>
              <Link className="btn ghost" to="/login/employee">Employee login</Link>
            </div>
            <div className="landing-access-note">
              <span className="pill ok">ADMIN</span> full org control, add &amp; manage employees
              <span className="sep">/</span>
              <span className="pill warn">EMPLOYEE</span> scoped to their own tasks &amp; timesheets
            </div>
          </div>

          <div className="landing-hero-panel" aria-hidden="true">
            <div className="panel-titlebar">
              <span className="tb-dot green"></span>
              <span className="tb-path">Operations overview</span>
            </div>
            <div className="panel-body">
              {CONSOLE_ROWS.map((r) => (
                <div className="panel-row" key={r.label}>
                  <span className={`status-dot ${r.state}`}></span>
                  <span className="panel-label">{r.label}</span>
                  <span className="panel-value">{r.value}</span>
                </div>
              ))}
              <div className="panel-divider"></div>
              <div className="panel-row">
                <span className="status-dot ok"></span>
                <span className="panel-label">Session security</span>
                <span className="panel-value mono">RBAC · Argon2 · JWT</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <section id="modules" className="landing-section">
        <div className="section-head">
          <div className="eyebrow">Modules · 06</div>
          <h2>Everything ops needs, nothing it doesn't</h2>
          <p className="landing-sub center">Six modules, one permission model. Nothing bolted on, nothing missing.</p>
        </div>
        <div className="grid landing-features">
          {MODULES.map((f, i) => (
            <div key={f.title} className="card span-4 module-card">
              <div className="module-card-top">
                <span className="module-code">{f.code}</span>
                <span className="module-index">{String(i + 1).padStart(2, '0')}</span>
              </div>
              <h3>{f.title}</h3>
              <div className="sub">{f.body}</div>
            </div>
          ))}
        </div>
      </section>

      <section id="benefits" className="landing-section landing-benefits">
        <div className="section-head">
          <div className="eyebrow">Why teams switch</div>
          <h2>Built to save operations teams real hours</h2>
          <p className="landing-sub center">
            OpsAI replaces the spreadsheet-plus-Slack-plus-email routine most
            ops teams run on today, with one platform that stays in sync by
            itself.
          </p>
        </div>
        <div className="grid landing-benefit-grid">
          {BENEFITS.map((b) => (
            <div key={b.title} className="card span-6 benefit-card">
              <div className="benefit-stat-row">
                <span className="benefit-stat">{b.stat}</span>
                <span className="benefit-stat-label">{b.label}</span>
              </div>
              <h3>{b.title}</h3>
              <div className="sub">{b.body}</div>
            </div>
          ))}
        </div>

        <div className="how-it-works">
          <div className="eyebrow" style={{ marginBottom: 24 }}>How it works</div>
          <div className="how-steps">
            {HOW_IT_WORKS.map((s) => (
              <div key={s.step} className="how-step">
                <span className="how-step-num">{s.step}</span>
                <h4>{s.title}</h4>
                <p>{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="access" className="landing-section landing-access">
        <div className="section-head">
          <div className="eyebrow">Access · RBAC</div>
          <h2>Built on permission codes, not guesswork</h2>
          <p className="landing-sub center">
            Every action checks a permission code, not a role name — so the Admin
            login can create employees and see the whole org, while the Employee
            login stays scoped to their own work.
          </p>
        </div>

        <div className="access-cards">
          <div className="access-card admin">
            <div className="access-card-head">
              <span className="status-dot ok"></span>
              <h3>Admin</h3>
              <span className="access-tag">Top-level</span>
            </div>
            <div className="sub">Full control of the org and the team roster.</div>
            <table className="perm-table">
              <tbody>
                <tr><td>Add &amp; manage employees</td><td className="perm-yes">✓</td></tr>
                <tr><td>Assign roles &amp; permissions</td><td className="perm-yes">✓</td></tr>
                <tr><td>View every task, approval &amp; timesheet</td><td className="perm-yes">✓</td></tr>
                <tr><td>Full audit log</td><td className="perm-yes">✓</td></tr>
              </tbody>
            </table>
            <Link className="btn" to="/login/admin">Admin login →</Link>
          </div>
          <div className="access-card employee">
            <div className="access-card-head">
              <span className="status-dot warn"></span>
              <h3>Employee</h3>
              <span className="access-tag">Scoped</span>
            </div>
            <div className="sub">A focused view of their own work only.</div>
            <table className="perm-table">
              <tbody>
                <tr><td>Update owned tasks</td><td className="perm-yes">✓</td></tr>
                <tr><td>Submit approvals &amp; timesheets</td><td className="perm-yes">✓</td></tr>
                <tr><td>Check workload &amp; alerts</td><td className="perm-yes">✓</td></tr>
                <tr><td>Add or manage employees</td><td className="perm-no">—</td></tr>
              </tbody>
            </table>
            <Link className="btn ghost" to="/login/employee">Employee login →</Link>
          </div>
        </div>

        <div className="landing-badges">
          <span className="badge">Argon2</span>
          <span className="badge">JWT auth</span>
          <span className="badge">RBAC</span>
          <span className="badge">Audit trail</span>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="brand"><span className="dot"></span> OpsAI</div>
        <div className="sub">© 2026 OpsAI. Operations management, done right.</div>
      </footer>
    </div>
  );
}
