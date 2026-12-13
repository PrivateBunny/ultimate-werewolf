'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { loadName, saveName } from '@/lib/session';

export default function NameScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => setName(loadName()), []);

  const submit = (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setError('Enter a display name to continue.');
    saveName(n);
    router.push('/play');
  };

  return (
    <div className="theme" data-phase="LOBBY">
      <main className="wrap" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', position: 'relative', overflow: 'hidden' }}>
        <div className="moon" aria-hidden="true" style={{ top: 24 }} />
        <div style={{ width: '100%', maxWidth: 420, position: 'relative', textAlign: 'center' }}>
          <h1 style={{ fontSize: 'clamp(2.6rem, 10vw, 4.4rem)', letterSpacing: '-.02em', marginBottom: 28 }}>
            Ultimate<br />Werewolf
          </h1>
          <form className="card" onSubmit={submit}>
            <label className="field" style={{ marginBottom: 14 }}>
              <span className="sr-only" style={{ position: 'absolute', left: -9999 }}>Display name</span>
              <input
                className="input"
                autoFocus
                value={name}
                maxLength={20}
                onChange={(e) => setName(e.target.value)}
                placeholder="Display name"
                aria-label="Display name"
                style={{ textAlign: 'center', fontSize: '1.3rem', fontWeight: 700 }}
              />
            </label>
            <button className="btn big" type="submit" style={{ width: '100%' }}>Enter</button>
            {error && <div className="error">{error}</div>}
          </form>
          <p className="muted small" style={{ marginTop: 14 }}>This is the name everyone in the village will see.</p>
        </div>
      </main>
    </div>
  );
}
