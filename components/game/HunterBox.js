'use client';
import Targets from '@/components/common/Targets';

export default function HunterBox({ state, act, secs }) {
  const p = state.pending;
  if (!p) return null;
  const hunter = state.players.find((x) => x.num === p.num);
  if (!p.mustShoot) {
    return <div className="notice">🏹 {hunter ? hunter.name : 'The Hunter'} is taking a last shot… ({secs}s)</div>;
  }
  // The player under the Old Hag's pox is away from the village, so they are safe from the shot.
  const targets = state.players.filter((x) => x.alive && !x.isGM && !x.exiled);
  return (
    <section className="card" style={{ borderColor: 'var(--accent)' }}>
      <h3>🏹 Take your last shot ({secs}s)</h3>
      <p className="muted">You are dying. Take one player with you, or spare everyone.</p>
      <Targets players={targets} onPick={(num) => act('hunterShoot', { target: num })} />
      <button className="btn ghost" onClick={() => act('hunterShoot', { target: 0 })}>Spare everyone</button>
    </section>
  );
}
