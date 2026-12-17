'use client';
import { ROLES, ROLE_ORDER, TEAM_LABELS } from '@/shared/roles';

const fmtPoints = (p) => (p > 0 ? `+${p}` : p < 0 ? `−${Math.abs(p)}` : '0');

// Checkbox grid of every selectable role, grouped by team, with each role's village impact points.
export default function RolePicker({ roles, onToggle }) {
  return (
    <div>
      {Object.keys(TEAM_LABELS).map((team) => (
        <div key={team} style={{ marginTop: 14 }}>
          <h3 style={{ fontSize: '1.05rem', marginBottom: 8 }}>{TEAM_LABELS[team]}</h3>
          <div className="roles">
            {ROLE_ORDER.filter((id) => ROLES[id].team === team).map((id) => {
              const r = ROLES[id];
              const on = roles.includes(id);
              return (
                <label key={id} className={`role-opt${on ? ' on' : ''}${r.required ? ' locked' : ''}`}>
                  <input type="checkbox" checked={on} disabled={r.required} onChange={() => onToggle(id)} />
                  <span className="em">{r.emoji}</span>
                  <span style={{ flex: 1 }}>
                    <b>{r.name}</b>{r.required && <span className="muted small"> (required)</span>}
                    <small>{r.desc}</small>
                  </span>
                  <span className={`pts ${r.points < 0 ? 'neg' : 'pos'}`} title="Impact on the village">{fmtPoints(r.points)}</span>
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
