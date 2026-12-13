'use client';
import { ROLES } from '@/shared/roles';

export default function ResultPanel({ state }) {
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
