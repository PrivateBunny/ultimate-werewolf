// Ultimate Werewolf: authoritative game engine (in-memory rooms + Socket.IO handlers).
const crypto = require('crypto');
const { ROLES, ROLE_ORDER } = require('./roles');

const MIN_PLAYERS = 4;
const MAX_PLAYERS = 20;
const DAY_MS = 8000; // "Daytime": morning announcement
const RESULT_MS = 12000; // "Voting Result" screen
const HUNTER_MS = 20000; // hunter's final shot window
const AFTER_HUNTER_MS = 6000;

const rooms = new Map(); // roomId -> room
const codes = new Map(); // joinable code -> roomId (removed when the game starts)
let io = null;

class UserError extends Error {}
const fail = (msg) => { throw new UserError(msg); };

const now = () => Date.now();
const uid = () => crypto.randomBytes(16).toString('hex');
const clamp = (n, lo, hi, d) => {
  n = Math.round(Number(n));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 20);

function genCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    let c = '';
    for (let i = 0; i < 6; i++) c += A[crypto.randomInt(A.length)];
    if (!codes.has(c)) return c;
  }
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function sanitizeSettings(raw = {}) {
  const picked = new Set(Array.isArray(raw.roles) ? raw.roles.filter((r) => ROLES[r]) : []);
  ['villager', 'werewolf', 'seer'].forEach((r) => picked.add(r)); // always required
  return {
    maxPlayers: clamp(raw.maxPlayers, MIN_PLAYERS, MAX_PLAYERS, 10),
    roles: ROLE_ORDER.filter((r) => picked.has(r)),
    discussionTime: clamp(raw.discussionTime, 15, 900, 120),
    votingTime: clamp(raw.votingTime, 10, 300, 45),
    nightTime: clamp(raw.nightTime, 15, 180, 45),
    anonymousVote: !!raw.anonymousVote,
    revealRoles: raw.revealRoles !== false,
  };
}

/* ---------- helpers ---------- */
const byId = (room, id) => room.players.find((p) => p.id === id);
const byNum = (room, num) => room.players.find((p) => p.num === num);
const aliveByNum = (room, num) => {
  const p = byNum(room, Number(num));
  return p && p.alive ? p : null;
};
const alivePlayers = (room) => room.players.filter((p) => p.alive);

function log(room, text, kind = 'info') {
  room.log.push({ t: now(), round: room.round, text, kind });
  if (room.log.length > 300) room.log.shift();
}

function addPlayer(room, name, socketId) {
  const base = name;
  let i = 2;
  const taken = (n) => room.players.some((p) => p.name.toLowerCase() === n.toLowerCase());
  while (taken(name)) name = `${base} (${i++})`;
  const p = {
    id: uid(), num: room.nextNum++, name, socketId, connected: true, alive: true, role: null,
    potions: null, lastProtected: null, hunterShot: false, seerLog: [], dcTimer: null, lastChat: 0,
  };
  room.players.push(p);
  return p;
}

function setPhase(room, phase, ms) {
  room.phase = phase;
  room.phaseStart = now();
  room.endsAt = ms ? now() + ms : null;
}

/* ---------- views (each player only receives what they may know) ---------- */
function nightView(room, me) {
  const n = room.night;
  if (!n || !me.alive) return null;
  switch (me.role) {
    case 'werewolf':
      return {
        kind: 'werewolf', myVote: n.wolfVotes[me.id] || null, locked: n.wolfLocked, target: n.wolfTarget,
        votes: Object.entries(n.wolfVotes).map(([id, t]) => ({ voter: byId(room, id).num, target: t })),
      };
    case 'seer':
      return { kind: 'seer', done: n.seerDone, result: n.seerResult };
    case 'doctor':
      return { kind: 'doctor', done: n.doctorDone, choice: n.doctorTarget, blocked: me.lastProtected };
    case 'witch':
      return {
        kind: 'witch', heal: me.potions.heal, poison: me.potions.poison,
        victim: n.wolfLocked ? n.wolfTarget : null, wolvesDecided: n.wolfLocked,
        healed: n.witchHeal, poisoned: n.witchPoison, done: n.witchDone,
      };
    default:
      return { kind: 'sleep' };
  }
}

function view(room, me) {
  const ended = room.phase === 'ENDED';
  const players = room.players.map((p) => {
    let role = null;
    if (ended || p.id === me.id) role = p.role;
    else if (!p.alive && room.settings.revealRoles) role = p.role;
    else if (room.started && me.role === 'werewolf' && p.role === 'werewolf') role = 'werewolf';
    return { num: p.num, name: p.name, alive: p.alive, connected: p.connected, role, isHost: p.id === room.hostId };
  });
  const chat = room.chat.filter((m) =>
    ended || m.channel === 'public' ||
    (m.channel === 'wolves' && me.role === 'werewolf') ||
    (m.channel === 'dead' && !me.alive));

  let voting = null;
  if (room.phase === 'VOTING' && room.votes) {
    voting = {
      myVote: room.votes[me.id] === undefined ? null : room.votes[me.id],
      voted: Object.keys(room.votes).length,
      total: alivePlayers(room).length,
    };
  }
  return {
    serverNow: now(),
    code: room.started ? null : room.code,
    locked: room.locked,
    settings: room.settings,
    phase: room.phase, round: room.round, phaseStart: room.phaseStart, endsAt: room.endsAt,
    winner: room.winner,
    me: {
      num: me.num, name: me.name, role: me.role, alive: me.alive, isHost: me.id === room.hostId,
      seerLog: me.role === 'seer' ? me.seerLog : [],
    },
    players, chat, log: room.log,
    night: room.phase === 'NIGHT' ? nightView(room, me) : null,
    voting,
    result: room.phase === 'RESULT' || room.phase === 'ENDED' ? room.result : null,
    pending: room.pending
      ? { num: room.pending.num, endsAt: room.pending.endsAt, mustShoot: room.pending.playerId === me.id }
      : null,
  };
}

function broadcast(room) {
  for (const p of room.players) {
    if (p.connected && p.socketId) io.to(p.socketId).emit('state', view(room, p));
  }
}

/* ---------- game flow ---------- */
function startGame(room, me) {
  if (me.id !== room.hostId) fail('Only the host can start the game.');
  if (room.phase !== 'LOBBY') fail('The game has already started.');
  const N = room.players.length;
  if (N < MIN_PLAYERS) fail(`You need at least ${MIN_PLAYERS} players to start.`);
  const wolves = Math.max(1, Math.floor(N / 4));
  const specials = room.settings.roles.filter((r) => r !== 'villager' && r !== 'werewolf');
  if (wolves + specials.length > N) {
    fail(`Too many roles for ${N} players (${wolves} wolves + ${specials.length} special roles). Invite more players or recreate the room with fewer roles.`);
  }
  const deck = shuffle([
    ...Array(wolves).fill('werewolf'), ...specials,
    ...Array(N - wolves - specials.length).fill('villager'),
  ]);
  room.players.forEach((p, i) => {
    p.role = deck[i]; p.alive = true; p.lastProtected = null; p.hunterShot = false; p.seerLog = [];
    p.potions = p.role === 'witch' ? { heal: true, poison: true } : null;
  });
  room.started = true;
  room.locked = true;
  codes.delete(room.code); // room code and invite link expire the moment the game starts
  room.round = 0;
  log(room, 'The game begins. The room code and invite link have expired.', 'sys');
  enterNight(room);
}

function enterNight(room) {
  room.round++;
  room.result = null;
  room.votes = null;
  room.voteOrder = [];
  room.night = {
    wolfVotes: {}, wolfTarget: null, wolfLocked: false,
    seerDone: false, seerResult: null, doctorTarget: null, doctorDone: false,
    witchHeal: false, witchPoison: null, witchDone: false,
  };
  setPhase(room, 'NIGHT', room.settings.nightTime * 1000);
  log(room, `Night ${room.round} falls. The village closes its eyes.`, 'night');
}

function nightComplete(room) {
  const n = room.night;
  if (!n.wolfLocked) return false;
  const has = (r) => room.players.some((p) => p.alive && p.role === r);
  if (has('seer') && !n.seerDone) return false;
  if (has('doctor') && !n.doctorDone) return false;
  const witch = room.players.find((p) => p.alive && p.role === 'witch');
  if (witch && (witch.potions.heal || witch.potions.poison) && !n.witchDone) return false;
  return true;
}
const afterNightAction = (room) => { if (nightComplete(room)) resolveNight(room); };

function lockWolves(room) {
  const n = room.night;
  const wolves = room.players.filter((p) => p.alive && p.role === 'werewolf');
  const tally = {};
  wolves.forEach((w) => { const t = n.wolfVotes[w.id]; if (t) tally[t] = (tally[t] || 0) + 1; });
  const entries = Object.entries(tally);
  if (entries.length) {
    const max = Math.max(...entries.map(([, c]) => c));
    const top = entries.filter(([, c]) => c === max).map(([t]) => Number(t));
    n.wolfTarget = top[crypto.randomInt(top.length)];
  }
  n.wolfLocked = true;
}

function resolveNight(room) {
  const n = room.night;
  if (!n.wolfLocked) lockWolves(room);
  const doctor = room.players.find((p) => p.role === 'doctor');
  if (doctor) doctor.lastProtected = n.doctorTarget;

  const target = n.wolfTarget;
  const saved = target && (n.doctorTarget === target || n.witchHeal);
  const deaths = new Set();
  if (target && !saved) deaths.add(target);
  if (n.witchPoison) deaths.add(n.witchPoison);

  room.night = null;
  setPhase(room, 'DAY', DAY_MS);
  const victims = [...deaths].map((num) => byNum(room, num));
  if (!victims.length) log(room, 'The sun rises. Nobody died last night.', 'dawn');
  else log(room, 'The sun rises over a shaken village.', 'dawn');
  killPlayers(room, victims, 'night');
}

function killPlayers(room, victims, cause) {
  const verbs = {
    night: 'was killed in the night', vote: 'was banished by the village', hunter: 'was shot by the Hunter',
  };
  for (const v of victims) {
    v.alive = false;
    const reveal = room.settings.revealRoles ? ` They were the ${ROLES[v.role].name}.` : '';
    log(room, `${v.name} ${verbs[cause]}.${reveal}`, 'death');
  }
  const hunter = victims.find((v) => v.role === 'hunter' && !v.hunterShot);
  if (hunter) {
    hunter.hunterShot = true;
    room.pending = { type: 'hunter', playerId: hunter.id, num: hunter.num, endsAt: now() + HUNTER_MS };
    room.endsAt = room.pending.endsAt;
    log(room, `${hunter.name} the Hunter raises a crossbow for one last shot…`, 'hunter');
    return;
  }
  finishDeaths(room);
}

function finishDeaths(room) {
  const wolves = room.players.filter((p) => p.alive && p.role === 'werewolf').length;
  const others = alivePlayers(room).length - wolves;
  if (wolves === 0) room.pendingWinner = 'village';
  else if (wolves >= others) room.pendingWinner = 'wolves';
}

function endGame(room, winner) {
  room.winner = winner;
  room.pending = null;
  setPhase(room, 'ENDED', null);
  log(room, winner === 'village' ? 'The village has driven out every werewolf. Village wins!' : 'The werewolves have overrun the village. Wolves win!', 'end');
}

function enterDiscussion(room) {
  setPhase(room, 'DISCUSSION', room.settings.discussionTime * 1000);
  log(room, 'Discussion begins. Who is lying?', 'sys');
}

function enterVoting(room) {
  room.votes = {};
  room.voteOrder = [];
  setPhase(room, 'VOTING', room.settings.votingTime * 1000);
  log(room, 'Voting begins.', 'sys');
}

function resolveVoting(room) {
  const anon = room.settings.anonymousVote;
  const order = [...room.voteOrder];
  alivePlayers(room).forEach((p) => { if (!order.includes(p.id)) order.push(p.id); });
  const counts = {};
  const ballots = order.map((pid, i) => {
    const voter = byId(room, pid);
    const raw = room.votes[pid];
    const target = raw ? byNum(room, raw) : null;
    if (target) counts[target.num] = (counts[target.num] || 0) + 1;
    return {
      voter: anon ? `Player ${i + 1}` : voter.name,
      target: target ? target.name : null,
      noVote: raw === undefined,
    };
  });
  const tally = Object.entries(counts)
    .map(([num, count]) => ({ num: Number(num), name: byNum(room, Number(num)).name, count }))
    .sort((a, b) => b.count - a.count);
  const tie = tally.length > 1 && tally[0].count === tally[1].count;
  const eliminated = tally.length && !tie ? byNum(room, tally[0].num) : null;

  setPhase(room, 'RESULT', RESULT_MS);
  room.result = { ballots, tally, eliminatedNum: eliminated ? eliminated.num : null, tie, anonymous: anon };
  room.votes = null;
  if (eliminated) killPlayers(room, [eliminated], 'vote');
  else {
    log(room, tie ? 'The vote is tied. Nobody is banished.' : 'Nobody was banished.', 'vote');
    finishDeaths(room);
  }
}

function hunterTimeout(room) {
  const h = byId(room, room.pending.playerId);
  log(room, `${h.name} hesitated. The shot never came.`, 'hunter');
  room.pending = null;
  room.endsAt = now() + AFTER_HUNTER_MS;
  finishDeaths(room);
}

function advance(room) {
  if (room.pendingWinner) return endGame(room, room.pendingWinner);
  switch (room.phase) {
    case 'NIGHT': return resolveNight(room);
    case 'DAY': return enterDiscussion(room);
    case 'DISCUSSION': return enterVoting(room);
    case 'VOTING': return resolveVoting(room);
    case 'RESULT': return enterNight(room);
    default: return undefined;
  }
}

/* ---------- player actions ---------- */
function needNight(room, me, role) {
  if (room.phase !== 'NIGHT') fail('It is not night.');
  if (!me.alive || me.role !== role) fail('You cannot do that.');
}

const actions = {
  wolfVote(room, me, { target }) {
    needNight(room, me, 'werewolf');
    const n = room.night;
    if (n.wolfLocked) fail('The pack has already chosen.');
    const t = aliveByNum(room, target);
    if (!t) fail('Pick a living player.');
    if (t.role === 'werewolf') fail('You cannot target a fellow werewolf.');
    n.wolfVotes[me.id] = t.num;
    const wolves = room.players.filter((p) => p.alive && p.role === 'werewolf');
    if (wolves.every((w) => n.wolfVotes[w.id])) lockWolves(room);
    afterNightAction(room);
  },
  seerCheck(room, me, { target }) {
    needNight(room, me, 'seer');
    const n = room.night;
    if (n.seerDone) fail('You already looked tonight.');
    const t = aliveByNum(room, target);
    if (!t || t.id === me.id) fail('Pick another living player.');
    n.seerDone = true;
    n.seerResult = { num: t.num, name: t.name, isWolf: t.role === 'werewolf' };
    me.seerLog.push({ ...n.seerResult, round: room.round });
    afterNightAction(room);
  },
  doctorProtect(room, me, { target }) {
    needNight(room, me, 'doctor');
    const n = room.night;
    if (n.doctorDone) fail('You already chose tonight.');
    const t = aliveByNum(room, target);
    if (!t) fail('Pick a living player.');
    if (me.lastProtected === t.num) fail('You cannot protect the same player two nights in a row.');
    n.doctorTarget = t.num;
    n.doctorDone = true;
    afterNightAction(room);
  },
  witchHeal(room, me) {
    needNight(room, me, 'witch');
    const n = room.night;
    if (!n.wolfLocked || !n.wolfTarget) fail('The wolves have not chosen a victim yet.');
    if (!me.potions.heal || n.witchHeal) fail('You have no healing potion left.');
    me.potions.heal = false;
    n.witchHeal = true;
    if (!me.potions.poison) n.witchDone = true;
    afterNightAction(room);
  },
  witchPoison(room, me, { target }) {
    needNight(room, me, 'witch');
    const n = room.night;
    if (!me.potions.poison || n.witchPoison) fail('You have no poison left.');
    const t = aliveByNum(room, target);
    if (!t || t.id === me.id) fail('Pick another living player.');
    me.potions.poison = false;
    n.witchPoison = t.num;
    if (!me.potions.heal) n.witchDone = true;
    afterNightAction(room);
  },
  witchPass(room, me) {
    needNight(room, me, 'witch');
    room.night.witchDone = true;
    afterNightAction(room);
  },
  castVote(room, me, { target }) {
    if (room.phase !== 'VOTING') fail('Voting is not open.');
    if (!me.alive) fail('Dead players cannot vote.');
    const t = Number(target);
    if (t !== 0) {
      const tp = aliveByNum(room, t);
      if (!tp) fail('Pick a living player.');
      if (tp.id === me.id) fail('You cannot vote for yourself.');
    }
    if (room.votes[me.id] === undefined) room.voteOrder.push(me.id);
    room.votes[me.id] = t; // 0 = skip
    if (alivePlayers(room).every((p) => room.votes[p.id] !== undefined)) resolveVoting(room);
  },
  hunterShoot(room, me, { target }) {
    if (!room.pending || room.pending.playerId !== me.id) fail('You have no shot to take.');
    const t = aliveByNum(room, target);
    if (!t) fail('Pick a living player.');
    room.pending = null;
    room.endsAt = now() + AFTER_HUNTER_MS;
    log(room, `${me.name} fires at ${t.name}.`, 'hunter');
    killPlayers(room, [t], 'hunter');
  },
  chat(room, me, { text }) {
    text = String(text || '').trim().slice(0, 200);
    if (!text) return;
    if (now() - me.lastChat < 400) return;
    let channel;
    if (room.phase === 'LOBBY' || room.phase === 'ENDED') channel = 'public';
    else if (!me.alive) channel = 'dead';
    else if (room.phase === 'NIGHT') {
      if (me.role === 'werewolf') channel = 'wolves';
      else fail('Everyone is asleep.');
    } else if (room.phase === 'VOTING') fail('Chat is closed while voting.');
    else channel = 'public';
    me.lastChat = now();
    room.chat.push({ id: uid().slice(0, 8), channel, num: me.num, name: me.name, text, t: now() });
    if (room.chat.length > 200) room.chat.shift();
  },
};

/* ---------- rooms & sockets ---------- */
function deleteRoom(room) {
  codes.delete(room.code);
  rooms.delete(room.id);
}

function removePlayer(room, p, kicked) {
  clearTimeout(p.dcTimer);
  room.players = room.players.filter((x) => x.id !== p.id);
  if (kicked && p.socketId) io.to(p.socketId).emit('kicked');
  if (!room.players.length) return deleteRoom(room);
  if (room.hostId === p.id) room.hostId = room.players[0].id;
  broadcast(room);
}

function attach(ioServer) {
  io = ioServer;

  setInterval(() => {
    const t = now();
    for (const room of [...rooms.values()]) {
      try {
        if (room.started && room.phase !== 'ENDED') {
          if (room.pending) {
            if (t >= room.pending.endsAt) { hunterTimeout(room); broadcast(room); }
          } else if (room.endsAt && t >= room.endsAt) { advance(room); broadcast(room); }
        }
        if (t - room.lastActive > 30 * 60 * 1000 && room.players.every((p) => !p.connected)) deleteRoom(room);
      } catch (e) { console.error(e); }
    }
  }, 400);

  io.on('connection', (socket) => {
    const ctx = () => {
      const room = rooms.get(socket.data.roomId);
      const player = room && room.players.find((p) => p.id === socket.data.playerId);
      if (!room || !player) fail('You are not in a room.');
      room.lastActive = now();
      return { room, player };
    };
    const bind = (room, p) => {
      socket.data.roomId = room.id;
      socket.data.playerId = p.id;
      p.socketId = socket.id;
      p.connected = true;
      clearTimeout(p.dcTimer);
      room.lastActive = now();
    };
    const on = (event, fn) => socket.on(event, (...args) => {
      const cb = typeof args[args.length - 1] === 'function' ? args.pop() : () => {};
      try { cb(fn(args[0] || {}) || { ok: true }); } catch (e) {
        if (e instanceof UserError) cb({ ok: false, error: e.message });
        else { console.error(e); cb({ ok: false, error: 'Something went wrong on the server.' }); }
      }
    });

    on('roomInfo', ({ code }) => {
      const room = rooms.get(codes.get(String(code || '').toUpperCase()));
      if (!room) return { ok: true, exists: false };
      return {
        ok: true, exists: true, locked: room.locked, full: room.players.length >= room.settings.maxPlayers,
        count: room.players.length, max: room.settings.maxPlayers,
      };
    });

    on('createRoom', ({ name, settings }) => {
      const nm = cleanName(name);
      if (!nm) fail('Enter your name first.');
      const room = {
        id: uid(), code: genCode(), hostId: null, settings: sanitizeSettings(settings), locked: false,
        started: false, phase: 'LOBBY', round: 0, phaseStart: now(), endsAt: null, players: [], nextNum: 1,
        chat: [], log: [], night: null, votes: null, voteOrder: [], result: null, pending: null,
        pendingWinner: null, winner: null, lastActive: now(),
      };
      const p = addPlayer(room, nm, socket.id);
      room.hostId = p.id;
      rooms.set(room.id, room);
      codes.set(room.code, room.id);
      bind(room, p);
      broadcast(room);
      return { ok: true, code: room.code, roomId: room.id, playerId: p.id };
    });

    on('joinRoom', ({ code, name }) => {
      const c = String(code || '').toUpperCase().trim();
      const room = rooms.get(codes.get(c));
      if (!room) fail('That room code is invalid or has expired.');
      if (room.locked) fail('This room is locked. Ask the host to unlock it.');
      if (room.players.length >= room.settings.maxPlayers) fail('This room is full.');
      const nm = cleanName(name);
      if (!nm) fail('Enter your name first.');
      const p = addPlayer(room, nm, socket.id);
      bind(room, p);
      broadcast(room);
      return { ok: true, code: room.code, roomId: room.id, playerId: p.id };
    });

    on('rejoin', ({ roomId, playerId }) => {
      const room = rooms.get(roomId);
      const p = room && byId(room, playerId);
      if (!p) fail('Your session has expired.');
      bind(room, p);
      broadcast(room);
      return { ok: true };
    });

    on('setLock', ({ locked }) => {
      const { room, player } = ctx();
      if (player.id !== room.hostId) fail('Only the host can lock the room.');
      if (room.phase !== 'LOBBY') fail('The game has already started.');
      room.locked = !!locked;
      broadcast(room);
    });

    on('kick', ({ num }) => {
      const { room, player } = ctx();
      if (player.id !== room.hostId) fail('Only the host can remove players.');
      if (room.phase !== 'LOBBY') fail('You can only remove players in the lobby.');
      const t = byNum(room, Number(num));
      if (!t || t.id === player.id) fail('Pick another player.');
      removePlayer(room, t, true);
    });

    on('startGame', () => {
      const { room, player } = ctx();
      startGame(room, player);
      broadcast(room);
    });

    on('leave', () => {
      const { room, player } = ctx();
      socket.data.roomId = null;
      socket.data.playerId = null;
      if (room.phase === 'LOBBY') removePlayer(room, player, false);
      else { player.connected = false; player.socketId = null; broadcast(room); }
    });

    for (const name of Object.keys(actions)) {
      on(name, (payload) => {
        const { room, player } = ctx();
        actions[name](room, player, payload);
        broadcast(room);
      });
    }

    socket.on('disconnect', () => {
      const room = rooms.get(socket.data.roomId);
      const p = room && byId(room, socket.data.playerId);
      if (!p || p.socketId !== socket.id) return;
      p.connected = false;
      p.socketId = null;
      if (room.phase === 'LOBBY') {
        p.dcTimer = setTimeout(() => { if (!p.connected && rooms.has(room.id)) removePlayer(room, p, false); }, 20000);
      }
      broadcast(room);
    });
  });
}

module.exports = { attach };
