'use client';
import Targets from '@/components/common/Targets';

export default function HunterBox({ state, act, secs }) {
  const p = state.pending;
  if (!p) return null;
  const hunter = state.players.find((x) => x.num === p.num);
  if (!p.mustShoot) {
    return <div className="notice">🏹 {hunter ? hunter.name : 'The Hunter'} is taking a last shot… ({secs}s)</div>;
  }
  return (
    <section className="card" style={{ borderColor: 'var(--accent)' }}>
      <h3>🏹 Take your last shot ({secs}s)</h3>
      <p className="muted">You are dying, but you can take one player with you.</p>
      <Targets players={state.players.filter((x) => x.alive)} onPick={(num) => act('hunterShoot', { target: num })} />
    </section>
  );
}
