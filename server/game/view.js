// Builds the per-player state sent to each client (players only receive what they may know).
// The Game Moderator receives every role, the secret night log and a status board.
const { ROLES } = require('../../shared/roles');
const { ctx, codes, now, byId, byNum, alivePlayers, playing, inLobby, chatLocked } = require('./store');
const { voters } = require('./flow');

const nameOf = (room, num) => { const p = byNum(room, num); return p ? p.name : null; };

// What a living player can see about the night. Only the role being called can act.
function nightView(room, me) {
  const n = room.night;
  if (!n || !me.alive) return null;
  const called = n.step === me.role && !n.decoy; // a decoy call (dead role, hidden on death) can never be used
  const done = !!n.done[me.role];
  const base = { kind: me.role, called, done };
  switch (me.role) {
    case 'werewolf':
      return {
        ...base, done: n.wolfLocked, myVote: n.wolfVotes[me.id] === undefined ? null : n.wolfVotes[me.id],
        locked: n.wolfLocked, target: n.wolfTarget, blocked: n.wolvesBlocked,
        votes: Object.entries(n.wolfVotes).map(([id, t]) => ({ voter: byId(room, id).num, target: t })),
      };
    case 'cupid': return { ...base, pair: n.cupidPair };
    case 'priest': return { ...base, choice: n.priestTarget };
    case 'bodyguard': return { ...base, choice: n.bodyguardTarget, blocked: done ? null : me.lastProtected };
    case 'witch':
      return {
        ...base, victim: called || done ? n.wolfTarget : null, used: me.abilityUsed,
        action: n.witchAction,
      };
    case 'seer': return { ...base, result: n.seerResult };
    case 'sorcerer': return { ...base, result: n.sorcererResult };
    case 'spellcaster': return { ...base, choice: n.muteTarget, history: me.muteHistory };
    case 'oldhag': return { ...base, choice: n.hagTarget };
    default: return { kind: 'sleep', called: false, done: false };
  }
}

function gmNightView(room) {
  const n = room.night;
  if (!n) return null;
  return {
    gm: true, step: n.step, ending: !!n.ending,
    order: n.order.map((id, i) => {
      const who = playing(room).filter((p) => p.role === id);
      let status = 'pending';
      if (n.done[id]) status = 'done';
      else if (i === n.idx) status = 'active';
      else if (i < n.idx) status = 'passed';
      return {
        id, name: ROLES[id].name, emoji: ROLES[id].emoji, status,
        holders: who.map((p) => p.name + (p.alive ? '' : ' (dead)')),
      };
    }),
  };
}

// Secret facts the moderator can track at a glance.
function gmIntel(room) {
  return playing(room).map((p) => {
    const tags = [];
    if (p.soulmate) tags.push(`soulmate of ${nameOf(room, p.soulmate)}`);
    if (p.blessed) tags.push('blessed');
    if (p.doomed) tags.push('wounded (dies tonight)');
    if (p.princeRevealed) tags.push('prince revealed');
    if (p.role === 'witch') tags.push(p.abilityUsed ? 'power used' : 'power ready');
    if (p.role === 'priest') tags.push(p.blessingUsed ? 'blessing used' : 'blessing ready');
    if (room.exiled === p.num) tags.push('pox today');
    if (room.muted === p.num) tags.push('silenced today');
    return { num: p.num, tags };
  }).filter((x) => x.tags.length);
}

// The lobby screen: before the first game, and after a game for players who pressed "Return to Lobby".
// Nothing about the previous game (roles, logs) is included.
function lobbyView(room, me) {
  const gm = me.id === room.gmId;
  return {
    serverNow: now(),
    code: codes.get(room.code) === room.id ? room.code : null, // null until the host reopens the room after a game
    locked: room.locked,
    settings: room.settings,
    gmEnabled: !!room.gmEnabled,
    rematch: room.started, // true when this lobby follows a finished game
    phase: 'LOBBY', round: 0, phaseStart: room.phaseStart, endsAt: null, winner: null, tannerWon: false,
    me: {
      num: me.num, name: me.name, role: gm ? 'moderator' : null, alive: true, isGM: gm, isHost: me.id === room.hostId,
      visions: [], soulmate: null, exiled: false, muted: false,
    },
    players: room.players.map((p) => ({
      num: p.num, name: p.name, alive: true, connected: p.connected, role: p.id === room.gmId ? 'moderator' : null,
      isGM: p.id === room.gmId, isHost: p.id === room.hostId, exiled: false, muted: false, inLobby: inLobby(room, p),
    })),
    chat: room.chat.filter((m) => m.channel === 'public' || m.channel === 'gm'),
    log: [], night: null, voting: null, result: null, pending: null, gmNotes: null, intel: null, alive: 0,
  };
}

function view(room, me) {
  if (inLobby(room, me)) return lobbyView(room, me);
  const ended = room.phase === 'ENDED';
  const gm = me.id === room.gmId;
  const myRole = gm ? 'moderator' : me.role;
  const players = room.players.map((p) => {
    const isGm = p.id === room.gmId;
    let role = null;
    if (isGm) role = 'moderator';
    else if (gm || ended || p.id === me.id) role = p.role;
    else if (!p.alive && room.settings.revealRoles) role = p.role;
    else if (p.princeRevealed) role = 'prince';
    else if (room.started && me.role === 'werewolf' && p.role === 'werewolf') role = 'werewolf';
    return {
      num: p.num, name: p.name, alive: p.alive, connected: p.connected, role, isGM: isGm, isHost: p.id === room.hostId,
      exiled: room.exiled === p.num, muted: room.muted === p.num,
      voted: room.phase === 'VOTING' && room.votes ? room.votes[p.id] !== undefined : false, // who has cast a ballot (never for whom)
    };
  });
  const chat = room.chat.filter((m) =>
    gm || ended || m.channel === 'public' || m.channel === 'gm' ||
    (m.channel === 'wolves' && me.role === 'werewolf') ||
    (m.channel === 'dead' && !me.alive));

  let voting = null;
  if (room.phase === 'VOTING' && room.votes) {
    voting = {
      myVote: room.votes[me.id] === undefined ? null : room.votes[me.id],
      voted: Object.keys(room.votes).length,
      total: voters(room).length,
      ending: !!room.voteEnding,
      canVote: !gm && me.alive && room.exiled !== me.num,
    };
  }
  const mate = me.soulmate ? byNum(room, me.soulmate) : null;
  return {
    serverNow: now(),
    code: room.started ? null : room.code,
    locked: room.locked,
    gmEnabled: !!room.gmEnabled,
    settings: room.settings,
    phase: room.phase, round: room.round, phaseStart: room.phaseStart, endsAt: room.endsAt,
    winner: room.winner, tannerWon: room.tannerWon,
    // The role being called right now: only the moderator and the player being called get its name; everyone else just
    // learns that somebody else is acting (othersCalling), so no role is given away.
    chatLocked: chatLocked(room),
    callStep: room.phase === 'NIGHT' && room.night && room.night.step && (gm || (me.alive && !room.night.decoy && room.night.step === me.role)) ? room.night.step : null,
    othersCalling: room.phase === 'NIGHT' && !!(room.night && room.night.step) && !(gm || (me.alive && !room.night.decoy && room.night.step === me.role)),
    me: {
      num: me.num, name: me.name, role: myRole, alive: gm ? true : me.alive, isGM: gm, isHost: me.id === room.hostId,
      visions: me.visions, soulmate: mate ? mate.name : null,
      exiled: room.exiled === me.num, muted: room.muted === me.num,
    },
    players, chat, log: room.log,
    night: room.phase === 'NIGHT' ? (gm ? gmNightView(room) : nightView(room, me)) : null,
    voting,
    result: room.phase === 'RESULT' || room.phase === 'ENDED' ? room.result : null,
    pending: room.pending
      ? { num: room.pending.num, endsAt: room.pending.endsAt, mustShoot: room.pending.playerId === me.id }
      : null,
    gmNotes: gm ? room.gmNotes : null,
    intel: gm && room.started ? gmIntel(room) : null,
    alive: alivePlayers(room).length,
  };
}

function broadcast(room) {
  for (const p of room.players) {
    if (p.connected && p.socketId) ctx.io.to(p.socketId).emit('state', view(room, p));
  }
}

module.exports = { view, broadcast };
