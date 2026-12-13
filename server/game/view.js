// Builds the per-player state sent to each client (players only receive what they may know).
const { ctx, now, byId, alivePlayers } = require('./store');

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
    if (p.connected && p.socketId) ctx.io.to(p.socketId).emit('state', view(room, p));
  }
}

module.exports = { view, broadcast };
