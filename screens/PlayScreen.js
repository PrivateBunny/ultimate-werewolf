'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { loadName, loadSession } from '@/lib/session';

export default function PlayScreen() {
  const router = useRouter();
  const [name, setName] = useState(null);
  const [code, setCode] = useState('');
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const saved = loadName();
    if (!saved) return router.replace('/'); // the display name comes first
    setName(saved);
    setSession(loadSession());
  }, [router]);

  const join = (e) => {
    e.preventDefault();
    if (code.trim().length < 4) return setError('Enter the room code from your host.');
    router.push(`/room/${code.trim().toUpperCase()}`);
  };

  if (!name) return <div className="theme" data-phase="LOBBY" />;

  return (
    <div className="theme" data-phase="LOBBY">
      <main className="wrap">
        <div className="hero">
          <div className="moon" aria-hidden="true" />
          <h1>Ultimate<br />Werewolf</h1>
          <p>One of you is not who they say they are. Gather the village, then find the wolves before dawn.</p>
        </div>

        <div className="row between" style={{ marginTop: 26 }}>
          <span>Playing as <b>{name}</b></span>
          <Link href="/" className="btn ghost small">Change name</Link>
        </div>

        {session && (
          <div className="card resume" style={{ marginTop: 14 }}>
            <span>You have a game in progress (room {session.code}).</span>
            <Link className="btn" href={`/room/${session.code}`}>Return to game</Link>
          </div>
        )}

        <div className="paths" style={{ marginTop: 14 }}>
          <section className="card">
            <h2>Create room</h2>
            <p className="muted">Pick the roles and timers, then share the code or invite link with your friends.</p>
            <Link href="/create" className="btn big">Create a room</Link>
          </section>

          <section className="card">
            <h2>Enter room code</h2>
            <form onSubmit={join}>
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
