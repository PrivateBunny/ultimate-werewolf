'use client';
import { useEffect, useState } from 'react';
import { ROLES } from '@/shared/roles';
import { fmtTime } from '@/lib/format';
import Chat from '@/components/common/Chat';
import PlayerList from '@/components/common/PlayerList';
import BalanceMeter from '@/components/common/BalanceMeter';
import Switch from '@/components/common/Switch';
import SettingsForm, { settingsError } from '@/components/common/SettingsForm';

export default function Lobby({ state, act, onLeave, onEndSession }) {
  const { me, settings: s, locked } = state;
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);

  // Moderator-only settings editor: edit a draft, then Save sends it to everyone in the room.
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  useEffect(() => { if (!me.isHost) setEditing(false); }, [me.isHost]); // host handed over while editing
  const openEditor = () => { setDraft(s); setSaveError(''); setEditing(true); };
  const saveSettings = async () => {
    const problem = settingsError(draft);
    if (problem) return setSaveError(problem);
    setSaving(true);
    const r = await act('updateSettings', { settings: draft });
    setSaving(false);
    if (r && r.ok) setEditing(false);
    else setSaveError((r && r.error) || 'Could not save the settings.');
  };

  const link = `${origin}/room/${state.code || ''}`;
  const copy = async (what, value) => {
    try { await navigator.clipboard.writeText(value); setCopied(what); setTimeout(() => setCopied(''), 1500); } catch {}
  };
  const count = state.players.filter((p) => !p.isGM && p.inLobby !== false).length;
  const reading = state.players.filter((p) => !p.isGM && p.inLobby === false).length;
  const enough = count >= 4;

  return (
    <main className="wrap">
      <div className="topbar">
        <span className="brand">Ultimate Werewolf</span>
        <div className="row">
          <button className="btn ghost small" onClick={onLeave}>{state.rematch && me.isHost ? 'End session' : 'Leave room'}</button>
          {me.isHost && !state.rematch && <button className="btn end-session small" onClick={onEndSession}>End session</button>}
        </div>
      </div>

      <div className="grid2">
        <div>
          {state.code ? (
          <section className="card">
            <div className={`codebox${locked ? ' dead' : ''}`}>
              <div className="muted small">{locked ? 'Room locked. Nobody can join.' : 'Room code'}</div>
              <div className="code" aria-label={`Room code ${state.code.split('').join(' ')}`}>{state.code}</div>
            </div>
            <div className="linkrow">
              <input className="input" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Invite link" />
              <button className="btn ghost" onClick={() => copy('link', link)}>{copied === 'link' ? 'Copied' : 'Copy link'}</button>
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn ghost small" onClick={() => copy('code', state.code)}>{copied === 'code' ? 'Copied' : 'Copy code'}</button>
              {me.isHost && (
                <button className={`btn small ${locked ? '' : 'ghost'}`} onClick={() => act('setLock', { locked: !locked })}>
                  {locked ? '🔒 Unlock room' : '🔓 Lock room'}
                </button>
              )}
            </div>
            <p className="muted small" style={{ marginTop: 12 }}>
              The code and link stop working the moment the game starts{me.isHost ? '. Lock the room to stop new players joining before then.' : '.'}
            </p>
          </section>
          ) : (
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Waiting for the host</h3>
            <p className="muted" style={{ margin: 0 }}>The room reopens, with the same code and link, when the host returns to the lobby.</p>
          </section>
          )}

          {editing && draft ? (
            <>
              <section className="card">
                <div className="row between">
                  <h3 style={{ margin: 0 }}>Edit game settings</h3>
                  <span className="muted small">{count} {count === 1 ? 'player has' : 'players have'} joined</span>
                </div>
                <p className="muted small" style={{ margin: '8px 0 0' }}>Changes apply to everyone in the room as soon as you save.</p>
              </section>
              <SettingsForm value={draft} onChange={(v) => { setDraft(v); setSaveError(''); }} minPlayers={Math.max(4, count)} />
              <section className="card savebar">
                <div className="row">
                  <button className="btn big" disabled={saving} onClick={saveSettings}>{saving ? 'Saving…' : 'Save settings'}</button>
                  <button className="btn ghost big" disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
                </div>
                {saveError && <div className="error">{saveError}</div>}
              </section>
            </>
          ) : (
          <section className="card">
            <div className="row between" style={{ marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Game settings</h3>
              {me.isHost && <button className="btn small" onClick={openEditor}>Edit settings</button>}
            </div>
            <div className="settings-summary">
              <div>
                <h4>Room</h4>
                <ul>
                  <li>Players: up to {s.maxPlayers}</li>
                  <li>Werewolves: {s.wolves === 'auto' ? 'Auto' : s.wolves}</li>
                </ul>
              </div>
              <div>
                <h4>Roles</h4>
                <ul>{s.roles.map((r) => <li key={r}>{ROLES[r].emoji} {ROLES[r].name}</li>)}</ul>
              </div>
              <div>
                <h4>Player timer</h4>
                <ul>
                  <li>Discussion time: {s.discussionTime ? `${s.discussionTime} seconds` : '0 seconds (skipped)'}</li>
                  <li>Voting time: {s.votingTime} seconds</li>
                  <li>Night per role: {s.nightTime} seconds</li>
                </ul>
              </div>
              <div>
                <h4>End phase timer</h4>
                <ul>
                  <li>Day: {s.dayDelay} seconds</li>
                  <li>Night: {s.nightDelay} seconds</li>
                  <li>Vote: {s.voteDelay} seconds</li>
                  <li>Result: {s.resultDelay} seconds</li>
                </ul>
              </div>
              <div>
                <h4>Game balancing</h4>
                <ul>
                  <li>Anonymous vote: {s.anonymousVote ? 'ON' : 'OFF'}</li>
                  <li>Hidden role on death: {s.revealRoles ? 'OFF' : 'ON'}</li>
                </ul>
              </div>
            </div>
            <div style={{ marginTop: 16 }}>
              <BalanceMeter roles={s.roles} players={Math.max(count, 4)} wolves={s.wolves} />
            </div>
          </section>
          )}

          <section className="card">
            {me.isHost ? (
              <>
                <Switch
                  title="🎙️ Be the Game Moderator"
                  hint={state.gmEnabled
                    ? 'On: you narrate and see every role but do not play. At night you call each role in order.'
                    : 'Off: you play like everyone else and count as a player. The game calls the night by itself.'}
                  checked={!!state.gmEnabled}
                  onChange={(v) => act('setGM', { enabled: v })}
                />
                <p className="muted small" style={{ margin: '8px 0 14px' }}>
                  {state.gmEnabled
                    ? 'Use “Make moderator” in the player list to hand the role to someone else.'
                    : 'Turn the moderator role back on if you want to hand it to another player.'}
                </p>
                <button className="btn big" disabled={!enough} onClick={() => act('startGame')}>Start game</button>
                {reading > 0 && <p className="muted small" style={{ marginTop: 10 }}>{reading} {reading === 1 ? 'player is' : 'players are'} still reading the results. They will be left out of the next game unless they return to the lobby first.</p>}
                <p className="muted small" style={{ marginTop: 10 }}>
                  {enough ? 'Everyone ready? Roles are dealt secretly when you start.' : `Waiting for players: ${count} of 4 minimum${state.gmEnabled ? ' (the moderator does not count)' : ' (you count as a player)'}.`}
                </p>
              </>
            ) : (
              <p className="muted" style={{ margin: 0 }}>{state.code ? 'Waiting for the host to start the game…' : 'Waiting for the host to return to the lobby…'}</p>
            )}
          </section>
        </div>

        <div>
          <PlayerList state={state} act={act} isLobby />
          <Chat state={state} act={act} />
        </div>
      </div>
    </main>
  );
}
