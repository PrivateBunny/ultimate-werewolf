'use client';
import { useEffect, useState } from 'react';
import { ROLES } from '@/shared/roles';
import { fmtTime } from '@/lib/format';
import Chat from '@/components/common/Chat';
import PlayerList from '@/components/common/PlayerList';
import BalanceMeter from '@/components/common/BalanceMeter';

export default function Lobby({ state, act, onLeave }) {
  const { me, settings: s, locked } = state;
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);

  const link = `${origin}/room/${state.code}`;
  const copy = async (what, value) => {
    try { await navigator.clipboard.writeText(value); setCopied(what); setTimeout(() => setCopied(''), 1500); } catch {}
  };
  const count = state.players.filter((p) => !p.isGM).length;
  const enough = count >= 4;

  return (
    <main className="wrap">
      <div className="topbar">
        <span className="brand">Ultimate Werewolf</span>
        <button className="btn ghost small" onClick={onLeave}>Leave room</button>
      </div>

      <div className="grid2">
        <div>
          <section className="card">
            <div className={`codebox${locked ? ' dead' : ''}`}>
              <div className="muted small">{locked ? 'Room locked. Nobody can join.' : 'Room code'}</div>
              <div className="code" aria-label={`Room code ${state.code.split('').join(' ')}`}>{state.code}</div>
            </div>
            <div className="linkrow">
              <input className="input" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Invite link" />
              <button className="btn ghost" onClick={() => copy('link', link)}>{copied === 'link' ? 'Copied' : 'Copy link'}</button>
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn ghost small" onClick={() => copy('code', state.code)}>{copied === 'code' ? 'Copied' : 'Copy code'}</button>
              {me.isGM && (
                <button className={`btn small ${locked ? '' : 'ghost'}`} onClick={() => act('setLock', { locked: !locked })}>
                  {locked ? '🔒 Unlock room' : '🔓 Lock room'}
                </button>
              )}
            </div>
            <p className="muted small" style={{ marginTop: 12 }}>
              The code and link stop working the moment the game starts{me.isGM ? '. Lock the room to stop new players joining before then.' : '.'}
            </p>
          </section>

          <section className="card">
            <h3>Game settings</h3>
            <div className="row" style={{ marginBottom: 12 }}>
              {s.roles.map((r) => <span key={r} className="chip">{ROLES[r].emoji} {ROLES[r].name}</span>)}
            </div>
            <div className="row">
              <span className="chip">Up to {s.maxPlayers} players</span>
              <span className="chip">Discussion {fmtTime(s.discussionTime)}</span>
              <span className="chip">Voting {fmtTime(s.votingTime)}</span>
              <span className="chip">Night {fmtTime(s.nightTime)} per role</span>
              <span className="chip">{s.anonymousVote ? 'Anonymous vote' : 'Open vote'}</span>
              <span className="chip">{s.revealRoles ? 'Roles revealed on death' : 'Roles hidden on death'}</span>
            </div>
            <div style={{ marginTop: 16 }}>
              <BalanceMeter roles={s.roles} players={Math.max(count, 4)} />
            </div>
          </section>

          <section className="card">
            {me.isGM ? (
              <>
                <h3>🎙️ You are the Game Moderator</h3>
                <p className="muted small">You narrate and control the game but do not play. At night you call each role in order, and you can see every role. Use “Make moderator” in the player list to hand the role to someone else.</p>
                <button className="btn big" disabled={!enough} onClick={() => act('startGame')}>Start game</button>
                <p className="muted small" style={{ marginTop: 10 }}>
                  {enough ? 'Everyone ready? Roles are dealt secretly when you start.' : `Waiting for players: ${count} of 4 minimum (the moderator does not count).`}
                </p>
              </>
            ) : (
              <p className="muted" style={{ margin: 0 }}>Waiting for the Game Moderator to start the game…</p>
            )}
          </section>
        </div>

        <div>
          <PlayerList state={state} act={act} isLobby />
          <Chat state={state} act={act} />
        </div>
      </div>
    </main>
  );
}
