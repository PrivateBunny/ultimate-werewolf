'use client';
import { useState } from 'react';
import Targets from '@/components/common/Targets';

export default function NightPanel({ state, act }) {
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
