'use client';
import Targets from '@/components/common/Targets';

export default function VotingPanel({ state, act }) {
  const { me, voting: v } = state;
  if (!v) return null;
  if (!v.canVote) {
    const why = me.isGM ? 'You are the Game Moderator and do not vote.' : !me.alive ? 'The dead cannot vote.' : 'You are away from the village today and cannot vote.';
    return <p className="announce">{why} {v.voted} of {v.total} ballots are in.</p>;
  }
  const targets = state.players.filter((p) => p.alive && !p.isGM && !p.exiled && p.num !== me.num);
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
