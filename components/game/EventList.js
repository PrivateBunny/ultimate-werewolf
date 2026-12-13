'use client';

export default function EventList({ state }) {
  const events = state.log.filter((l) => l.t >= state.phaseStart && ['dawn', 'death', 'hunter', 'vote'].includes(l.kind));
  return (
    <ul className="announce">
      {events.map((e, i) => <li key={i}>{e.text}</li>)}
    </ul>
  );
}
