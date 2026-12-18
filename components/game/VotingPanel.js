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
      {state.settings.anonymousVote && (
        <div className="notice">Anonymous vote is on. The results will list voters as Player 1, Player 2… so nobody can see who voted for whom.</div>
      )}
      <p className="muted">Pick who to banish. You can change your vote until everyone has voted or time runs out. “No Vote” counts as one vote against the most-voted player: if it ties or beats them, nobody is banished.</p>
      <Targets players={targets} selected={v.myVote || null} onPick={(num) => act('castVote', { target: num })} />
      <div className="row between">
        <div className="row">
          <button className={`btn ghost${v.myVote === 0 ? ' sel' : ''}`} onClick={() => act('castVote', { target: 0 })}>No Vote</button>
          <button className={`btn ghost${v.myVote === -1 ? ' sel' : ''}`} onClick={() => act('skipVote')} title="If more than half of the players choose this, the whole vote is skipped">
            Skip vote ({v.skip.count}/{v.skip.max})
          </button>
        </div>
        <span className="muted">{v.voted} of {v.total} ballots cast</span>
      </div>
      <p className="muted small" style={{ marginTop: 8 }}>If more than half of the players ({Math.floor(v.skip.max / 2) + 1} of {v.skip.max}) choose “Skip vote”, the whole vote is skipped and the night begins.</p>
    </>
  );
}
