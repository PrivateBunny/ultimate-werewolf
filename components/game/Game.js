'use client';
import { useState } from 'react';
import { ROLES } from '@/shared/roles';
import Chat from '@/components/common/Chat';
import PlayerList from '@/components/common/PlayerList';
import { PHASES } from './phases';
import NightPanel from './NightPanel';
import EventList from './EventList';
import VotingPanel from './VotingPanel';
import ResultPanel from './ResultPanel';
import HunterBox from './HunterBox';

export default function Game({ state, now, act, onLeave }) {
  const { me, phase } = state;
  const [showRole, setShowRole] = useState(state.round === 1 && phase === 'NIGHT');
  const P = PHASES[phase];
  const role = ROLES[me.role];
  const total = Math.max(1, (state.endsAt || 0) - state.phaseStart);
  const left = state.endsAt ? Math.max(0, state.endsAt - now) : 0;
  const secs = Math.ceil(left / 1000);

  let panel;
  if (phase === 'NIGHT') panel = <NightPanel state={state} act={act} />;
  else if (phase === 'DAY') {
    panel = (<><h3>The village wakes</h3><EventList state={state} /><p className="muted">Discussion starts shortly.</p></>);
  } else if (phase === 'DISCUSSION') {
    panel = (
      <>
        <h3>Who is lying?</h3>
        <p className="announce">Accuse, defend, and watch who stays quiet. Voting opens when the timer ends.</p>
        <EventList state={state} />
      </>
    );
  } else if (phase === 'VOTING') panel = <VotingPanel state={state} act={act} />;
  else if (phase === 'RESULT') {
    panel = (<><ResultPanel state={state} /><EventList state={state} /></>);
  } else {
    panel = (
      <div className="winner">
        <h2>{state.winner === 'village' ? 'The village wins' : 'The werewolves win'}</h2>
        <p className="muted">Everyone’s roles are revealed in the player list. The room code has expired, so create a new room to play again.</p>
        <button className="btn big" onClick={onLeave}>Back to home</button>
      </div>
    );
  }

  return (
    <main className="wrap">
      <div className="topbar">
        <span className="brand">Ultimate Werewolf</span>
        <div className="row">
          <button className="rolechip" style={{ cursor: 'pointer', color: 'inherit' }} onClick={() => setShowRole(true)} title="Show my role">
            {role.emoji} {role.name}{me.alive ? '' : ' (dead)'}
          </button>
          <button className="btn ghost small" onClick={onLeave}>Home</button>
        </div>
      </div>

      <div className="phasebar">
        <div className="row">
          <span className="phase-icon" aria-hidden="true">{P.icon}</span>
          <div>
            <h1 className="phase-title">{P.label}</h1>
            {phase !== 'ENDED' && <span className="muted small">Round {state.round}</span>}
          </div>
          {state.endsAt && <div className="clock" aria-label={`${secs} seconds left`}>{secs}</div>}
        </div>
        {state.endsAt && <div className="meter"><i style={{ width: `${Math.min(100, (left / total) * 100)}%` }} /></div>}
      </div>

      <div className="game-grid">
        <div>
          <HunterBox state={state} act={act} secs={secs} />
          <section className="card">{panel}</section>
          {me.role === 'seer' && me.seerLog.length > 0 && phase !== 'NIGHT' && (
            <section className="card">
              <h3>🔮 Your visions</h3>
              <ul className="log">
                {me.seerLog.map((s, i) => (
                  <li key={i}>Night {s.round}: {s.name} is {s.isWolf ? 'a werewolf' : 'not a werewolf'}.</li>
                ))}
              </ul>
            </section>
          )}
          <section className="card">
            <h3>Village log</h3>
            <ul className="log">
              {[...state.log].reverse().map((l, i) => <li key={i} className={l.kind}>{l.text}</li>)}
            </ul>
          </section>
        </div>
        <div>
          <PlayerList state={state} act={act} />
          <Chat state={state} act={act} />
        </div>
      </div>

      {showRole && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Your role">
          <div className="rolecard">
            <div className="big">{role.emoji}</div>
            <h2 style={{ margin: '12px 0 8px' }}>You are the {role.name}</h2>
            <p className="muted">{role.desc}</p>
            <p className="small muted">{role.team === 'wolves' ? 'You win when the wolves equal or outnumber the village.' : 'You win when every werewolf is gone.'}</p>
            <button className="btn" autoFocus onClick={() => setShowRole(false)}>Got it</button>
          </div>
        </div>
      )}
    </main>
  );
}
