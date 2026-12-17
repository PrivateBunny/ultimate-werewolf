'use client';
import { ROLES } from '@/shared/roles';

export default function ResultPanel({ state }) {
  const r = state.result;
  if (!r) return null;
  if (r.skipped) {
    return (
      <>
        <h2 className="verdict">Vote skipped</h2>
        <p className="announce">More than half of the players choose to skip this vote. Night falls in a moment…</p>
      </>
    );
  }
  const top = r.tally.length ? r.tally[0].count : 0;
  const elim = state.players.find((p) => p.num === r.eliminatedNum);
  const saved = r.saved && state.players.find((p) => p.num === r.saved.num);
  let verdict = 'Nobody was banished.';
  if (saved) verdict = r.saved.by === 'prince' ? `${saved.name} is the Prince and cannot be banished!` : `A holy light shields ${saved.name}. The banishment fails.`;
  else if (elim) verdict = `${elim.name} is banished.`;
  else if (r.tie) verdict = 'It’s a tie. Nobody is banished.';
  else if (r.blocked) verdict = 'No Vote holds the village back. Nobody is banished.';
  return (
    <>
      <h2 className="verdict">{verdict}</h2>
      {!saved && elim && elim.role && <p className="muted">They were the {ROLES[elim.role].emoji} {ROLES[elim.role].name}.</p>}
      {r.tally.map((t) => (
        <div className="bar" key={t.num}>
          <span className="tname">{t.num === 0 ? '🚫 ' : ''}{t.name}</span>
          <div><i style={{ width: `${(t.count / top) * 100}%` }} /></div>
          <b>{t.count}</b>
        </div>
      ))}
      <h3 style={{ marginTop: 18 }}>Ballots</h3>
      <ul className="ballots">
        {r.ballots.map((b, i) => (
          <li key={i}><b>{b.voter}</b> {b.target ? <>voted for <b>{b.target}</b></> : <span className="muted">{b.kind === 'skip' ? 'chose to skip the vote (counts as No Vote)' : 'chose No Vote'}</span>}</li>
        ))}
      </ul>
    </>
  );
}
