// End-to-end check: lobby lock, code expiry, night actions, discussion, anonymous vote, win.
// Usage: start the server (npm start), then `URL=http://localhost:3000 npm run test:smoke`
const { io } = require('socket.io-client');
const URL = process.env.URL || 'http://localhost:3000';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (cond, msg) => { if (!cond) throw new Error('FAIL: ' + msg); console.log('ok  -', msg); };

function client(name) {
  const s = io(URL, { transports: ['websocket'] });
  const c = { name, s, state: null, emit: (ev, p = {}) => new Promise((r) => s.emit(ev, p, r)) };
  s.on('state', (st) => { c.state = st; });
  return c;
}
async function waitFor(fn, label, timeout = 30000) {
  const t = Date.now();
  while (Date.now() - t < timeout) { if (fn()) return; await sleep(150); }
  throw new Error('TIMEOUT waiting for ' + label);
}

(async () => {
  const cs = ['Ann', 'Bo', 'Cy', 'Di', 'Ed'].map(client);
  const [host, ...rest] = cs;
  const created = await host.emit('createRoom', { name: 'Ann', settings: {
    maxPlayers: 6, roles: ['villager', 'werewolf', 'seer', 'doctor'], discussionTime: 15, votingTime: 10, nightTime: 20, anonymousVote: true } });
  ok(created.ok && created.code, 'room created ' + created.code);

  await host.emit('setLock', { locked: true });
  let r = await rest[0].emit('joinRoom', { code: created.code, name: 'Bo' });
  ok(!r.ok, 'locked room rejects joins (' + r.error + ')');
  await host.emit('setLock', { locked: false });
  for (const c of rest) { r = await c.emit('joinRoom', { code: created.code, name: c.name }); ok(r.ok, c.name + ' joined'); }

  r = await host.emit('startGame');
  ok(r.ok, 'game started');
  const late = client('Late');
  r = await late.emit('joinRoom', { code: created.code, name: 'Late' });
  ok(!r.ok, 'code expired after start (' + r.error + ')');
  late.s.close();

  await waitFor(() => cs.every((c) => c.state && c.state.me.role), 'roles');
  const roleOf = (role) => cs.find((c) => c.state.me.role === role);
  const wolf = roleOf('werewolf'), seer = roleOf('seer'), doctor = roleOf('doctor');
  ok(cs.filter((c) => c.state.me.role === 'werewolf').length === 1, 'one werewolf dealt');
  ok(wolf.state.phase === 'NIGHT', 'night phase');

  const victim = cs.find((c) => !['werewolf', 'seer', 'doctor'].includes(c.state.me.role));
  ok((await wolf.emit('wolfVote', { target: victim.state.me.num })).ok, 'wolf votes');
  ok((await seer.emit('seerCheck', { target: wolf.state.me.num })).ok, 'seer inspects wolf');
  await waitFor(() => seer.state.night && seer.state.night.result, 'seer result');
  ok(seer.state.night.result.isWolf === true, 'seer sees werewolf');
  ok((await doctor.emit('doctorProtect', { target: doctor.state.me.num })).ok, 'doctor protects self');

  await waitFor(() => host.state.phase === 'DAY', 'DAY');
  ok(host.state.players.find((p) => p.num === victim.state.me.num).alive === false, 'victim died');
  await waitFor(() => host.state.phase === 'DISCUSSION', 'DISCUSSION');
  ok(true, 'moved to discussion');
  const speaker = cs.find((c) => c.state.me.alive);
  await speaker.emit('chat', { text: 'hello village' });
  await waitFor(() => host.state.chat.some((m) => m.text === 'hello village'), 'chat');

  await waitFor(() => host.state.phase === 'VOTING', 'VOTING', 40000);
  const living = cs.filter((c) => c.state.me.alive);
  for (const c of living) {
    const target = c === wolf ? living.find((x) => x !== wolf).state.me.num : wolf.state.me.num;
    ok((await c.emit('castVote', { target })).ok, c.name + ' voted');
  }
  await waitFor(() => host.state.phase === 'RESULT', 'RESULT');
  const res = host.state.result;
  ok(res.ballots.every((b) => /^Player \d+$/.test(b.voter)), 'anonymous ballots: ' + res.ballots.map((b) => b.voter).join(', '));
  ok(res.eliminatedNum === wolf.state.me.num, 'wolf banished');
  await waitFor(() => host.state.phase === 'ENDED', 'ENDED', 20000);
  ok(host.state.winner === 'village', 'village wins');
  ok(host.state.players.every((p) => p.role), 'roles revealed at end');
  console.log('\nAll checks passed.');
  cs.forEach((c) => c.s.close());
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
