'use client';

export default function EventList({ state }) {
  const events = state.log.filter((l) => l.t >= state.phaseStart && ['dawn', 'death', 'hunter', 'vote', 'effect'].includes(l.kind));
  return (
    <ul className="announce">
      {events.map((e, i) => <li key={i} className={['death', 'hunter', 'effect'].includes(e.kind) ? 'fx' : undefined}>{e.text}</li>)}
    </ul>
  );
}
