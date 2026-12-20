'use client';
import { ROLES } from '@/shared/roles';
import { buildDeck, wolfCount } from '@/shared/deck';
import { fmtTime } from '@/lib/format';
import Range from '@/components/common/Range';
import Switch from '@/components/common/Switch';
import RolePicker from '@/components/common/RolePicker';
import BalanceMeter from '@/components/common/BalanceMeter';

export const DEFAULT_SETTINGS = {
  maxPlayers: 10, wolves: 'auto', roles: ['villager', 'werewolf'],
  discussionTime: 0, votingTime: 120, nightTime: 45,
  dayDelay: 5, nightDelay: 5, voteDelay: 5, resultDelay: 10, // end-of-phase pauses (seconds)
  anonymousVote: true, revealRoles: false,
};

// Returns a message when the chosen roles do not fit the player limit, otherwise ''.
export function settingsError(s) {
  const d = buildDeck(s.roles, s.maxPlayers, s.wolves);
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
  const auto = value.wolves === 'auto';
  const wolves = auto ? wolfCount(value.maxPlayers) : value.wolves;

  return (
    <>
      <section className="card">
        <h2>Players</h2>
        {intro}
        <Range label="Maximum players (not counting a Game Moderator)" value={value.maxPlayers} min={minPlayers} max={15} onChange={(v) => set({ maxPlayers: v })} />
        <Switch title="Werewolves: automatic" hint="The number of werewolves follows the number of players: under 7 players → 1, 7 to 10 → 2, more than 10 → 3." checked={auto} onChange={(v) => set({ wolves: v ? 'auto' : wolfCount(value.maxPlayers) })} />
        {!auto && <Range label="Number of werewolves" value={value.wolves} min={1} max={3} onChange={(v) => set({ wolves: v })} />}
        <p className="muted small">With {value.maxPlayers} players the pack has {wolves} {wolves === 1 ? 'werewolf' : 'werewolves'}{auto ? ' (automatic)' : ''}. At least 4 players are needed to start.</p>
      </section>

      <section className="card">
        <h2>Roles</h2>
        <p className="muted small">Villager and Werewolf are always in play. Each other role appears once per game. The number on each role is its impact on the village.</p>
        <RolePicker roles={value.roles} onToggle={toggleRole} />
        <div style={{ marginTop: 16 }}><BalanceMeter roles={value.roles} players={value.maxPlayers} wolves={value.wolves} /></div>
      </section>

      <section className="card">
        <h2>Player timing</h2>
        <Range label="Discussion time" value={value.discussionTime} min={0} max={120} step={15} onChange={(v) => set({ discussionTime: v })} format={(v) => (v === 0 ? 'Off (skipped)' : fmtTime(v))} />
        <Range label="Voting time" value={value.votingTime} min={10} max={120} step={5} onChange={(v) => set({ votingTime: v })} format={fmtTime} />
        <Range label="Night time per role call" value={value.nightTime} min={15} max={60} step={5} onChange={(v) => set({ nightTime: v })} format={fmtTime} />
        <p className="muted small">At night each role is called in turn, and each gets this long to act.</p>
      </section>

      <section className="card">
        <h2>End phase timing</h2>
        <p className="muted small">How long the game waits at the end of each phase, so everyone (and the moderator) can read the log and see what happened before it moves on.</p>
        <Range label="Daytime" value={value.dayDelay} min={1} max={10} step={1} onChange={(v) => set({ dayDelay: v })} format={(v) => `${v}s`} />
        <Range label="Nighttime" value={value.nightDelay} min={1} max={10} step={1} onChange={(v) => set({ nightDelay: v })} format={(v) => `${v}s`} />
        <Range label="Voting" value={value.voteDelay} min={1} max={10} step={1} onChange={(v) => set({ voteDelay: v })} format={(v) => `${v}s`} />
        <Range label="Voting result" value={value.resultDelay} min={1} max={15} step={1} onChange={(v) => set({ resultDelay: v })} format={(v) => `${v}s`} />
      </section>

      <section className="card">
        <h2>Game balancing</h2>
        <Switch title="Anonymous vote" hint="The voting result lists voters as Player 1, Player 2… instead of their names." checked={value.anonymousVote} onChange={(v) => set({ anonymousVote: v })} />
        <Switch title="Hidden roles on death" hint="A player’s role stays secret when they are killed or banished." checked={!value.revealRoles} onChange={(v) => set({ revealRoles: !v })} />
      </section>
    </>
  );
}
