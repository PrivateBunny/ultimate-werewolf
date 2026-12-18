'use client';

const STATUS = { done: '✅', active: '🔔', passed: '⏭️', pending: '⏳' };
const SKIP_LABEL = {
  NIGHT: 'Skip this role', DAY: 'Skip to discussion', DISCUSSION: 'Skip to voting',
  VOTING: 'Close the vote now', RESULT: 'Skip to night',
};

// Game Moderator tools: night calling board, skip control, status board and the secret log.
export default function GmPanel({ state, act }) {
  const { night: n, phase, intel, gmNotes, players } = state;
  const nameOf = (num) => (players.find((p) => p.num === num) || {}).name;
  const canSkip = phase !== 'ENDED';
  return (
    <>
      <section className="card gm">
        <div className="row between">
          <h3>🎙️ Moderator controls</h3>
          {canSkip && <button className="btn small" onClick={() => act('gmSkip')}>{state.pending ? 'Skip the hunter’s shot' : n && n.ending ? 'Go to daytime now' : phase === 'VOTING' && state.voting && state.voting.ending ? 'Show the result now' : phase === 'DAY' && !state.settings.discussionTime ? 'Skip to voting' : SKIP_LABEL[phase]}</button>}
        </div>
        <p className="muted small">You see every role. Roles are called automatically in order; players act when called. Use the narrator chat to speak to everyone.</p>

        {phase === 'NIGHT' && n && (
          <ol className="callorder">
            {n.order.map((c) => (
              <li key={c.id} className={c.status}>
                <span>{STATUS[c.status]}</span>
                <b>{c.emoji} {c.name}</b>
                <span className="muted small">{c.holders.length ? c.holders.join(', ') : 'not in this game'}</span>
              </li>
            ))}
          </ol>
        )}

        {intel && intel.length > 0 && (
          <>
            <h3 style={{ fontSize: '1rem', marginTop: 14 }}>Secret status</h3>
            <ul className="log">
              {intel.map((x) => <li key={x.num}><b>{nameOf(x.num)}</b>: {x.tags.join(', ')}</li>)}
            </ul>
          </>
        )}
      </section>

      <section className="card">
        <h3>🕵️ Moderator log (secret)</h3>
        <ul className="log">
          {[...(gmNotes || [])].reverse().map((l, i) => <li key={i}>{l.text}</li>)}
        </ul>
      </section>
    </>
  );
}

