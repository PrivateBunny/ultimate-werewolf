// The host can switch the Game Moderator role off and play like everyone else. Run with the server up:
//   URL=http://localhost:3000 npm run test:gm
const { io } = require('socket.io-client');
const URL = process.env.URL || 'http://localhost:3000';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok  -', m); };
const mk = (name) => { const s = io(URL, { transports: ['websocket'] }); const c = { name, st: null, ev: [], emit: (e, p = {}) => new Promise((r) => s.emit(e, p, r)) }; s.on('state', (x) => { c.st = x; }); s.on('sessionEnded', (p) => c.ev.push(p)); return c; };
const S = { maxPlayers: 4, roles: ['villager', 'werewolf'], discussionTime: 0, votingTime: 10, nightTime: 15, dayDelay: 1, nightDelay: 1, voteDelay: 1, resultDelay: 3 };

(async () => {
  const host = mk('Host');
  const made = await host.emit('createRoom', { name: 'Host', settings: S });
  const code = made.code;
  ok(host.st.gmEnabled === true && host.st.me.isGM && host.st.me.isHost, 'by default the host is Game Moderator');
  const bots = [mk('A'), mk('B'), mk('C')];
  for (const b of bots) ok((await b.emit('joinRoom', { code, name: b.name })).ok, `${b.name} joined`);
  await sleep(150);
  let r = await bots[0].emit('setGM', { enabled: false });
  ok(!r.ok, 'a normal player cannot change the moderator setting');
  ok(host.st.players.filter((p) => !p.isGM).length === 3, 'with the moderator on, 3 players are counted (host not counted)');

  // the room is full for the host's own seat: 3 players + host as a player would be 4 = ok; add a 4th and it is not
  const d = mk('D'); ok((await d.emit('joinRoom', { code, name: 'D' })).ok, 'a 4th player fits next to the moderator');
  r = await host.emit('setGM', { enabled: false });
  ok(!r.ok && /full/.test(r.error), 'cannot turn the moderator off when that would put the room over its player limit');
  await d.emit('leave'); await sleep(150);

  r = await host.emit('setGM', { enabled: false });
  ok(r.ok, 'host turned the moderator role off');
  await sleep(150);
  ok(host.st.gmEnabled === false && !host.st.me.isGM && host.st.me.isHost, 'host is now a normal player (still the host)');
  ok(host.st.players.every((p) => !p.isGM) && host.st.players.length === 4, 'nobody is moderator; the host counts as one of 4 players');
  ok(bots[0].st.gmEnabled === false, 'everyone sees the change');
  r = await host.emit('transferGM', { num: bots[0].st.me.num });
  ok(!r.ok && /back on/.test(r.error), 'the host cannot hand over the moderator role while it is off');
  r = await mk('E').emit('joinRoom', { code, name: 'E' });
  ok(!r.ok && /full/.test(r.error), 'the room holds 4 players now that no seat is reserved for a moderator');

  // switching back on, and off again
  ok((await host.emit('setGM', { enabled: true })).ok, 'host turned the role back on');
  await sleep(150);
  ok(host.st.me.isGM && host.st.players.filter((p) => !p.isGM).length === 3, 'host is Game Moderator again');
  ok((await host.emit('setGM', { enabled: false })).ok, 'and off again');
  await sleep(150);

  console.log('\n--- a game with no moderator (the system calls the night)');
  ok((await bots[0].emit('startGame')).error === 'Only the host can start the game.', 'only the host can start');
  ok((await host.emit('startGame')).ok, 'host started the game with 3 others (4 players)');
  await sleep(300);
  const all = [host, ...bots];
  ok(all.every((c) => c.st.phase === 'NIGHT' && c.st.round === 1), 'there is no separate reveal phase: the game goes straight to night 1');
  const left = host.st.endsAt - host.st.serverNow;
  ok(left > 15000 + 8000 - 1000 && left <= 15000 + 8000, 'the first role call timer also covers the 5s role reveal + the 3s hidden part of the NIGHTTIME card (15s + 8s)');
  ok(all.every((c) => c.st.me.role && c.st.me.role !== 'moderator'), 'all 4 players, host included, got a normal role');
  ok(all.every((c) => !c.st.me.isGM && !c.st.gmNotes && !c.st.intel), 'nobody sees moderator tools');
  ok(all.filter((c) => c.st.me.role === 'werewolf').length === 1, 'one werewolf for 4 players');
  const wolf = all.find((c) => c.st.me.role === 'werewolf');
  const t0 = Date.now(); let sawVoting = false, sawDay = false;
  while (all[0].st.phase !== 'ENDED') {
    if (Date.now() - t0 > 90000) throw new Error('FAIL: game did not finish by itself: ' + all[0].st.phase);
    for (const c of all) {
      const n = c.st.night;
      if (c.st.phase === 'NIGHT' && n && n.called && !n.done) await c.emit('nightPass');
      const v = c.st.voting;
      if (c.st.phase === 'VOTING' && v && v.canVote && v.myVote === null) {
        sawVoting = true;
        const t = c === wolf ? all.find((x) => x !== wolf).st.me.num : wolf.st.me.num;
        await c.emit('castVote', { target: t });
      }
    }
    if (all[0].st.phase === 'DAY') sawDay = true;
    await sleep(120);
  }
  ok(sawDay && sawVoting, 'night, day and voting ran by themselves, with no moderator pressing anything');
  ok(all[0].st.winner === 'village', 'the village banished the wolf and won');
  ok(all.every((c) => !c.st.me.isGM), 'still no moderator on the results screen');

  console.log('\n--- after the game');
  ok((await host.emit('returnToLobby')).ok, 'host returned to the lobby');
  await sleep(150);
  ok(host.st.gmEnabled === false && host.st.code === code, 'the setting stays off for the next game and the code reopened');
  ok((await host.emit('setGM', { enabled: true })).ok, 'host can turn the moderator back on between games');
  ok((await host.emit('leaveSession')).ok, 'host went home');
  await sleep(250);
  ok(bots.every((b) => b.ev.length === 1), 'host going home ended the session for the others');
  // kebab menu: transfer host
  console.log('\n--- transfer host');
  const h3 = mk('H3'); const m3 = await h3.emit('createRoom', { name: 'H3', settings: S });
  const q = [mk('Q1'), mk('Q2')];
  for (const b of q) await b.emit('joinRoom', { code: m3.code, name: b.name });
  await sleep(150);
  ok(!(await q[0].emit('transferHost', { num: q[1].st.me.num })).ok, 'a normal player cannot transfer the host');
  ok((await h3.emit('transferHost', { num: q[0].st.me.num })).ok, 'host handed the room over (moderator on: the role travels with it)');
  await sleep(150);
  ok(q[0].st.me.isHost && q[0].st.me.isGM && !h3.st.me.isHost && !h3.st.me.isGM, 'new host is also the moderator');
  ok((await q[0].emit('setGM', { enabled: false })).ok, 'new host switches the moderator off');
  ok((await q[0].emit('transferHost', { num: h3.st.me.num })).ok, 'host transferred with the moderator off');
  await sleep(150);
  ok(h3.st.me.isHost && !h3.st.me.isGM && !q[0].st.me.isHost && q[0].st.gmEnabled === false, 'only the host seat moved; still no moderator');
  ok((await h3.emit('kick', { num: q[1].st.me.num })).ok, 'host can kick');
  await h3.emit('endSession');

  // "End session" button: the host can end the session at any time, even mid-game; others cannot
  console.log('\n--- end session mid-game');
  const h2 = mk('H2'); const m2 = await h2.emit('createRoom', { name: 'H2', settings: S });
  const o = [mk('P1'), mk('P2'), mk('P3')];
  for (const b of o) await b.emit('joinRoom', { code: m2.code, name: b.name });
  await sleep(150);
  ok((await h2.emit('setGM', { enabled: false })).ok, 'host plays too');
  ok((await h2.emit('startGame')).ok, 'game started');
  await sleep(300);
  ok(!(await o[0].emit('endSession')).ok, 'a normal player cannot end the session');
  ok((await h2.emit('endSession')).ok, 'host ended the session during the game');
  await sleep(250);
  ok(o.every((b) => b.ev.length === 1), 'everyone else was sent home');
  ok(!(await o[1].emit('joinRoom', { code: m2.code, name: 'late' })).ok, 'the room no longer exists');
  console.log('\nAll checks passed.');
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
