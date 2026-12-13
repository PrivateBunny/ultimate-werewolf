'use client';
import { ROLES } from '@/shared/roles';

export default function PlayerList({ state, act, canKick }) {
  const inGame = state.phase !== 'LOBBY';
  const alive = state.players.filter((p) => p.alive).length;
  return (
    <section className="card">
      <h3>{inGame ? `Villagers (${alive} alive)` : `Players (${state.players.length}/${state.settings.maxPlayers})`}</h3>
      <ul className="plist">
        {state.players.map((p) => (
          <li key={p.num} className={p.alive ? '' : 'dead'}>
            <span className="avatar">{p.name[0].toUpperCase()}</span>
            <span className="pname">{p.name}{p.num === state.me.num ? ' (you)' : ''}</span>
            {p.isHost && <span className="chip" title="Host">👑 Host</span>}
            {inGame && p.role && <span className="chip" title={ROLES[p.role].name}>{ROLES[p.role].emoji} {ROLES[p.role].name}</span>}
            {inGame && !p.alive && !p.role && <span className="chip">💀</span>}
            <span className={`dot${p.connected ? '' : ' off'}`} title={p.connected ? 'Online' : 'Offline'} />
            {canKick && p.num !== state.me.num && (
              <button className="btn ghost small" onClick={() => act('kick', { num: p.num })}>Remove</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
