'use client';
import { buildDeck } from '@/shared/deck';

// Adds up each role's village-impact points for a given player count (the game balance).
export default function BalanceMeter({ roles, players, wolves = 'auto' }) {
  const d = buildDeck(roles, players, wolves);
  if (d.error) return <p className="error" style={{ marginTop: 0 }}>{d.error}</p>;
  const b = d.balance;
  const verdict = Math.abs(b) <= 2 ? 'Balanced' : b > 0 ? 'Favours the village' : 'Favours the werewolves';
  const pct = Math.max(0, Math.min(100, 50 + b * 2.5));
  return (
    <div className="balance">
      <div className="row between">
        <span><b>Balance at {players} players:</b> {b > 0 ? `+${b}` : b}</span>
        <span className="chip">{verdict}</span>
      </div>
      <div className="meter" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
      <p className="muted small" style={{ margin: '8px 0 0' }}>
        {d.wolves} {d.wolves === 1 ? 'werewolf' : 'werewolves'}, {d.specials.length} special {d.specials.length === 1 ? 'role' : 'roles'}, {d.villagers} {d.villagers === 1 ? 'villager' : 'villagers'}. Role points add up: negative points help the wolves, positive points help the village.
      </p>
    </div>
  );
}
