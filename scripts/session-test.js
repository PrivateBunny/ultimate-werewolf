// Checks what happens after a game ends: Return to Lobby, Back to home, rejoining, and ending the session.
// Plays two quick games with bots over real sockets. Usage: start the server, then
//   URL=http://localhost:3000 npm run test:session
const { io } = require('socket.io-client');

const URL = process.env.URL || 'http://localhost:3000';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (cond, msg) => { if (!cond) throw new Error('FAIL: ' + msg); console.log('ok  -', msg); };

function client(name) {
  const s = io(URL, { transports: ['websocket'] });
  const c = { name, s, st: null, ids: null, events: [], emit: (e, p = {}) => new Promise((r) => s.emit(e, p, r)) };
  s.on('state', (x) => { c.st = x; });
  s.on('kicked', (p) => c.events.push({ type: 'kicked', ...p }));
  s.on('sessionEnded', (p) => c.events.push({ type: 'sessionEnded', ...p }));
  return c;
}
async function until(fn, label, ms = 20000) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (fn()) return; await sleep(60); }
  throw new Error('TIMEOUT waiting for ' + label);
}

// Plays the current game to its end. The moderator skips every wait; everyone else votes the wolf out.
async function playToEnd(gm, bots) {
  const live = bots.filter((b) => b.st && b.st.me.role && b.st.me.role !== 'moderator' && b.st.phase !== 'LOBBY');
  const wolf = live.find((b) => b.st.me.role === 'werewolf');
  const t0 = Date.now();
  while (gm.st.phase !== 'ENDED') {
    if (Date.now() - t0 > 60000) throw new Error('game did not finish: ' + gm.st.phase);
    if (['NIGHT', 'DAY', 'DISCUSSION', 'RESULT'].includes(gm.st.phase) && !gm.st.pending) await gm.emit('gmSkip');
    for (const b of live) {
      const v = b.st.voting;
      if (b.st.phase === 'VOTING' && v && v.canVote && v.myVote === null) {
        const other = live.find((x) => x !== b && x !== wolf);
        await b.emit('castVote', { target: b === wolf ? other.st.me.num : wolf.st.me.num });
      }
    }
    await sleep(80);
  }
  await until(() => live.every((b) => b.st.phase === 'ENDED'), 'everyone on the results screen');
}

(async () => {
  const gm = client('Host');
  const names = ['A', 'B', 'C', 'D', 'E'];
  const bots = names.map(client);
  const [A, B, C, D, E] = bots;
  const made = await gm.emit('createRoom', { name: 'Host', settings: { maxPlayers: 6, roles: ['villager', 'werewolf', 'seer'], discussionTime: 15, votingTime: 15, nightTime: 15, dayDelay: 1, nightDelay: 1, voteDelay: 1, resultDelay: 3 } });
  const code = made.code;
  gm.ids = { roomId: made.roomId, playerId: made.playerId };
  for (const b of bots) { const r = await b.emit('joinRoom', { code, name: b.name }); b.ids = { roomId: r.roomId, playerId: r.playerId }; }

  console.log('\n--- game 1');
  ok((await gm.emit('startGame')).ok, 'game 1 started');
  await sleep(150);
  let r = await A.emit('returnToLobby');
  ok(!r.ok && r.error === 'Game still on going.', 'Return to Lobby is refused while the game is running ("Game still on going.")');
  r = await A.emit('leaveSession');
  ok(!r.ok && r.error === 'Game still on going.', 'Back to home is only offered after the game ends');
  await playToEnd(gm, bots);
  ok(A.st.players.every((p) => p.role), 'at the end everyone sees every role on the results screen');
  r = await client('Late').emit('joinRoom', { code, name: 'Late' });
  ok(!r.ok, 'the room code is still expired right after the game');

  console.log('\n--- Return to Lobby');
  ok((await A.emit('returnToLobby')).ok, 'A pressed Return to Lobby');
  await sleep(150);
  ok(A.st.phase === 'LOBBY' && A.st.rematch === true, 'A is now in the lobby');
  ok(A.st.code === null, 'the lobby is not open to others until the host returns (no room code yet)');
  ok(A.st.players.every((p) => !p.role || p.role === 'moderator'), 'the lobby shows nothing about the previous game (no roles)');
  ok(B.st.phase === 'ENDED', 'B is still reading the results, undisturbed');
  ok((await gm.emit('returnToLobby')).ok, 'the host pressed Return to Lobby');
  await sleep(150);
  ok(gm.st.phase === 'LOBBY' && gm.st.code === code && gm.st.locked === false, 'the host reopened the room: same code works again, unlocked');
  ok(A.st.code === code, 'A sees the room code now');
  r = await gm.emit('transferGM', { num: B.st.me.num });
  ok(!r.ok && /still reading the results/.test(r.error), 'the moderator role cannot go to someone who has not returned yet');
  const late = client('Late');
  r = await late.emit('joinRoom', { code, name: 'Late' });
  ok(r.ok, 'a new player can join with the code again');
  late.ids = { roomId: r.roomId, playerId: r.playerId };
  await sleep(150);
  ok(late.st.phase === 'LOBBY', 'the new player lands in the lobby');

  console.log('\n--- Back to home (a player, not the host)');
  ok((await B.emit('leaveSession')).ok, 'B pressed Back to home');
  await sleep(150);
  ok(!gm.st.players.some((p) => p.name === 'B'), 'B is removed from the room');
  ok((await B.emit('rejoin', B.ids)).ok, 'B can rejoin while the session is open');
  await sleep(150);
  ok(B.st.phase === 'LOBBY' && gm.st.players.some((p) => p.name === 'B'), 'B is back, in the lobby');
  ok((await B.emit('rejoin', { ...B.ids, name: 'Bea' })).ok, 'B rejoins with a new display name');
  await sleep(150);
  ok(gm.st.players.some((p) => p.name === 'Bea') && !gm.st.players.some((p) => p.name === 'B'), 'the new display name shows up in the room');
  r = await B.emit('rejoin', { ...B.ids, name: 'Host' });
  await sleep(150);
  ok(!gm.st.players.some((p) => p.name === 'Host' && p.num !== gm.st.me.num), 'a name already taken is made unique');
  ok((await C.emit('leaveSession')).ok, 'C pressed Back to home and stays away');
  const late2 = client('Late2');
  r = await late2.emit('joinRoom', { code, name: 'Late2' });
  late2.ids = { roomId: r.roomId, playerId: r.playerId };
  await sleep(150);

  console.log('\n--- game 2 (D and E never returned; C went home)');
  ok((await gm.emit('startGame')).ok, 'game 2 started with the 4 players who are in the lobby (A, B, Late, Late2)');
  await sleep(250);
  ok(D.events.some((e) => e.type === 'kicked' && e.keepSession), 'D (still on the results screen) was left out and told so');
  ok(gm.st.players.length === 5, 'only the host and the 4 returning players are in the new game');
  ok(/Roles dealt: [^]*$/.test(gm.st.gmNotes[0].text) && !/D =|E =|C =/.test(gm.st.gmNotes.map((n) => n.text).join(' ')), 'roles were dealt only to players in the lobby, and the old log is gone');
  for (const [who, label] of [[C, 'C (went home)'], [D, 'D (left out)']]) {
    r = await who.emit('rejoin', who.ids);
    ok(!r.ok && r.error === 'Game still on going.', `${label} cannot rejoin: "Game still on going."`);
  }
  ok((await B.emit('rejoin', { ...B.ids, name: 'Sneaky' })).ok, 'rejoin during a game works');
  await sleep(100);
  ok(!gm.st.players.some((p) => p.name === 'Sneaky'), 'names do not change during a running game');
  r = await client('Late3').emit('joinRoom', { code, name: 'Late3' });
  ok(!r.ok, 'the room code is expired again while the game runs');
  await playToEnd(gm, [A, B, late, late2]);

  console.log('\n--- after game 2: rejoin, then the host goes home');
  ok((await C.emit('rejoin', C.ids)).ok, 'C can rejoin now that the game is over');
  ok((await D.emit('rejoin', D.ids)).ok, 'D can rejoin too');
  await sleep(150);
  ok(C.st.phase === 'LOBBY', 'C lands in the lobby');
  ok((await gm.emit('leaveSession')).ok, 'the host pressed Back to home');
  await sleep(250);
  for (const b of [A, B, C, D, late, late2]) {
    ok(b.events.some((e) => e.type === 'sessionEnded' && /host ended the session/.test(e.message)), `${b.name} was kicked out: "The host ended the session."`);
  }
  r = await A.emit('rejoin', A.ids);
  ok(!r.ok && /expired/.test(r.error), 'nobody can rejoin an ended session');
  r = await client('Late4').emit('joinRoom', { code, name: 'Late4' });
  ok(!r.ok, 'the room code no longer works');

  console.log('\nAll checks passed.');
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
