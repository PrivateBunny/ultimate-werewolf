'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { loadName, loadSession, clearSession } from '@/lib/session';
import { emit } from '@/lib/socket';

export default function PlayScreen() {
  const router = useRouter();
  const [name, setName] = useState(null);
  const [code, setCode] = useState('');
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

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

  // Ask the server first: the game may still be running (then we show a notice instead of opening the room).
  const returnToGame = async () => {
    const r = await emit('rejoin', { roomId: session.roomId, playerId: session.playerId, name });
    if (r.ok) return router.push(`/room/${session.code}`);
    if (r.error === 'Game still on going.') {
      setToast(r.error);
      setTimeout(() => setToast(''), 3200);
      return;
    }
    clearSession(); setSession(null); // the session was ended by the host
    setToast('That session has ended.');
    setTimeout(() => setToast(''), 3200);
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
            <span>You are still part of room {session.code}.</span>
            <button className="btn" onClick={returnToGame}>Return to game</button>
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
      {toast && <div className="toast" role="alert">{toast}</div>}
    </div>
  );
}
