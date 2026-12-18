'use client';
import Targets from '@/components/common/Targets';

export default function VotingPanel({ state, act, secs }) {
  const { me, voting: v } = state;
  if (!v) return null;
  if (!v.canVote) {
    const why = me.isGM ? 'You are the Game Moderator and do not vote.' : !me.alive ? 'The dead cannot vote.' : 'You are away from the village today and cannot vote.';
    return <p className="announce">{why} {v.voted} of {v.total} ballots are in.{v.ending ? ` The result comes in ${secs}s.` : ''}</p>;
  }
  if (v.ending) return <p className="announce">🗳️ The vote is closed. The ballots are counted in <b>{secs}s</b>…</p>;
  const targets = state.players.filter((p) => p.alive && !p.isGM && !p.exiled && p.num !== me.num);
  return (
    <>
      <Targets tone="vote" players={targets} selected={v.myVote || null} onPick={(num) => act('castVote', { target: num })} />
      <div className="row between">
        <div className="row">
          <button className={`btn novote${v.myVote === 0 ? ' sel' : ''}`} onClick={() => act('castVote', { target: 0 })}>No Vote</button>
        </div>
        <span className="muted">{v.voted} of {v.total} ballots cast</span>
      </div>
    </>
  );
}
