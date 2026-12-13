'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { loadName, saveName, loadSession } from '../lib/socket';

export default function Home() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { setName(loadName()); setSession(loadSession()); }, []);

  const join = (e) => {
    e.preventDefault();
    if (!name.trim()) return setError('Enter your name first.');
    if (code.trim().length < 4) return setError('Enter the room code from your host.');
    saveName(name.trim());
    router.push(`/room/${code.trim().toUpperCase()}`);
  };

  return (
    <div className="theme" data-phase="LOBBY">
      <main className="wrap">
        <div className="hero">
          <div className="moon" aria-hidden="true" />
          <h1>Ultimate<br />Werewolf</h1>
          <p>One of you is not who they say they are. Gather the village, then find the wolves before dawn.</p>
        </div>

        {session && (
          <div className="card resume">
            <span>You have a game in progress (room {session.code}).</span>
            <Link className="btn" href={`/room/${session.code}`}>Return to game</Link>
          </div>
        )}

        <div className="paths">
          <section className="card">
            <h2>Host a room</h2>
            <p className="muted">Pick the roles and timers, then share the code or invite link with your friends.</p>
            <Link href="/create" className="btn big">Create a room</Link>
          </section>

          <section className="card">
            <h2>Join a room</h2>
            <form onSubmit={join}>
              <label className="field">
                <span>Your name</span>
                <input className="input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="Name shown to the village" />
              </label>
              <label className="field">
                <span>Room code</span>
                <input className="input code" value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC123" autoComplete="off" />
              </label>
              <button className="btn big" type="submit">Join room</button>
              {error && <div className="error">{error}</div>}
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
