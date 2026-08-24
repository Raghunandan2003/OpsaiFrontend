import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function Workload() {
  const [wl, setWl] = useState(null);

  useEffect(() => {
    api('/resources/workload').catch(() => []).then(setWl);
  }, []);

  return (
    <div className="grid">
      <div className="card span-12">
        <h3>Capacity vs. allocation</h3>
        <div className="sub">Utilization over 100% is flagged</div>
        {wl === null ? (
          <div className="empty">Loading…</div>
        ) : wl.length ? (
          wl.map((w) => {
            const pct = w.utilization_pct;
            const clamped = Math.min(pct, 130);
            return (
              <div className="util-row" key={w.employee.id}>
                <div className="util-name">{w.employee.name}</div>
                <div className="util-track">
                  <div className={`util-fill ${pct > 100 ? 'over' : ''}`} style={{ width: `${Math.min(clamped, 100)}%` }}></div>
                </div>
                <div className="util-pct">{pct}%</div>
              </div>
            );
          })
        ) : (
          <div className="empty">No active employees to show yet.</div>
        )}
      </div>
    </div>
  );
}
