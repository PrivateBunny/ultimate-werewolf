'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadName } from '@/lib/session';

export default function JoinCard({ code, info, onJoin, error }) {
  const [name, setName] = useState('');
  useEffect(() => setName(loadName()), []);
  const closed = !info || !info.exists;
  let blocked = null;
  if (closed) blocked = 'This room code is invalid or has expired. If the game already started, ask the host for a new room.';
  else if (info.locked) blocked = 'The host has locked this room. Ask them to unlock it, then try again.';
  else if (info.full) blocked = 'This room is full.';

  return (
    <main className="wrap narrow">
      <div className="topbar"><Link href="/" className="brand">Ultimate Werewolf</Link></div>
      <section className="card">
        <h2>Join room {code}</h2>
        {blocked ? (
          <>
            <p className="error">{blocked}</p>
            <Link href="/play" className="btn ghost">Back to home</Link>
          </>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); onJoin(name); }}>
            <p className="muted">{info.count} of {info.max} seats taken.</p>
            <label className="field">
              <span>Your name</span>
              <input className="input" autoFocus value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="Name shown to the village" />
            </label>
            <button className="btn big" type="submit">Join room</button>
            {error && <div className="error">{error}</div>}
          </form>
        )}
      </section>
    </main>
  );
}
