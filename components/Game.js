'use client';
import { useState } from 'react';
import { ROLES } from '../lib/roles';
import Chat from './Chat';
import PlayerList from './PlayerList';

const PHASES = {
  NIGHT: { label: 'Nighttime', icon: '🌙' },
  DAY: { label: 'Daytime', icon: '☀️' },
  DISCUSSION: { label: 'Discussion', icon: '💬' },
  VOTING: { label: 'Voting', icon: '🗳️' },
  RESULT: { label: 'Voting Result', icon: '⚖️' },
  ENDED: { label: 'Game over', icon: '🏁' },
};

function Targets({ players, onPick, selected, disabled = [], extra }) {
  return (
    <div className="targets">
      {players.map((p) => (
        <button key={p.num} type="button" className={`target${selected === p.num ? ' sel' : ''}`}
          disabled={disabled.includes(p.num)} onClick={() => onPick(p.num)}>
          <span className="avatar">{p.name[0].toUpperCase()}</span>
          <span className="tname">{p.name}</span>
          {extra && extra(p)}
        </button>
      ))}
    </div>
  );
}

function NightPanel({ state, act }) {
  const { me, night: n, players } = state;
  const [poisonOpen, setPoisonOpen] = useState(false);
  const living = players.filter((p) => p.alive);
  const nameOf = (num) => (players.find((p) => p.num === num) || {}).name;

  if (!me.alive) return <p className="announce">You are dead. Watch quietly, and talk with the other spirits in the chat.</p>;
  if (!n || n.kind === 'sleep') {
    return <p className="announce">You close your eyes and hold your breath. Something moves outside the village…</p>;
  }

  if (n.kind === 'werewolf') {
    const targets = living.filter((p) => p.role !== 'werewolf');
    const votesFor = (num) => n.votes.filter((v) => v.target === num).length;
    return (
      <>
        <h3>Choose tonight’s victim</h3>
        {n.locked ? (
          <p className="announce">The pack has chosen <b>{nameOf(n.target)}</b>. Wait for dawn.</p>
        ) : (
          <p className="muted">The pack decides together. Your pick locks in once every wolf has voted; ties are broken at random.</p>
        )}
        <Targets players={targets} selected={n.myVote} disabled={n.locked ? targets.map((t) => t.num) : []}
          onPick={(num) => act('wolfVote', { target: num })}
          extra={(p) => (votesFor(p.num) ? <span className="badge">{votesFor(p.num)}</span> : null)} />
      </>
    );
  }

  if (n.kind === 'seer') {
    return (
      <>
        <h3>Look into a soul</h3>
        {n.done ? (
          <p className="announce">
            <b>{n.result.name}</b> is {n.result.isWolf ? 'a werewolf 🐺' : 'not a werewolf.'}
          </p>
        ) : (
          <>
            <p className="muted">Pick one player to learn whether they are a werewolf.</p>
            <Targets players={living.filter((p) => p.num !== me.num)} onPick={(num) => act('seerCheck', { target: num })} />
          </>
        )}
      </>
    );
  }

  if (n.kind === 'doctor') {
    return (
      <>
        <h3>Protect someone</h3>
        {n.done ? (
          <p className="announce">You are protecting <b>{nameOf(n.choice)}</b> tonight.</p>
        ) : (
          <>
            <p className="muted">The wolves cannot kill your choice tonight. You may protect yourself, but not the same player two nights running.</p>
            <Targets players={living} disabled={n.blocked ? [n.blocked] : []} onPick={(num) => act('doctorProtect', { target: num })} />
          </>
        )}
      </>
    );
  }

  if (n.kind === 'witch') {
    return (
      <>
        <h3>Your potions</h3>
        <p className="muted">Healing potion: {n.heal || n.healed ? (n.healed ? 'used tonight' : 'ready') : 'spent'}. Poison: {n.poison || n.poisoned ? (n.poisoned ? 'used tonight' : 'ready') : 'spent'}.</p>
        {n.victim ? (
          <p className="announce">The wolves chose <b>{nameOf(n.victim)}</b>.</p>
        ) : (
          <p className="announce">The wolves are still deciding…</p>
        )}
        {n.done ? (
          <p>You are done for the night.</p>
        ) : (
          <>
            <div className="row">
              <button className="btn" disabled={!n.victim || !n.heal} onClick={() => act('witchHeal')}>Heal {n.victim ? nameOf(n.victim) : 'victim'}</button>
              <button className="btn ghost" disabled={!n.poison} onClick={() => setPoisonOpen((o) => !o)}>Use poison</button>
              <button className="btn ghost" onClick={() => act('witchPass')}>Done for tonight</button>
            </div>
            {poisonOpen && n.poison && (
              <Targets players={living.filter((p) => p.num !== me.num)} onPick={(num) => { act('witchPoison', { target: num }); setPoisonOpen(false); }} />
            )}
          </>
        )}
      </>
    );
  }
  return null;
}

function EventList({ state }) {
  const events = state.log.filter((l) => l.t >= state.phaseStart && ['dawn', 'death', 'hunter', 'vote'].includes(l.kind));
  return (
    <ul className="announce">
      {events.map((e, i) => <li key={i}>{e.text}</li>)}
    </ul>
  );
}

function VotingPanel({ state, act }) {
  const { me, voting: v } = state;
  if (!v) return null;
  if (!me.alive) return <p className="announce">The dead cannot vote. {v.voted} of {v.total} ballots are in.</p>;
  const targets = state.players.filter((p) => p.alive && p.num !== me.num);
  return (
    <>
      {state.settings.anonymousVote && (
        <div className="notice">Anonymous vote is on. The results will list voters as Player 1, Player 2… so nobody can see who voted for whom.</div>
      )}
      <p className="muted">Pick who to banish. You can change your vote until everyone has voted or time runs out.</p>
      <Targets players={targets} selected={v.myVote || null} onPick={(num) => act('castVote', { target: num })} />
      <div className="row between">
        <button className={`btn ghost${v.myVote === 0 ? ' sel' : ''}`} onClick={() => act('castVote', { target: 0 })}>Skip vote</button>
        <span className="muted">{v.voted} of {v.total} ballots cast</span>
      </div>
    </>
  );
}

function ResultPanel({ state }) {
  const r = state.result;
  if (!r) return null;
  const top = r.tally.length ? r.tally[0].count : 0;
  const elim = state.players.find((p) => p.num === r.eliminatedNum);
  let verdict = 'Nobody was banished.';
  if (elim) verdict = `${elim.name} is banished.`;
  else if (r.tie) verdict = 'It’s a tie. Nobody is banished.';
  return (
    <>
      <h2 className="verdict">{verdict}</h2>
      {elim && elim.role && <p className="muted">They were the {ROLES[elim.role].emoji} {ROLES[elim.role].name}.</p>}
      {r.tally.map((t) => (
        <div className="bar" key={t.num}>
          <span className="tname">{t.name}</span>
          <div><i style={{ width: `${(t.count / top) * 100}%` }} /></div>
          <b>{t.count}</b>
        </div>
      ))}
      <h3 style={{ marginTop: 18 }}>Ballots</h3>
      <ul className="ballots">
        {r.ballots.map((b, i) => (
          <li key={i}><b>{b.voter}</b> {b.target ? <>voted for <b>{b.target}</b></> : <span className="muted">{b.noVote ? 'did not vote' : 'skipped'}</span>}</li>
        ))}
      </ul>
    </>
  );
}

function HunterBox({ state, act, secs }) {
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
