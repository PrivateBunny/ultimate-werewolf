'use client';
import { useState } from 'react';
import { ROLES } from '@/shared/roles';
import Targets from '@/components/common/Targets';

function Pass({ act, label = 'Do nothing tonight' }) {
  return <button className="btn ghost" onClick={() => act('nightPass')}>{label}</button>;
}

// What a living player sees at night. Only the role the moderator is calling can act.
export default function NightPanel({ state, act }) {
  const { me, night: n, players } = state;
  const [pair, setPair] = useState([]);
  const [poisonOpen, setPoisonOpen] = useState(false);
  const living = players.filter((p) => p.alive && !p.isGM);
  const others = living.filter((p) => p.num !== me.num);
  const nameOf = (num) => (players.find((p) => p.num === num) || {}).name;

  if (!me.alive) return <p className="announce">You are dead. Watch quietly, and talk with the other spirits in the chat.</p>;
  if (!n || n.kind === 'sleep') {
    return <p className="announce">You close your eyes and hold your breath. Something moves outside the village…</p>;
  }

  const role = ROLES[n.kind];
  const head = (
    <>
      <h3>{role.emoji} {role.name}</h3>
      {n.called && <div className="callbanner">🔔 {state.gmEnabled ? 'The Game Moderator is calling you.' : 'It is your turn.'} Use your ability now.</div>}
      {!n.called && !n.done && <p className="muted">Asleep for now. {state.gmEnabled ? 'The Game Moderator will call you' : 'You will be called'} when it is your turn.</p>}
    </>
  );
  const finished = (text, tone) => <p className={`announce${tone ? ' ' + tone : ''}`}>{text}</p>;

  switch (n.kind) {
    case 'werewolf': {
      const prey = living.filter((p) => p.role !== 'werewolf');
      const votesFor = (num) => n.votes.filter((v) => v.target === num).length;
      return (
        <>
          {head}
          {n.blocked && <div className="notice">🤢 You ate the Diseased last night. The pack cannot hunt tonight.</div>}
          {n.locked && !n.blocked && finished(n.target ? `The pack chose ${nameOf(n.target)}.` : 'The pack attacks nobody tonight.')}
          {n.called && !n.locked && (
            <>
              <p className="muted">All werewolves must pick the same victim before time runs out, or nobody is attacked. Use the pack chat to agree.</p>
              <Targets players={prey} selected={n.myVote || null} onPick={(num) => act('wolfVote', { target: num })}
                extra={(p) => (votesFor(p.num) ? <span className="badge">{votesFor(p.num)}</span> : null)} />
              <button className={`btn ghost${n.myVote === 0 ? ' sel' : ''}`} onClick={() => act('wolfVote', { target: 0 })}>Attack nobody</button>
            </>
          )}
        </>
      );
    }
    case 'cupid':
      return (
        <>
          {head}
          {n.done && finished(`${n.pair.map(nameOf).join(' and ')} are now soulmates. If one dies, so does the other (banishment does not count).`)}
          {n.called && !n.done && (
            <>
              <p className="muted">Pick two players (you may pick yourself) to become soulmates.</p>
              <Targets players={living} selected={null} multi={pair}
                onPick={(num) => setPair((p) => (p.includes(num) ? p.filter((x) => x !== num) : p.length < 2 ? [...p, num] : [p[1], num]))} />
              <button className="btn" disabled={pair.length !== 2} onClick={() => act('cupidPick', { a: pair[0], b: pair[1] })}>Link these two</button>
            </>
          )}
        </>
      );
    case 'priest':
      return (
        <>
          {head}
          {n.done && finished(n.choice ? `You blessed ${nameOf(n.choice)}. The next attempt to kill them fails.` : 'You saved your blessing.')}
          {n.called && !n.done && (
            <>
              <p className="muted">You can bless one player once per game. The next attempt to kill them, by any means, fails. You cannot bless yourself.</p>
              <Targets players={others} onPick={(num) => act('priestBless', { target: num })} />
              <Pass act={act} label="Save my blessing" />
            </>
          )}
        </>
      );
    case 'bodyguard':
      return (
        <>
          {head}
          {n.done && finished(n.choice ? `You are protecting ${nameOf(n.choice)} tonight.` : 'You protected nobody.')}
          {n.called && !n.done && (
            <>
              <p className="muted">Choose a player nobody can kill tonight. Not yourself, and not the same player two nights in a row.</p>
              <Targets players={others} disabled={n.blocked ? [n.blocked] : []} onPick={(num) => act('bodyguardProtect', { target: num })} />
              <Pass act={act} />
            </>
          )}
        </>
      );
    case 'witch':
      return (
        <>
          {head}
          {n.used && !n.called && !n.done && <p className="muted">You have already used your power this game.</p>}
          {n.done && finished(!n.action ? 'You used nothing tonight.' : n.action.type === 'heal' ? `You healed ${nameOf(n.action.target)}.` : `You poisoned ${nameOf(n.action.target)}.`)}
          {n.called && !n.done && (
            <>
              <p className="muted">Once per game you may heal the wolves’ victim or poison anyone.</p>
              <p className="announce">{n.victim ? <>The werewolves attacked <b>{nameOf(n.victim)}</b>.</> : 'The werewolves attacked nobody.'}</p>
              <div className="row">
                <button className="btn" disabled={!n.victim} onClick={() => act('witchHeal')}>Heal {n.victim ? nameOf(n.victim) : ''}</button>
                <button className="btn ghost" onClick={() => setPoisonOpen((o) => !o)}>Poison someone</button>
                <Pass act={act} label="Save my power" />
              </div>
              {poisonOpen && <Targets players={others} onPick={(num) => act('witchPoison', { target: num })} />}
            </>
          )}
        </>
      );
    case 'seer':
    case 'sorcerer': {
      const isSeer = n.kind === 'seer';
      return (
        <>
          {head}
          {n.done && n.result && finished(isSeer
            ? `${n.result.name} ${n.result.isWolf ? 'is on the wolf team 🐺' : 'is not on the wolf team.'}`
            : `${n.result.name} ${n.result.isSeer ? 'is the Seer 🔮' : 'is not the Seer.'}`,
          isSeer ? (n.result.isWolf ? 'vision-wolf' : 'vision-safe') : undefined)}
          {n.called && !n.done && (
            <>
              <p className="muted">{isSeer ? 'Pick one player to learn whether they are on the wolf team.' : 'Pick one player to learn whether they are the Seer.'}</p>
              <Targets players={others} onPick={(num) => act(isSeer ? 'seerCheck' : 'sorcererCheck', { target: num })} />
              <Pass act={act} />
            </>
          )}
        </>
      );
    }
    case 'spellcaster':
      return (
        <>
          {head}
          {n.done && finished(n.choice ? `${nameOf(n.choice)} will be silenced tomorrow.` : 'You silenced nobody.')}
          {n.called && !n.done && (
            <>
              <p className="muted">Silence one player for the coming day (they can still vote). You may pick yourself, but never the same player twice in a game.</p>
              <Targets players={living} disabled={n.history} onPick={(num) => act('spellcasterMute', { target: num })} />
              <Pass act={act} />
            </>
          )}
        </>
      );
    case 'oldhag':
      return (
        <>
          {head}
          {n.done && finished(n.choice ? `${nameOf(n.choice)} must stay away from the village tomorrow.` : 'You cursed nobody.')}
          {n.called && !n.done && (
            <>
              <p className="muted">Place a pox on a player. They must leave the village for the day: no talking, voting or being voted for.</p>
              <Targets players={others} onPick={(num) => act('oldHagPox', { target: num })} />
              <Pass act={act} />
            </>
          )}
        </>
      );
    default:
      return null;
  }
}
