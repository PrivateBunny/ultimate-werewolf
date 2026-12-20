// Deterministic checks of each role's rule from Werewolf.xlsx, run directly against the game engine.
// Usage: npm run test:rules
const assert = require('assert');
const { sanitizeSettings } = require('../server/game/settings');
const { addPlayer } = require('../server/game/store');
const { enterNight, advance, hunterTimeout } = require('../server/game/flow');
const { actions } = require('../server/game/actions');
const { HIDDEN_MS, TOTAL_MS } = require('../shared/transition');

function setup(roles) {
  const room = {
    id: 't', code: 'TEST', gmId: null, gmNotes: [], exiled: null, muted: null, wolvesBlocked: false, tannerWon: false,
    settings: sanitizeSettings({ maxPlayers: 10, roles: ['villager', 'werewolf', 'seer'], nightTime: 15, anonymousVote: false }),
    locked: true, started: true, phase: 'LOBBY', round: 0, phaseStart: 0, endsAt: null, players: [], nextNum: 1,
    chat: [], log: [], night: null, votes: null, voteOrder: [], result: null, pending: null, pendingWinner: null, winner: null,
  };
  room.gmId = addPlayer(room, 'GM', null).id;
  roles.forEach((r, i) => { addPlayer(room, 'P' + (i + 1), null).role = r; });
  enterNight(room);
  return room;
}
const P = (room, role) => room.players.find((p) => p.role === role && p.id !== room.gmId);
const V = (room, i) => room.players.filter((p) => p.role === 'villager')[i];
// Once every ballot is in the vote waits the phase delay before counting; the tests step over that wait
// (a separate test below checks the wait itself).
const act = (room, name, who, payload = {}) => {
  const r = actions[name](room, who, payload);
  if (name === 'castVote' && room.voteEnding) advance(room);
  return r;
};
const throws = (fn, re) => assert.throws(fn, (e) => re.test(e.message));
const step = (room) => room.night && room.night.step;
// After the last role acts the night waits (NIGHT_END_MS) before daybreak; this skips that wait.
const dawn = (room) => { if (room.night && room.night.ending) advance(room); };

// Plays out a night: `plan` maps role -> [action, payload]. Roles not in the plan do nothing (timeout via endStep).
function night(room, plan = {}) {
  let guard = 0;
  while (room.phase === 'NIGHT' && guard++ < 20) {
    const s = step(room);
    const who = P(room, s);
    const [name, payload] = plan[s] || [null];
    if (name) act(room, name, who, payload);
    else if (s === 'werewolf') room.players.filter((p) => p.role === 'werewolf').forEach((w) => act(room, 'wolfVote', w, { target: 0 }));
    else advance(room); // time runs out
  }
}
function toNight(room, votes = {}) { // day -> vote (default: everyone votes No Vote) -> next night
  let guard = 0;
  while (room.phase !== 'NIGHT' && room.phase !== 'ENDED' && guard++ < 20) {
    if (room.pending) hunterTimeout(room);
    else if (room.phase === 'VOTING' && room.voteEnding) advance(room); // the pause before the count
    else if (room.phase === 'VOTING') {
      room.players.filter((p) => p.alive && p.id !== room.gmId && p.num !== room.exiled).forEach((p) => {
        if (room.phase === 'VOTING') act(room, 'castVote', p, { target: votes[p.num] === p.num ? 0 : votes[p.num] || 0 }); // nobody votes for themselves
      });
    } else advance(room);
  }
}
const logs = (room) => room.log.map((l) => l.text).join('\n');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok  -', name); };

t('night calls roles in the sheet order (Priest, Bodyguard, Werewolves, Witch, Seer, Spellcaster, Old Hag)', () => {
  const room = setup(['priest', 'bodyguard', 'werewolf', 'witch', 'seer', 'spellcaster', 'oldhag', 'villager']);
  const seen = [];
  while (step(room)) { seen.push(step(room)); advance(room); }
  assert.deepStrictEqual(seen, ['priest', 'bodyguard', 'werewolf', 'witch', 'seer', 'spellcaster', 'oldhag']);
});

t('after the last role acts, the night waits before daybreak so the moderator can read the log', () => {
  const room = setup(['werewolf', 'seer', 'villager', 'villager', 'villager']);
  const NIGHT_END_MS = room.settings.nightDelay * 1000;
  const victim = V(room, 0);
  act(room, 'wolfVote', P(room, 'werewolf'), { target: victim.num });
  act(room, 'seerCheck', P(room, 'seer'), { target: V(room, 1).num }); // the last role to act
  assert.strictEqual(room.phase, 'NIGHT', 'still night right after the last action');
  assert.ok(room.night.ending && room.night.step === null);
  assert.ok(victim.alive, 'nobody dies until daybreak');
  assert.ok(room.endsAt - Date.now() > NIGHT_END_MS - 1500 && room.endsAt - Date.now() <= NIGHT_END_MS, 'a ' + NIGHT_END_MS / 1000 + 's pause is running');
  throws(() => act(room, 'seerCheck', P(room, 'seer'), { target: 2 }), /not your turn/);
  assert.match(room.gmNotes.map((x) => x.text).join('\n'), /All roles have acted/);
  act(room, 'gmSkip', room.players.find((p) => p.id === room.gmId)); // the moderator can skip the wait
  assert.strictEqual(room.phase, 'DAY');
  assert.ok(!victim.alive, 'the victim dies at daybreak');
});

t('the pause also runs when the last role times out, and ends by itself on the timer', () => {
  const room = setup(['werewolf', 'seer', 'villager', 'villager', 'villager']);
  act(room, 'wolfVote', P(room, 'werewolf'), { target: 0 });
  advance(room); // the Seer runs out of time
  assert.ok(room.night.ending && room.phase === 'NIGHT');
  advance(room); // timer reaches the end of the pause
  assert.strictEqual(room.phase, 'DAY');
});

t('a role can only act while it is being called', () => {
  const room = setup(['priest', 'werewolf', 'seer', 'villager', 'villager']);
  throws(() => act(room, 'seerCheck', P(room, 'seer'), { target: 2 }), /not your turn/);
  throws(() => act(room, 'priestBless', V(room, 0), { target: 2 }), /not your turn/);
});

t('Priest: blessing stops the next kill, then is used up; the Priest cannot bless himself', () => {
  const room = setup(['werewolf', 'seer', 'priest', 'villager', 'villager']);
  const priest = P(room, 'priest'); const v = V(room, 0);
  throws(() => act(room, 'priestBless', priest, { target: priest.num }), /himself/);
  night(room, { priest: ['priestBless', { target: v.num }], werewolf: null });
  room.night = room.night || null;
  assert.ok(v.blessed && priest.blessingUsed);
  room.settings.revealRoles = true; // (with roles hidden, a used-up role is still called as a decoy)
  toNight(room);
  const wolf = P(room, 'werewolf');
  assert.strictEqual(step(room), 'werewolf', 'priest is no longer called after using the blessing');
  act(room, 'wolfVote', wolf, { target: v.num });
  night(room);
  assert.ok(v.alive && !v.blessed, 'blessed player survived the attack');
});

t('Tough Guy: dies the following night, and players are told nobody died', () => {
  const room = setup(['werewolf', 'seer', 'toughguy', 'villager', 'villager']);
  const tg = P(room, 'toughguy');
  act(room, 'wolfVote', P(room, 'werewolf'), { target: tg.num });
  night(room);
  assert.ok(tg.alive && tg.doomed);
  assert.match(logs(room), /Nobody died last night/);
  toNight(room);
  night(room);
  assert.ok(!tg.alive, 'died the next night');
});

t('Diseased: eaten by the wolves, so they cannot hunt the following night', () => {
  const room = setup(['werewolf', 'seer', 'diseased', 'villager', 'villager', 'villager']);
  room.settings.revealRoles = true; // (with roles hidden, the blocked wolves are still called as a decoy)
  const d = P(room, 'diseased');
  act(room, 'wolfVote', P(room, 'werewolf'), { target: d.num });
  night(room);
  assert.ok(!d.alive);
  toNight(room);
  assert.strictEqual(step(room), 'seer', 'werewolf step skipped');
  assert.ok(room.night.wolvesBlocked && room.night.wolfTarget === null);
  night(room);
  assert.match(logs(room), /Nobody died last night/);
});

t('Cupid: soulmates die together at night, but banishment does not break the bond', () => {
  const room = setup(['werewolf', 'seer', 'cupid', 'villager', 'villager', 'villager']);
  const a = V(room, 0); const b = V(room, 1);
  act(room, 'cupidPick', P(room, 'cupid'), { a: a.num, b: b.num });
  act(room, 'wolfVote', P(room, 'werewolf'), { target: a.num });
  night(room);
  assert.ok(!a.alive && !b.alive, 'partner died of a broken heart');
  const room2 = setup(['werewolf', 'seer', 'cupid', 'villager', 'villager', 'villager']);
  const c = V(room2, 0); const d = V(room2, 1);
  act(room2, 'cupidPick', P(room2, 'cupid'), { a: c.num, b: d.num });
  night(room2);
  toNight(room2, Object.fromEntries(room2.players.map((p) => [p.num, c.num])));
  assert.ok(!c.alive && d.alive, 'lynching one soulmate does not kill the other');
});

t('Cupid linked with a werewolf (Cupid can link himself): if the wolves kill Cupid, that werewolf dies of a broken heart too', () => {
  const room = setup(['werewolf', 'werewolf', 'seer', 'cupid', 'villager', 'villager', 'villager']);
  const cupid = P(room, 'cupid'); const wolves = room.players.filter((p) => p.role === 'werewolf');
  act(room, 'cupidPick', cupid, { a: cupid.num, b: wolves[0].num });
  wolves.forEach((w) => act(room, 'wolfVote', w, { target: cupid.num }));
  night(room);
  assert.ok(!cupid.alive, 'Cupid was killed by the wolves');
  assert.ok(!wolves[0].alive, 'the linked werewolf died with him');
  assert.ok(wolves[1].alive, 'the other werewolf lives');
  assert.match(logs(room), new RegExp(`${wolves[0].name} died of a broken heart`));
});

t('Bodyguard: protects from the wolves, never himself, never the same player twice in a row', () => {
  const room = setup(['werewolf', 'seer', 'bodyguard', 'villager', 'villager']);
  const bg = P(room, 'bodyguard'); const v = V(room, 0);
  throws(() => act(room, 'bodyguardProtect', bg, { target: bg.num }), /himself/);
  act(room, 'bodyguardProtect', bg, { target: v.num });
  act(room, 'wolfVote', P(room, 'werewolf'), { target: v.num });
  night(room);
  assert.ok(v.alive);
  toNight(room);
  throws(() => act(room, 'bodyguardProtect', bg, { target: v.num }), /two nights in a row/);
});

t('Witch: one use per game, heal or poison', () => {
  const room = setup(['werewolf', 'seer', 'witch', 'villager', 'villager']);
  const w = P(room, 'witch'); const v = V(room, 0); const v2 = V(room, 1);
  act(room, 'wolfVote', P(room, 'werewolf'), { target: v.num });
  act(room, 'witchHeal', w);
  night(room);
  assert.ok(v.alive && w.abilityUsed);
  toNight(room);
  assert.notStrictEqual(step(room), 'witch', 'witch is not called again');
  assert.ok(v2.alive);
});

t('Seer: Lycan looks like a wolf, Sorcerer looks like a villager; Sorcerer finds the Seer', () => {
  const room = setup(['werewolf', 'seer', 'lycan', 'sorcerer', 'villager']);
  const seer = P(room, 'seer');
  act(room, 'wolfVote', P(room, 'werewolf'), { target: 0 });
  act(room, 'seerCheck', seer, { target: P(room, 'lycan').num });
  assert.ok(room.night.seerResult.isWolf);
  act(room, 'sorcererCheck', P(room, 'sorcerer'), { target: seer.num });
  assert.ok(room.night.sorcererResult.isSeer);
  night(room);
  toNight(room);
  night(room, { werewolf: null, seer: ['seerCheck', { target: P(room, 'sorcerer').num }] });
  assert.ok(seer.visions.length === 2 && /not on the wolf team/.test(seer.visions[1].text));
});

t('Spellcaster silences (still votes); Old Hag removes a player from chat, voting and being voted', () => {
  const room = setup(['werewolf', 'seer', 'spellcaster', 'oldhag', 'villager', 'villager']);
  const sc = P(room, 'spellcaster'); const hag = P(room, 'oldhag'); const v = V(room, 0); const seer = P(room, 'seer');
  act(room, 'wolfVote', P(room, 'werewolf'), { target: 0 });
  act(room, 'seerCheck', seer, { target: v.num });
  act(room, 'spellcasterMute', sc, { target: v.num });
  act(room, 'oldHagPox', hag, { target: seer.num });
  dawn(room);
  assert.strictEqual(room.phase, 'DAY');
  advance(room); // (chat is locked during the Daytime hold; talk happens in the discussion)
  throws(() => act(room, 'chat', v, { text: 'hi' }), /silenced/);
  throws(() => act(room, 'chat', seer, { text: 'hi' }), /away/);
  act(room, 'chat', sc, { text: 'hello' });
  while (room.phase !== 'VOTING') advance(room);
  throws(() => act(room, 'castVote', seer, { target: 0 }), /away/);
  throws(() => act(room, 'castVote', v, { target: seer.num }), /away/);
  act(room, 'castVote', v, { target: sc.num });
  toNight(room);
  assert.strictEqual(room.muted, null);
  night(room, { werewolf: null });
  throws(() => act(room, 'spellcasterMute', sc, { target: v.num }), /not your turn|twice/);
});

t('Prince survives the first banishment; Mayor counts as two votes', () => {
  const room = setup(['werewolf', 'seer', 'prince', 'mayor', 'villager', 'villager']);
  const prince = P(room, 'prince'); const mayor = P(room, 'mayor');
  night(room);
  toNight(room, Object.fromEntries(room.players.map((p) => [p.num, prince.num])));
  assert.ok(prince.alive && prince.princeRevealed);
  assert.match(logs(room), /revealed as the Prince/);
  const room2 = setup(['werewolf', 'seer', 'mayor', 'villager', 'villager', 'villager']);
  const m = P(room2, 'mayor'); const a = V(room2, 0); const b = V(room2, 1);
  night(room2);
  while (room2.phase !== 'VOTING') advance(room2);
  act(room2, 'castVote', m, { target: a.num });
  act(room2, 'castVote', V(room2, 2), { target: a.num }); // a: 2+1 = 3 votes
  act(room2, 'castVote', a, { target: b.num });
  act(room2, 'castVote', b, { target: a.num }); // wait: a gets 4
  act(room2, 'castVote', P(room2, 'werewolf'), { target: b.num });
  act(room2, 'castVote', P(room2, 'seer'), { target: b.num });
  assert.strictEqual(room2.result.tally[0].name, a.name);
  assert.strictEqual(room2.result.tally[0].count, 4, 'mayor vote counted twice (2 + 1 + 1)');
});

t('Hunter: shoots one player or spares everyone; Old Hag victim is safe from the shot', () => {
  const room = setup(['werewolf', 'seer', 'hunter', 'oldhag', 'villager', 'villager']);
  const h = P(room, 'hunter'); const hag = P(room, 'oldhag'); const v = V(room, 0);
  act(room, 'wolfVote', P(room, 'werewolf'), { target: h.num });
  act(room, 'seerCheck', P(room, 'seer'), { target: v.num });
  act(room, 'oldHagPox', hag, { target: v.num });
  dawn(room);
  assert.ok(!h.alive && room.pending && room.pending.playerId === h.id);
  throws(() => act(room, 'hunterShoot', h, { target: v.num }), /safe from your shot/);
  act(room, 'hunterShoot', h, { target: hag.num });
  assert.ok(!hag.alive && !room.pending);
});

t('Tanner wins when killed, and the game goes on', () => {
  const room = setup(['werewolf', 'seer', 'tanner', 'villager', 'villager', 'villager']);
  const tn = P(room, 'tanner');
  act(room, 'wolfVote', P(room, 'werewolf'), { target: tn.num });
  night(room);
  assert.ok(!tn.alive && room.tannerWon && !room.pendingWinner);
});

t('Villagers win when the last werewolf is banished', () => {
  const room = setup(['werewolf', 'seer', 'villager', 'villager', 'villager']);
  night(room);
  toNight(room, Object.fromEntries(room.players.map((p) => [p.num, P(room, 'werewolf').num])));
  advance(room);
  assert.strictEqual(room.phase, 'ENDED');
  assert.strictEqual(room.winner, 'village');
});

function voteRoom(n) { // werewolf + n villagers, at the voting stage
  const room = setup(['werewolf', ...Array(n).fill('villager')]);
  night(room);
  while (room.phase !== 'VOTING') advance(room);
  return room;
}
const voters6 = (room, target) => room.players.filter((p) => p.id !== room.gmId && p.id !== target.id);

t('No Vote counts as one vote: it blocks a banishment when it ties the most-voted player', () => {
  const room = voteRoom(5); // 6 players
  const target = V(room, 0);
  const o = voters6(room, target);
  act(room, 'castVote', o[0], { target: target.num });
  act(room, 'castVote', o[1], { target: target.num });
  act(room, 'castVote', o[2], { target: target.num }); // 3 votes
  act(room, 'castVote', o[3], { target: 0 });
  act(room, 'castVote', o[4], { target: 0 });
  act(room, 'castVote', target, { target: 0 });         // 3 No Votes: tied with the most-voted player
  assert.strictEqual(room.result.eliminatedNum, null);
  assert.strictEqual(room.result.blocked, true);
  assert.ok(target.alive);
  assert.deepStrictEqual(room.result.tally.map((t) => [t.name, t.count]).sort(), [['No Vote', 3], [target.name, 3]].sort());
});

t('No Vote loses to a bigger vote: the most-voted player is still banished', () => {
  const room2 = voteRoom(5);
  const t2 = V(room2, 0); const p2 = voters6(room2, t2);
  act(room2, 'castVote', p2[0], { target: t2.num });
  act(room2, 'castVote', p2[1], { target: t2.num });
  act(room2, 'castVote', p2[2], { target: t2.num });
  act(room2, 'castVote', p2[3], { target: 0 });
  act(room2, 'castVote', p2[4], { target: p2[3].num }); // 1 No Vote, 1 stray vote
  while (room2.phase === 'VOTING') advance(room2); // time runs out, then the pause; the target never voted: a No Vote too (2 in all)
  assert.strictEqual(room2.result.eliminatedNum, t2.num);
  assert.ok(!t2.alive);
});

t('Players who never vote count as No Vote', () => {
  const room = voteRoom(5);
  const target = V(room, 0);
  const o = voters6(room, target);
  act(room, 'castVote', o[0], { target: target.num });
  act(room, 'castVote', o[1], { target: target.num }); // 2 votes, the other 4 never vote
  while (room.phase === 'VOTING') advance(room);
  assert.strictEqual(room.result.noVote, 4);
  assert.strictEqual(room.result.eliminatedNum, null);
});

t('End phase timing: Daytime / Nighttime / Voting pauses 1-10s (default 5), Voting result 1-15s (default 10)', () => {
  const d = sanitizeSettings({});
  assert.deepStrictEqual([d.dayDelay, d.nightDelay, d.voteDelay, d.resultDelay], [5, 5, 5, 10]);
  assert.deepStrictEqual([d.discussionTime, d.votingTime, d.nightTime, d.anonymousVote, d.revealRoles], [0, 120, 45, true, false], 'new defaults');
  const hi = sanitizeSettings({ dayDelay: 99, nightDelay: 99, voteDelay: 99, resultDelay: 99 });
  assert.deepStrictEqual([hi.dayDelay, hi.nightDelay, hi.voteDelay, hi.resultDelay], [10, 10, 10, 15]);
  const lo = sanitizeSettings({ dayDelay: 0, nightDelay: 0, voteDelay: 0, resultDelay: 0 });
  assert.deepStrictEqual([lo.dayDelay, lo.nightDelay, lo.voteDelay, lo.resultDelay], [1, 1, 1, 1]);
  const room = setup(['werewolf', 'villager', 'villager', 'villager', 'villager']);
  Object.assign(room.settings, { dayDelay: 7, nightDelay: 3, voteDelay: 6, resultDelay: 9 });
  night(room); // daytime hold
  assert.strictEqual(room.phase, 'DAY');
  assert.strictEqual(room.endsAt - room.phaseStart, 7000 + HIDDEN_MS, 'Daytime lasts its delay, plus the time its title card hides it');
  while (room.phase !== 'VOTING') advance(room);
  const players = room.players.filter((p) => p.id !== room.gmId);
  players.slice(0, -1).forEach((p) => actions.castVote(room, p, { target: 0 }));
  assert.ok(!room.voteEnding, 'not closed while a ballot is missing');
  actions.castVote(room, players[players.length - 1], { target: 0 });
  assert.strictEqual(room.voteEnding, true, 'the last ballot closes the vote');
  assert.strictEqual(room.phase, 'VOTING', 'but the count waits');
  assert.strictEqual(room.endsAt - room.phaseStart, 6000, 'the Voting pause');
  throws(() => actions.castVote(room, players[0], { target: players[1].num }), /closed/);
  advance(room);
  assert.strictEqual(room.phase, 'RESULT');
  assert.strictEqual(room.endsAt - room.phaseStart, 9000, 'the Voting result screen lasts its own setting');
});

t('Werewolf count: automatic by player count (<7 -> 1, 7-10 -> 2, >10 -> 3), or 1-3 by hand; up to 15 players', () => {
  const { wolfCount, buildDeck } = require('../shared/deck');
  const auto = [4, 6, 7, 10, 11, 15].map((n) => wolfCount(n));
  assert.deepStrictEqual(auto, [1, 1, 2, 2, 3, 3]);
  assert.strictEqual(sanitizeSettings({}).wolves, 'auto', 'default is automatic');
  assert.strictEqual(sanitizeSettings({ wolves: 'auto' }).wolves, 'auto');
  assert.strictEqual(sanitizeSettings({ wolves: 9 }).wolves, 3, 'manual is capped at 3');
  assert.strictEqual(sanitizeSettings({ wolves: 0 }).wolves, 1);
  assert.strictEqual(sanitizeSettings({ maxPlayers: 99 }).maxPlayers, 15);
  assert.strictEqual(sanitizeSettings({}).maxPlayers, 10, 'default is 10');
  assert.strictEqual(buildDeck(['villager', 'werewolf'], 12, 'auto').wolves, 3);
  assert.strictEqual(buildDeck(['villager', 'werewolf'], 12, 1).wolves, 1, 'manual overrides the player count');
  assert.strictEqual(buildDeck(['villager', 'werewolf'], 15, 3).villagers, 12);
  assert.ok(buildDeck(['villager', 'werewolf'], 4, 2).error, 'half the village as wolves is refused (they would win at once)');
  const d = buildDeck(['villager', 'werewolf'], 8, 'auto'); // 8 players in the lobby -> 2 werewolves dealt
  assert.strictEqual(d.deck.filter((r) => r === 'werewolf').length, 2);
});

t('Hidden role on death: a dead role is still called at night, for 2-5s, and nobody can use that call', () => {
  const room = setup(['werewolf', 'seer', 'villager', 'villager', 'villager', 'villager']);
  room.settings.revealRoles = false;
  const seer = P(room, 'seer'); seer.alive = false;
  enterNight(room);
  const seen = [];
  for (let i = 0; i < 6 && step(room); i++) {
    seen.push(step(room));
    if (step(room) === 'seer') {
      assert.strictEqual(room.night.decoy, true, 'the dead Seer is called as a decoy');
      const ms = room.night.decoyEndsAt - Date.now();
      assert.ok(ms >= 1500 && ms <= 5000 + HIDDEN_MS + 1000, 'a short random wait (2-5s) on its own decoy timer');
      assert.ok(room.endsAt - Date.now() > room.settings.nightTime * 1000 - 1500, 'the visible countdown is still the normal night time per role call');
      throws(() => act(room, 'seerCheck', seer, { target: V(room, 0).num }), /./);
    }
    if (step(room) === 'werewolf') act(room, 'wolfVote', P(room, 'werewolf'), { target: V(room, 0).num });
    else advance(room);
  }
  assert.ok(seen.includes('seer'), 'the Seer was called although dead');
  // with roles revealed on death the dead role is skipped, as before
  const room2 = setup(['werewolf', 'seer', 'villager', 'villager', 'villager', 'villager']);
  room2.settings.revealRoles = true; P(room2, 'seer').alive = false;
  enterNight(room2);
  const seen2 = []; while (step(room2)) { seen2.push(step(room2)); advance(room2); }
  assert.ok(!seen2.includes('seer'));
});

t('Seer visions carry the result (wolf / not) and the target, for the red / green colouring', () => {
  const room = setup(['werewolf', 'seer', 'villager', 'villager', 'villager', 'villager']);
  const seer = P(room, 'seer'); const wolf = P(room, 'werewolf');
  while (room.night && room.night.step !== 'seer') advance(room);
  if (!room.night) enterNight(room);
  while (room.night.step && room.night.step !== 'seer') { if (room.night.step === 'werewolf') act(room, 'wolfVote', wolf, { target: V(room, 0).num }); else advance(room); }
  act(room, 'seerCheck', seer, { target: wolf.num });
  const v = seer.visions[seer.visions.length - 1];
  assert.deepStrictEqual([v.kind, v.num, v.isWolf], ['seer', wolf.num, true]);
});

t('Chat is open during voting (for living players who are not away or silenced)', () => {
  const room = setup(['werewolf', 'villager', 'villager', 'villager', 'villager']);
  night(room);
  while (room.phase !== 'VOTING') advance(room);
  const p = room.players.find((x) => x.id !== room.gmId && x.alive);
  actions.chat(room, p, { text: 'I think it was Bob' });
  assert.ok(room.chat.some((m) => m.text === 'I think it was Bob' && m.channel === 'public'), 'living players can talk while voting');
  room.muted = p.num; p.lastChat = 0;
  throws(() => actions.chat(room, p, { text: 'more' }), /silenced/);
});

t('Chat is locked for everyone (moderator too) while a phase is ending', () => {
  const room = setup(['werewolf', 'villager', 'villager', 'villager', 'villager']);
  const p = room.players.find((x) => x.id !== room.gmId && x.alive);
  const gm = room.players.find((x) => x.id === room.gmId);
  const tryChat = (who) => { who.lastChat = 0; actions.chat(room, who, { text: 'hi' }); };
  const locked = () => { throws(() => tryChat(p), /locked/); if (gm) throws(() => tryChat(gm), /locked/); };
  enterNight(room);
  while (!room.night.ending) { if (room.night.step === 'werewolf') act(room, 'wolfVote', P(room, 'werewolf'), { target: V(room, 0).num }); else advance(room); }
  locked(); // night wrap-up
  advance(room);
  assert.strictEqual(room.phase, 'DAY'); locked(); // daytime hold
  while (room.phase !== 'VOTING') advance(room);
  tryChat(p); // voting itself is open
  room.players.filter((x) => x.id !== room.gmId && x.alive).forEach((x) => actions.castVote(room, x, { target: 0 }));
  assert.ok(room.voteEnding); locked(); // vote closing
  advance(room);
  assert.strictEqual(room.phase, 'RESULT'); locked(); // result screen
});

t('Title-card transition: the new phase\'s timer starts after the card hides it, and a phase never ends before its card finishes', () => {
  const room = setup(['werewolf', 'villager', 'villager', 'villager', 'villager']);
  enterNight(room);
  assert.strictEqual(room.endsAt - room.phaseStart, room.settings.nightTime * 1000 + HIDDEN_MS, 'first night timer includes the 3s the card hides it');
  while (room.phase !== 'VOTING') advance(room);
  assert.strictEqual(room.endsAt - room.phaseStart, room.settings.votingTime * 1000 + HIDDEN_MS);
  room.settings.voteDelay = 1;
  room.players.filter((p) => p.id !== room.gmId).forEach((p) => actions.castVote(room, p, { target: 0 })); // everyone votes at once
  assert.ok(room.voteEnding);
  assert.ok(room.endsAt - room.splashAt >= TOTAL_MS, 'the vote count waits for the VOTING card to finish (>= 4s after the phase began)');
});

console.log(`\n${n} rule checks passed.`);
