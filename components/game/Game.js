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
import GmPanel from './GmPanel';
import PhaseSplash from './PhaseSplash';

const WIN_TEXT = {
  wolves: 'You win when the werewolves equal or outnumber everyone else.',
  village: 'You win when every werewolf is gone.',
  other: 'You win only if you are killed. The other teams can still win too.',
  moderator: 'You do not play. Narrate, keep the game moving, and watch every secret unfold.',
};

export default function Game({ state, now, act, onLeave, onBackHome }) {
  const { me, phase } = state;
  const [showRole, setShowRole] = useState(false);
  const P = PHASES[phase];
  const role = ROLES[me.role];
  const total = Math.max(1, (state.endsAt || 0) - state.phaseStart);
  const left = state.endsAt ? Math.max(0, state.endsAt - now) : 0;
  const secs = Math.ceil(left / 1000);

  let panel;
  if (phase === 'REVEAL') {
    panel = (<><h3>Roles are dealt</h3><p className="announce">Check your role card. The first night begins in <b>{secs}s</b>.</p></>);
  } else if (phase === 'NIGHT') {
    panel = me.isGM ? (
      <>
        <h3>The village sleeps</h3>
        {state.night && state.night.ending ? (
          <p className="announce">All roles have acted. Read the moderator log below: daytime begins in <b>{secs}s</b>, or press “Go to daytime now”.</p>
        ) : (
          <p className="announce">
            {state.night && state.night.step ? <>Calling the <b>{ROLES[state.night.step].emoji} {ROLES[state.night.step].name}</b>…</> : 'Dawn is near…'}
          </p>
        )}
      </>
    ) : <NightPanel state={state} act={act} />;
  }
  else if (phase === 'DAY') {
    panel = (<><h3>The village wakes</h3><EventList state={state} /><p className="muted">{state.settings.discussionTime ? 'Discussion starts shortly.' : 'Voting starts shortly.'}</p></>);
  } else if (phase === 'DISCUSSION') {
    panel = (
      <>
        <h3>Who is lying?</h3>
        <p className="announce">Accuse, defend, and watch who stays quiet. Voting opens when the timer ends.</p>
        <EventList state={state} />
      </>
    );
  } else if (phase === 'VOTING') panel = <VotingPanel state={state} act={act} secs={secs} />;
  else if (phase === 'RESULT') {
    panel = (<><ResultPanel state={state} /><EventList state={state} /></>);
  } else {
    panel = (
      <div className="winner">
        <h2>{state.winner === 'village' ? 'The village wins' : 'The werewolves win'}</h2>
        {state.tannerWon && <p className="announce">🪢 The Tanner was killed and wins too!</p>}
        <p className="muted">Everyone’s roles are revealed in the player list. Choose what to do next.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn big" onClick={() => act('returnToLobby')}>Return to Lobby</button>
          <button className="btn ghost big" onClick={onBackHome}>Back to home</button>
        </div>
        <p className="muted small" style={{ marginTop: 12 }}>
          {state.me.isHost
            ? 'As the host, going home ends the session and removes everyone still in the room.'
            : 'Going home removes you from the room, but you can come back from the home page until the host ends the session or a new game starts.'}
        </p>
      </div>
    );
  }

  return (
    <main className="wrap">
      {phase === 'REVEAL' && (
        <div className="reveal" role="dialog" aria-modal="true" aria-label="Your role">
          <div className="reveal-inner">
            <div className="reveal-icon">{role.emoji}</div>
            <div className="reveal-kicker">{me.isGM ? 'You are the' : 'Your role'}</div>
            <div className="reveal-name">{role.name}</div>
            <p className="reveal-desc">{role.desc}</p>
            <p className="reveal-win">{WIN_TEXT[role.team]}</p>
          </div>
        </div>
      )}
      <PhaseSplash phase={phase} round={state.round} quiet={phase === 'RESULT' && !!(state.result && state.result.skipped)} />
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
          {me.soulmate && (
            <div className="notice">💘 Your soulmate is <b>{me.soulmate}</b>. If one of you dies, the other dies too (banishment does not count).</div>
          )}
          {me.visions.length > 0 && phase !== 'NIGHT' && (
            <section className="card">
              <h3>{role.emoji} Your visions</h3>
              <ul className="log">
                {me.visions.map((v, i) => <li key={i}>Night {v.round}: {v.text}</li>)}
              </ul>
            </section>
          )}
          {me.isGM && <GmPanel state={state} act={act} />}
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
            <p className="small muted">{WIN_TEXT[role.team]}</p>
            <button className="btn" autoFocus onClick={() => setShowRole(false)}>Got it</button>
          </div>
        </div>
      )}
    </main>
  );
}
