'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { loadName, saveName, loadSession } from '../lib/socket';

export default function Home() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [name, setName] = useState(''); // saved display name
  const [draft, setDraft] = useState(''); // name being typed
  const [editing, setEditing] = useState(true);
  const [code, setCode] = useState('');
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const saved = loadName();
    setName(saved);
    setDraft(saved);
    setEditing(!saved);
    setSession(loadSession());
    setReady(true);
  }, []);

  const confirmName = (e) => {
    e.preventDefault();
    const n = draft.trim();
    if (!n) return setError('Enter a display name to continue.');
    saveName(n);
    setName(n);
    setEditing(false);
    setError('');
  };

  const join = (e) => {
    e.preventDefault();
    if (code.trim().length < 4) return setError('Enter the room code from your host.');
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

        {ready && session && !editing && (
          <div className="card resume">
            <span>You have a game in progress (room {session.code}).</span>
            <Link className="btn" href={`/room/${session.code}`}>Return to game</Link>
          </div>
        )}

        {ready && editing && (
          <section className="card narrow" style={{ marginTop: 26 }}>
            <h2>What should we call you?</h2>
            <form onSubmit={confirmName}>
              <label className="field">
                <span>Display name</span>
                <input className="input" autoFocus value={draft} maxLength={20} onChange={(e) => setDraft(e.target.value)} placeholder="Name shown to the village" />
              </label>
              <div className="row">
                <button className="btn big" type="submit">Continue</button>
                {name && <button className="btn ghost" type="button" onClick={() => { setDraft(name); setEditing(false); setError(''); }}>Cancel</button>}
              </div>
              {error && <div className="error">{error}</div>}
            </form>
          </section>
        )}

        {ready && !editing && (
          <>
            <div className="row between" style={{ marginTop: 26 }}>
              <span>Playing as <b>{name}</b></span>
              <button className="btn ghost small" onClick={() => { setDraft(name); setEditing(true); setError(''); }}>Change name</button>
            </div>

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
          </>
        )}
      </main>
    </div>
  );
}