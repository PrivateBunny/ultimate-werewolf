'use client';
import { ROLES } from '@/shared/roles';

export default function PlayerList({ state, act, isLobby }) {
  const inGame = state.phase !== 'LOBBY';
  const gm = state.players.find((p) => p.isGM);
  const players = state.players.filter((p) => !p.isGM);
  const alive = players.filter((p) => p.alive).length;
  const amHost = state.me.isHost;

  const row = (p) => (
    <li key={p.num} className={p.alive ? '' : 'dead'}>
      <span className="avatar">{p.name[0].toUpperCase()}</span>
      <span className="pname">{p.name}{p.num === state.me.num ? ' (you)' : ''}</span>
      {state.phase === 'VOTING' && !p.isGM && p.alive && !p.exiled && (
        <input type="checkbox" className="vote-check" checked={!!p.voted} readOnly disabled aria-label={p.voted ? 'Has voted' : 'Has not voted yet'} title={p.voted ? 'Has voted' : 'Has not voted yet'} />
      )}
      {p.isGM && <span className="chip" title="Narrates and controls the game">🎙️ Game Moderator</span>}
      {p.isHost && !p.isGM && <span className="chip" title="Runs the room">👑 Host</span>}
      {inGame && !p.isGM && p.role && <span className="chip" title={ROLES[p.role].name}>{ROLES[p.role].emoji} {ROLES[p.role].name}</span>}
      {inGame && !p.isGM && !p.alive && !p.role && <span className="chip">💀</span>}
      {p.exiled && <span className="chip" title="Struck by the Old Hag's pox">🏚️ Away</span>}
      {p.muted && <span className="chip" title="Silenced by the Spellcaster">🤐 Silenced</span>}
      {!p.isGM && p.inLobby === false && <span className="chip" title="Has not returned to the lobby yet">📖 Reading results</span>}
      <span className={`dot${p.connected ? '' : ' off'}`} title={p.connected ? 'Online' : 'Offline'} />
      {isLobby && amHost && p.num !== state.me.num && (
        <>
          {state.gmEnabled && <button className="btn ghost small" disabled={p.inLobby === false} onClick={() => act('transferGM', { num: p.num })} title="Hand over the Game Moderator role">Make moderator</button>}
          <button className="btn ghost small" onClick={() => act('kick', { num: p.num })}>Remove</button>
        </>
      )}
    </li>
  );

  return (
    <section className="card">
      <h3>{inGame ? `Villagers (${alive} alive)` : `Players (${players.length}/${state.settings.maxPlayers})`}</h3>
      <ul className="plist">
        {gm && row(gm)}
        {players.map(row)}
      </ul>
    </section>
  );
}
