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
function toNight(room, votes = {}) { // day -> vote (default: everyone skips) -> next night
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
  const NIGHT_END_MS = room.settings.phaseDelay * 1000;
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

t('Skip vote: more than half of the MAX players (not just those alive) skips the whole vote for 3 seconds, then night', () => {
  const room = voteRoom(8); // 9 players, room maximum is 10, so 6 skips are needed
  const all = room.players.filter((p) => p.id !== room.gmId);
  all.slice(0, 5).forEach((p) => act(room, 'skipVote', p));
  assert.strictEqual(room.phase, 'VOTING', '5 of 10 is not more than half');
  assert.strictEqual(room.votes[all[0].id], -1);
  act(room, 'skipVote', all[5]);
  assert.strictEqual(room.phase, 'RESULT');
  assert.strictEqual(room.result.skipped, true);
  assert.strictEqual(room.endsAt - room.phaseStart, 3000);
  assert.ok(all.every((p) => p.alive), 'nobody was banished');
  advance(room);
  assert.strictEqual(room.phase, 'NIGHT');
});

t('Skip vote can be taken back, and counts as No Vote when the vote is not skipped', () => {
  const room = voteRoom(8);
  const all = room.players.filter((p) => p.id !== room.gmId);
  all.slice(0, 5).forEach((p) => act(room, 'skipVote', p));
  act(room, 'castVote', all[0], { target: all[1].num }); // changed their mind
  act(room, 'skipVote', all[5]);
  assert.strictEqual(room.phase, 'VOTING');
  while (room.phase === 'VOTING') advance(room);
  assert.strictEqual(room.result.skipped, undefined);
  assert.strictEqual(room.result.eliminatedNum, null);
});

t('Phase delay: a setting from 1 to 15 seconds (default 5) used at the end of Daytime, Nighttime and Voting', () => {
  assert.strictEqual(sanitizeSettings({}).phaseDelay, 5);
  assert.strictEqual(sanitizeSettings({ phaseDelay: 0 }).phaseDelay, 1);
  assert.strictEqual(sanitizeSettings({ phaseDelay: 99 }).phaseDelay, 15);
  assert.strictEqual(sanitizeSettings({ phaseDelay: 7 }).phaseDelay, 7);
  const room = setup(['werewolf', 'villager', 'villager', 'villager', 'villager']);
  room.settings.phaseDelay = 7;
  night(room); // daytime hold
  assert.strictEqual(room.phase, 'DAY');
  assert.strictEqual(room.endsAt - room.phaseStart, 7000 + HIDDEN_MS, 'Daytime lasts the delay, plus the time its title card hides it');
  while (room.phase !== 'VOTING') advance(room);
  const players = room.players.filter((p) => p.id !== room.gmId);
  players.slice(0, -1).forEach((p) => actions.castVote(room, p, { target: 0 }));
  assert.ok(!room.voteEnding, 'not closed while a ballot is missing');
  actions.castVote(room, players[players.length - 1], { target: 0 });
  assert.strictEqual(room.voteEnding, true, 'the last ballot closes the vote');
  assert.strictEqual(room.phase, 'VOTING', 'but the count waits');
  assert.strictEqual(room.endsAt - room.phaseStart, 7000);
  throws(() => actions.castVote(room, players[0], { target: players[1].num }), /closed/);
  throws(() => actions.skipVote(room, players[0]), /closed/);
  advance(room);
  assert.strictEqual(room.phase, 'RESULT');
});

t('Title-card transition: the new phase\'s timer starts after the card hides it, and a phase never ends before its card finishes', () => {
  const room = setup(['werewolf', 'villager', 'villager', 'villager', 'villager']);
  enterNight(room);
  assert.strictEqual(room.endsAt - room.phaseStart, room.settings.nightTime * 1000 + HIDDEN_MS, 'first night timer includes the 3s the card hides it');
  while (room.phase !== 'VOTING') advance(room);
  assert.strictEqual(room.endsAt - room.phaseStart, room.settings.votingTime * 1000 + HIDDEN_MS);
  room.settings.phaseDelay = 1;
  room.players.filter((p) => p.id !== room.gmId).forEach((p) => actions.castVote(room, p, { target: 0 })); // everyone votes at once
  assert.ok(room.voteEnding);
  assert.ok(room.endsAt - room.splashAt >= TOTAL_MS, 'the vote count waits for the VOTING card to finish (>= 4s after the phase began)');
});

console.log(`\n${n} rule checks passed.`);
