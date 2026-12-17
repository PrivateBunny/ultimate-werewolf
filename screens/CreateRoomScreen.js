'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { emit } from '@/lib/socket';
import { saveSession, loadName } from '@/lib/session';
import SettingsForm, { DEFAULT_SETTINGS, settingsError } from '@/components/common/SettingsForm';

export default function CreateRoomScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // The display name is entered on the first page; send people back if it is missing.
  useEffect(() => {
    const saved = loadName();
    if (!saved) router.replace('/');
    else setName(saved);
  }, [router]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) return router.replace('/');
    const problem = settingsError(settings);
    if (problem) return setError(problem);
    setBusy(true);
    const res = await emit('createRoom', { name: name.trim(), settings });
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
          <Link href="/play" className="btn ghost small">Back</Link>
        </div>
        <h1 style={{ fontSize: '2.4rem', marginBottom: 18 }}>Create a room</h1>

        <form onSubmit={submit}>
          <SettingsForm
            value={settings}
            onChange={setSettings}
            intro={<p className="muted">Hosting as <b>{name}</b>. You start as the <b>🎙️ Game Moderator</b> (the narrator who does not play). You can hand the role to another player in the lobby. All of these settings can still be changed in the lobby.</p>}
          />
          <div style={{ marginTop: 18 }}>
            <button className="btn big" disabled={busy} type="submit">{busy ? 'Creating…' : 'Create room'}</button>
            {error && <div className="error">{error}</div>}
          </div>
        </form>
      </main>
    </div>
  );
}
