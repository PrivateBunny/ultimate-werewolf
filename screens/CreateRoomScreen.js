'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ROLES } from '@/shared/roles';
import { buildDeck } from '@/shared/deck';
import { emit } from '@/lib/socket';
import { saveSession, loadName } from '@/lib/session';
import { fmtTime } from '@/lib/format';
import Range from '@/components/common/Range';
import Switch from '@/components/common/Switch';
import RolePicker from '@/components/common/RolePicker';
import BalanceMeter from '@/components/common/BalanceMeter';

export default function CreateRoomScreen() {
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

  const wolves = buildDeck(roles, maxPlayers).wolves || Math.max(1, Math.floor(maxPlayers / 4));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) return router.replace('/');
    const check = buildDeck(roles, maxPlayers);
    if (check.error) return setError(check.error + ' Raise the player limit or remove a role.');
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
          <Link href="/play" className="btn ghost small">Back</Link>
        </div>
        <h1 style={{ fontSize: '2.4rem', marginBottom: 18 }}>Create a room</h1>

        <form onSubmit={submit}>
          <section className="card">
            <h2>Players</h2>
            <p className="muted">Hosting as <b>{name}</b>. You start as the <b>🎙️ Game Moderator</b> (the narrator who does not play). You can hand the role to another player in the lobby.</p>
            <Range label="Maximum players (not counting the moderator)" value={maxPlayers} min={4} max={10} onChange={setMaxPlayers} />
            <p className="muted small">With {maxPlayers} players the pack has {wolves} {wolves === 1 ? 'werewolf' : 'werewolves'}. At least 4 players are needed to start.</p>
          </section>

          <section className="card">
            <h2>Roles</h2>
            <p className="muted small">Villager, Werewolf and Seer are always in play. Each other role appears once per game. The number on each role is its impact on the village.</p>
            <RolePicker roles={roles} onToggle={toggleRole} />
            <div style={{ marginTop: 16 }}><BalanceMeter roles={roles} players={maxPlayers} /></div>
          </section>

          <section className="card">
            <h2>Timers and voting</h2>
            <Range label="Discussion time" value={discussionTime} min={15} max={120} step={15} onChange={setDiscussionTime} format={fmtTime} />
            <Range label="Voting time" value={votingTime} min={10} max={120} step={5} onChange={setVotingTime} format={fmtTime} />
            <Range label="Night time per role call" value={nightTime} min={15} max={60} step={5} onChange={setNightTime} format={fmtTime} />
            <p className="muted small">At night the Game Moderator calls each role in turn, and each gets this long to act.</p>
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
