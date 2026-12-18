// End-to-end check with bots. Plays full games (random role sets) over real sockets:
// the Game Moderator calls every role in order, called players use their abilities, and each
// game is checked for visibility leaks (non-moderators must never see hidden roles).
// Usage: start the server, then `URL=http://localhost:3000 GAMES=4 npm run test:smoke`
const { io } = require('socket.io-client');
const { ROLE_ORDER, ROLES } = require('../shared/roles');

const URL = process.env.URL || 'http://localhost:3000';
const GAMES = Number(process.env.GAMES || 3);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (cond, msg) => { if (!cond) throw new Error('FAIL: ' + msg); console.log('ok  -', msg); };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function client(name) {
  const s = io(URL, { transports: ['websocket'] });
  const c = { name, s, state: null, acted: '', emit: (ev, p = {}) => new Promise((r) => s.emit(ev, p, r)) };
  s.on('state', (st) => { c.state = st; c.onState && c.onState(st); });
  return c;
}

// What a bot does when its role is called.
async function botNight(c, st) {
  const n = st.night;
  if (!n || !n.called || n.done) return;
  const key = `${st.round}-${n.kind}`;
  if (c.acted === key) return;
  c.acted = key;
  const others = st.players.filter((p) => p.alive && !p.isGM && p.num !== st.me.num);
  const all = st.players.filter((p) => p.alive && !p.isGM);
  const t = () => pick(others).num;
  let r = { ok: true };
  switch (n.kind) {
    case 'cupid': { const a = pick(all).num; r = await c.emit('cupidPick', { a, b: pick(all.filter((p) => p.num !== a)).num }); break; }
    case 'priest': r = await c.emit('priestBless', { target: t() }); break;
    case 'bodyguard': r = await c.emit('bodyguardProtect', { target: pick(others.filter((p) => p.num !== n.blocked)).num }); break;
    case 'werewolf': {
      const prey = others.filter((p) => p.role !== 'werewolf');
      r = await c.emit('wolfVote', { target: Math.min(...prey.map((p) => p.num)) });
      break;
    }
    case 'witch': {
      const x = Math.random();
      if (x < 0.4) r = await c.emit('witchPoison', { target: t() });
      else if (x < 0.7 && n.victim) r = await c.emit('witchHeal');
      else r = await c.emit('nightPass');
      break;
    }
    case 'seer': r = await c.emit('seerCheck', { target: t() }); break;
    case 'sorcerer': r = await c.emit('sorcererCheck', { target: t() }); break;
    case 'spellcaster': r = await c.emit('spellcasterMute', { target: pick(all.filter((p) => !(n.history || []).includes(p.num))).num }); break;
    case 'oldhag': r = await c.emit('oldHagPox', { target: t() }); break;
    default: break;
  }
  if (!r.ok) throw new Error(`${n.kind} action rejected: ${r.error}`);
}

function checkVisibility(c, st) {
  if (st.phase === 'LOBBY' || st.phase === 'ENDED') return;
  for (const p of st.players) {
    if (c.isGM) { if (p.role == null) throw new Error('GM cannot see a role'); continue; }
    if (p.num === st.me.num || p.isGM || !p.alive) continue;
    const allowed = [null, 'prince'].concat(st.me.role === 'werewolf' ? ['werewolf'] : []);
    if (!allowed.includes(p.role)) throw new Error(`${c.name} (${st.me.role}) can see ${p.name} is ${p.role}`);
  }
  if (!c.isGM && (st.gmNotes || st.intel)) throw new Error('player received moderator notes');
}

async function playGame(n) {
  const optional = ROLE_ORDER.filter((r) => !ROLES[r].required);
  const extras = optional.sort(() => Math.random() - 0.5).slice(0, 4 + (n % 4)); // with the seer: 5-8 special roles (+2 wolves fits 10 players)
  const roles = ['villager', 'werewolf', 'seer', ...extras];
  console.log(`\n--- game ${n + 1}: ${roles.join(', ')}`);
  const gm = client('Moderator');
  gm.isGM = true;
  const ps = Array.from({ length: 10 }, (_, i) => client('P' + (i + 1)));
  const settings = { maxPlayers: 10, roles, discussionTime: 15, votingTime: 10, nightTime: 15, dayDelay: 1, nightDelay: 1, voteDelay: 1, resultDelay: 3, anonymousVote: true };
  const created = await gm.emit('createRoom', { name: 'Moderator', settings });
  ok(created.ok && created.code, 'room created ' + created.code);
  await gm.emit('setLock', { locked: true });
  let r = await ps[0].emit('joinRoom', { code: created.code, name: 'P1' });
  ok(!r.ok, 'locked room rejects joins');
  await gm.emit('setLock', { locked: false });
  for (const c of ps) { r = await c.emit('joinRoom', { code: created.code, name: c.name }); if (!r.ok) throw new Error(c.name + ': ' + r.error); }
  ok(true, '10 players + moderator joined');
  const eleventh = client('Extra');
  r = await eleventh.emit('joinRoom', { code: created.code, name: 'Extra' });
  ok(!r.ok, 'room is full at 10 players plus the moderator');
  eleventh.s.close();
  await sleep(200);
  // --- the moderator can change settings in the lobby; nobody else can
  const changed = { ...settings, discussionTime: 30, nightTime: 20, anonymousVote: false, revealRoles: false };
  r = await ps[0].emit('updateSettings', { settings: changed });
  ok(!r.ok, 'players cannot change settings (' + r.error + ')');
  r = await gm.emit('updateSettings', { settings: { ...settings, maxPlayers: 5 } });
  ok(!r.ok, 'limit cannot drop below the 10 joined players');
  r = await gm.emit('updateSettings', { settings: { ...settings, roles: ROLE_ORDER } });
  ok(!r.ok, 'too many roles for the limit is rejected');
  r = await gm.emit('updateSettings', { settings: changed });
  ok(r.ok, 'moderator saved new settings');
  await sleep(250);
  ok(ps[0].state.settings.discussionTime === 30 && ps[0].state.settings.anonymousVote === false && ps[0].state.settings.nightTime === 20, 'every player sees the new settings');
  r = await gm.emit('updateSettings', { settings });
  ok(r.ok && gm.state.settings.anonymousVote === true, 'moderator restored the settings for the game');

  r = await ps[0].emit('startGame');
  ok(!r.ok, 'only the moderator can start');

  const errors = [];
  const guard = (fn) => (st) => Promise.resolve(fn(st)).catch((e) => errors.push(e.message));
  let lastChange = Date.now();
  let rounds = 0;
  for (const c of ps) {
    c.onState = guard(async (st) => {
      checkVisibility(c, st);
      if (st.phase === 'NIGHT') await botNight(c, st);
      if (st.pending && st.pending.mustShoot && c.acted !== 'hunter' + st.round) {
        c.acted = 'hunter' + st.round;
        const live = st.players.filter((p) => p.alive && !p.isGM && p.num !== st.me.num && !p.exiled);
        const rr = await c.emit('hunterShoot', { target: Math.random() < 0.7 ? pick(live).num : 0 });
        if (!rr.ok && rr.error !== 'You have no shot to take.') throw new Error('hunter: ' + rr.error);
      }
      if (st.phase === 'VOTING' && st.voting && st.voting.canVote && st.voting.myVote === null && c.acted !== 'vote' + st.round) {
        c.acted = 'vote' + st.round;
        const live = st.players.filter((p) => p.alive && !p.isGM && p.num !== st.me.num && !p.exiled);
        const rr = await c.emit('castVote', { target: Math.random() < 0.1 ? 0 : pick(live).num });
        if (!rr.ok && rr.error !== 'Voting is not open.') throw new Error('vote: ' + rr.error); // not open = vote closed a moment earlier
      }
    });
  }
  let sawNightCall = false;
  let sawPause = 0;
  gm.onState = guard(async (st) => {
    checkVisibility(gm, st);
    lastChange = Date.now();
    if (st.round > rounds) rounds = st.round;
    if (st.phase === 'NIGHT' && st.night && st.night.step) sawNightCall = true;
    if (st.phase === 'NIGHT' && st.night && st.night.ending) { // every role has acted: the pause before daytime
      if (!sawPause) { sawPause = st.endsAt - st.serverNow; }
      await sleep(60); await gm.emit('gmSkip'); // skip it, to keep the test fast
    }
    if (['DAY', 'DISCUSSION', 'RESULT'].includes(st.phase) && !st.pending) { await sleep(60); await gm.emit('gmSkip'); }
  });

  r = await gm.emit('startGame');
  ok(r.ok, 'moderator started the game');
  r = await gm.emit('updateSettings', { settings: changed });
  ok(!r.ok, 'settings are locked after the game starts (' + r.error + ')');
  const late = client('Late');
  r = await late.emit('joinRoom', { code: created.code, name: 'Late' });
  ok(!r.ok, 'code expired after start');
  late.s.close();

  const t0 = Date.now();
  while (!(gm.state && gm.state.phase === 'ENDED')) {
    if (errors.length) throw new Error(errors[0]);
    if (Date.now() - t0 > 170000) throw new Error('game did not finish: ' + gm.state.phase + ' round ' + gm.state.round);
    if (Date.now() - lastChange > 4000 && gm.state.phase === 'NIGHT') await gm.emit('gmSkip'); // unstick a night
    await sleep(100);
  }
  if (errors.length) throw new Error(errors[0]);
  const st = gm.state;
  ok(sawNightCall, 'moderator called roles during the night');
  ok(sawPause > 500 && sawPause <= 4500, `night waited ~${Math.round(sawPause / 100) / 10}s before daytime (at least the phase delay, 1s here, and never before the NIGHTTIME card has finished)`);
  ok(st.winner === 'village' || st.winner === 'wolves', `game ended in round ${st.round}: ${st.winner} wins${st.tannerWon ? ' (+Tanner)' : ''}`);
  ok(st.players.every((p) => p.role), 'roles revealed at the end');
  ok(st.gmNotes.length > 5, 'moderator log recorded ' + st.gmNotes.length + ' events');
  [gm, ...ps].forEach((c) => c.s.close());
}

(async () => {
  for (let i = 0; i < GAMES; i++) await playGame(i);
  console.log('\nAll checks passed.');
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
