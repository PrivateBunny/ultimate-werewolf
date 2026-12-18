'use client';

// Grid of player buttons. `selected` highlights one player, `multi` highlights several.
export default function Targets({ players, onPick, selected, multi = [], disabled = [], extra, tone }) {
  return (
    <div className={`targets${tone ? ' ' + tone : ''}`}>
      {players.map((p) => (
        <button key={p.num} type="button" className={`target${selected === p.num || multi.includes(p.num) ? ' sel' : ''}`}
          disabled={disabled.includes(p.num)} onClick={() => onPick(p.num)}>
          <span className="avatar">{p.name[0].toUpperCase()}</span>
          <span className="tname">{p.name}</span>
          {extra && extra(p)}
        </button>
      ))}
    </div>
  );
}
