// Game flow: phases, night resolution, deaths, voting and win conditions.
const crypto = require('crypto');
const { ROLES } = require('../../shared/roles');
const { MIN_PLAYERS, DAY_MS, RESULT_MS, HUNTER_MS, AFTER_HUNTER_MS } = require('./constants');
const { codes, fail, now, shuffle, byId, byNum, alivePlayers, log, setPhase } = require('./store');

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

module.exports = { startGame, afterNightAction, lockWolves, resolveVoting, killPlayers, hunterTimeout, advance };
