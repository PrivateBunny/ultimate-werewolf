'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ROLES, ROLE_ORDER } from '../../lib/roles';
import { emit, saveSession, loadName, fmtTime } from '../../lib/socket';

function Range({ label, value, min, max, step = 1, onChange, format = (v) => v }) {
  return (
    <label className="field">
      <div className="range-head"><span>{label}</span><span>{format(value)}</span></div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function Switch({ title, hint, checked, onChange }) {
  return (
    <label className="toggle">
      <span><b>{title}</b><span className="muted small">{hint}</span></span>
      <span className="switch">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <i />
      </span>
    </label>
  );
}

export default function CreateRoom() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(10);
  const [roles, setRoles] = useState(['villager', 'werewolf', 'seer']);
  const [discussionTime, setDiscussionTime] = useState(120);
  const [votingTime, setVotingTime] = useState(45);
  const [nightTime, setNightTime] = useState(45);
  const [anonymousVote, setAnonymousVote] = useState(false);
  const [revealRoles, setRevealRoles] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // The display name is entered on the first page; send people back if it is missing.
  useEffect(() => {
    const saved = loadName();
    if (!saved) router.replace('/');
    else setName(saved);
  }, [router]);

  const toggleRole = (id) => {
    if (ROLES[id].required) return;
    setRoles((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]));
  };

  const specials = roles.filter((r) => r !== 'villager' && r !== 'werewolf').length;
  const wolves = Math.max(1, Math.floor(maxPlayers / 4));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) return router.replace('/');
    if (wolves + specials > maxPlayers) {
      return setError(`${maxPlayers} players are too few for ${wolves} wolves plus ${specials} special roles. Raise the player limit or remove a role.`);
    }
    setBusy(true);
    const res = await emit('createRoom', {
      name: name.trim(),
      settings: { maxPlayers, roles, discussionTime, votingTime, nightTime, anonymousVote, revealRoles },
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    saveSession({ code: res.code, roomId: res.roomId, playerId: res.playerId });
    router.push(`/room/${res.code}`);
  };

  return (
    <div className="theme" data-phase="LOBBY">
      <main className="wrap narrow">
        <div className="topbar">
          <Link href="/" className="brand">Ultimate Werewolf</Link>
          <Link href="/" className="btn ghost small">Back</Link>
        </div>
        <h1 style={{ fontSize: '2.4rem', marginBottom: 18 }}>Create a room</h1>

        <form onSubmit={submit}>
          <section className="card">
            <h2>Players</h2>
            <p className="muted">Hosting as <b>{name}</b>. <Link href="/" style={{ textDecoration: 'underline' }}>Change name</Link></p>
            <Range label="Maximum players" value={maxPlayers} min={4} max={20} onChange={setMaxPlayers} />
            <p className="muted small">With {maxPlayers} players the pack has {wolves} {wolves === 1 ? 'wolf' : 'wolves'}. At least 4 players are needed to start.</p>
          </section>

          <section className="card">
            <h2>Roles</h2>
            <p className="muted small">Villager, Werewolf and Seer are always in play. Each optional role appears once per game.</p>
            <div className="roles">
              {ROLE_ORDER.map((id) => {
                const r = ROLES[id];
                const on = roles.includes(id);
                return (
                  <label key={id} className={`role-opt${on ? ' on' : ''}${r.required ? ' locked' : ''}`}>
                    <input type="checkbox" checked={on} disabled={r.required} onChange={() => toggleRole(id)} />
                    <span className="em">{r.emoji}</span>
                    <span><b>{r.name}</b>{r.required && <span className="muted small"> (required)</span>}<small>{r.desc}</small></span>
                  </label>
                );
              })}
            </div>
          </section>

          <section className="card">
            <h2>Timers and voting</h2>
            <Range label="Discussion time" value={discussionTime} min={15} max={600} step={15} onChange={setDiscussionTime} format={fmtTime} />
            <Range label="Voting time" value={votingTime} min={10} max={180} step={5} onChange={setVotingTime} format={fmtTime} />
            <Range label="Night time" value={nightTime} min={15} max={120} step={5} onChange={setNightTime} format={fmtTime} />
            <Switch title="Anonymous vote" hint="The voting result lists voters as Player 1, Player 2… instead of their names." checked={anonymousVote} onChange={setAnonymousVote} />
            <Switch title="Reveal roles on death" hint="Show a player’s role when they are killed or banished." checked={revealRoles} onChange={setRevealRoles} />
          </section>

          <div style={{ marginTop: 18 }}>
            <button className="btn big" disabled={busy} type="submit">{busy ? 'Creating…' : 'Create room'}</button>
            {error && <div className="error">{error}</div>}
          </div>
        </form>
      </main>
    </div>
  );
}