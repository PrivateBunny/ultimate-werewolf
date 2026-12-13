'use client';

export default function Targets({ players, onPick, selected, disabled = [], extra }) {
  return (
    <div className="targets">
      {players.map((p) => (
        <button key={p.num} type="button" className={`target${selected === p.num ? ' sel' : ''}`}
          disabled={disabled.includes(p.num)} onClick={() => onPick(p.num)}>
          <span className="avatar">{p.name[0].toUpperCase()}</span>
          <span className="tname">{p.name}</span>
          {extra && extra(p)}
        </button>
      ))}
    </div>
  );
}
