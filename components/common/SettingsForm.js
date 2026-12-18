'use client';
import { ROLES } from '@/shared/roles';
import { buildDeck } from '@/shared/deck';
import { fmtTime } from '@/lib/format';
import Range from '@/components/common/Range';
import Switch from '@/components/common/Switch';
import RolePicker from '@/components/common/RolePicker';
import BalanceMeter from '@/components/common/BalanceMeter';

export const DEFAULT_SETTINGS = {
  maxPlayers: 10, roles: ['villager', 'werewolf'],
  discussionTime: 120, votingTime: 45, nightTime: 45, phaseDelay: 5, anonymousVote: false, revealRoles: true,
};

// Returns a message when the chosen roles do not fit the player limit, otherwise ''.
export function settingsError(s) {
  const d = buildDeck(s.roles, s.maxPlayers);
  return d.error ? `${d.error} Raise the player limit or remove a role.` : '';
}

// The room settings form, shared by the create-room page and the lobby's "Edit settings" panel.
// `value` is the full settings object; `onChange` receives the updated object.
// `minPlayers` stops the limit going below the number of players already in the room.
export default function SettingsForm({ value, onChange, minPlayers = 4, intro }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const toggleRole = (id) => {
    if (ROLES[id].required) return;
    set({ roles: value.roles.includes(id) ? value.roles.filter((x) => x !== id) : [...value.roles, id] });
  };
  const wolves = buildDeck(value.roles, value.maxPlayers).wolves || Math.max(1, Math.floor(value.maxPlayers / 4));

  return (
    <>
      <section className="card">
        <h2>Players</h2>
        {intro}
        <Range label="Maximum players (not counting a Game Moderator)" value={value.maxPlayers} min={minPlayers} max={10} onChange={(v) => set({ maxPlayers: v })} />
        <p className="muted small">With {value.maxPlayers} players the pack has {wolves} {wolves === 1 ? 'werewolf' : 'werewolves'}. At least 4 players are needed to start.</p>
      </section>

      <section className="card">
        <h2>Roles</h2>
        <p className="muted small">Villager and Werewolf are always in play. Each other role appears once per game. The number on each role is its impact on the village.</p>
        <RolePicker roles={value.roles} onToggle={toggleRole} />
        <div style={{ marginTop: 16 }}><BalanceMeter roles={value.roles} players={value.maxPlayers} /></div>
      </section>

      <section className="card">
        <h2>Timers and voting</h2>
        <Range label="Discussion time" value={value.discussionTime} min={0} max={120} step={15} onChange={(v) => set({ discussionTime: v })} format={(v) => (v === 0 ? 'Off (skipped)' : fmtTime(v))} />
        <Range label="Voting time" value={value.votingTime} min={10} max={120} step={5} onChange={(v) => set({ votingTime: v })} format={fmtTime} />
        <Range label="Night time per role call" value={value.nightTime} min={15} max={60} step={5} onChange={(v) => set({ nightTime: v })} format={fmtTime} />
        <p className="muted small">At night each role is called in turn, and each gets this long to act.</p>
        <Range label="Pause at the end of Daytime, Nighttime and Voting" value={value.phaseDelay} min={1} max={15} step={1} onChange={(v) => set({ phaseDelay: v })} format={(v) => `${v}s`} />
        <p className="muted small">Gives everyone (and the moderator) a moment to read the log and see the last vote before the game moves on. Default 5 seconds.</p>
        <Switch title="Anonymous vote" hint="The voting result lists voters as Player 1, Player 2… instead of their names." checked={value.anonymousVote} onChange={(v) => set({ anonymousVote: v })} />
        <Switch title="Reveal roles on death" hint="Show a player’s role when they are killed or banished." checked={value.revealRoles} onChange={(v) => set({ revealRoles: v })} />
      </section>
    </>
  );
}
