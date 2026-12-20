'use client';
import { useEffect, useRef, useState } from 'react';
import { ROLES } from '@/shared/roles';
import useMutes from '@/lib/useMutes';

// Kebab (⋮) menu of one player row in the lobby.
function PlayerMenu({ p, state, act, muted, toggleMute }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current || !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const isMe = p.num === state.me.num;
  const away = p.inLobby === false;
  const run = (fn) => () => { setOpen(false); fn(); };
  const items = [];
  if (!isMe) items.push(<button key="mute" role="menuitem" onClick={run(() => toggleMute(p.num))}>{muted ? '🔊 Unmute messages' : '🔇 Mute messages'}</button>);
  if (!isMe && state.me.isHost) {
    items.push(<button key="host" role="menuitem" disabled={away} onClick={run(() => act('transferHost', { num: p.num }))}>{state.gmEnabled ? '👑 Transfer host & moderator' : '👑 Transfer host'}</button>);
    items.push(<button key="kick" role="menuitem" className="danger" onClick={run(() => act('kick', { num: p.num }))}>🚪 Kick</button>);
  }
  if (!isMe && state.me.isGM && !state.me.isHost) items.push(<button key="gm" role="menuitem" disabled={away} onClick={run(() => act('transferGM', { num: p.num }))}>🎙️ Transfer moderator</button>);
  if (!items.length) return <span className="kebab-gap" />;
  return (
    <span className="kebab" ref={ref}>
      <button className="kebab-btn" aria-label={`Options for ${p.name}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>⋮</button>
      {open && <div className="kebab-menu" role="menu">{items}</div>}
    </span>
  );
}

export default function PlayerList({ state, act, isLobby }) {
  const inGame = state.phase !== 'LOBBY';
  const gm = state.players.find((p) => p.isGM);
  const players = state.players.filter((p) => !p.isGM);
  const alive = players.filter((p) => p.alive).length;
  const { muted, toggle } = useMutes();
  // The Seer's look of the current round colours that name in the list: red = wolf team, green = not
  const seen = {};
  (state.me.visions || []).forEach((v) => { if (v.kind === 'seer' && v.round === state.round) seen[v.num] = v.isWolf; }); // only this round's look; the next night clears it (the visions log keeps all)

  const row = (p) => (
    <li key={p.num} className={p.alive ? '' : 'dead'}>
      {state.phase === 'VOTING' && !p.isGM && p.alive && !p.exiled && (
        <input type="checkbox" className="vote-check" checked={!!p.voted} readOnly tabIndex={-1} aria-label={p.voted ? 'Has voted' : 'Has not voted yet'} title={p.voted ? 'Has voted' : 'Has not voted yet'} />
      )}
      <span className="avatar">{p.name[0].toUpperCase()}</span>
      <span className={`pname${seen[p.num] === undefined ? '' : seen[p.num] ? ' seen-wolf' : ' seen-safe'}`} title={seen[p.num] === undefined ? undefined : seen[p.num] ? 'You saw: wolf team' : 'You saw: not a wolf'}>{p.name}{p.num === state.me.num ? ' (you)' : ''}{muted.includes(p.num) && <span title="You muted this player"> 🔇</span>}</span>
      {p.isGM && <span className="chip" title="Narrates and controls the game">🎙️ Game Moderator</span>}
      {p.isHost && !p.isGM && !(inGame && state.phase !== 'ENDED') && <span className="chip" title="Runs the room">👑 Host</span>}
      {inGame && !p.isGM && p.role && <span className="chip" title={ROLES[p.role].name}>{ROLES[p.role].emoji} {ROLES[p.role].name}</span>}
      {inGame && !p.isGM && !p.alive && !p.role && <span className="chip">💀</span>}
      {p.exiled && <span className="chip" title="Struck by the Old Hag's pox">🏚️ Away</span>}
      {p.muted && <span className="chip" title="Silenced by the Spellcaster">🤐 Silenced</span>}
      {!p.isGM && p.inLobby === false && <span className="chip" title="Has not returned to the lobby yet">📖 Reading results</span>}
      <span className={`dot${p.connected ? '' : ' off'}`} title={p.connected ? 'Online' : 'Offline'} />
      {isLobby && <PlayerMenu p={p} state={state} act={act} muted={muted.includes(p.num)} toggleMute={toggle} />}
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
