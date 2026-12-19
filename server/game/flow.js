// Game flow: phases, the moderator-called night, deaths, voting and win conditions.
const { ROLES, CALL_ORDER } = require('../../shared/roles');
const { buildDeck } = require('../../shared/deck');
const { HIDDEN_MS } = require('../../shared/transition');
const { MIN_PLAYERS, REVEAL_MS, HUNTER_MS, AFTER_HUNTER_MS } = require('./constants');

const delayMs = (room, key) => room.settings[key] * 1000; // end-of-phase pauses: dayDelay, nightDelay, voteDelay
const {
  codes, fail, now, shuffle, byId, byNum, playing, alivePlayers, log, gmLog, setPhase, freshRoleState,
  inLobby, parkPlayer, isHost, notBeforeSplashEnds,
} = require('./store');

const roleName = (id) => ROLES[id].name;
const names = (list) => list.map((p) => p.name).join(', ');

/* ---------- start ---------- */
function startGame(room, me) {
  if (!isHost(room, me)) fail('Only the host can start the game.');
  if (!inLobby(room, me)) fail(room.phase === 'ENDED' ? 'Return to the lobby first.' : 'The game has already started.');
  // After a game, only players who pressed "Return to Lobby" take part in the next one.
  const players = playing(room).filter((p) => room.phase === 'LOBBY' || p.back);
  if (players.length < MIN_PLAYERS) {
    fail(`You need at least ${MIN_PLAYERS} players to start${room.gmId ? ' (the Game Moderator does not count)' : ''}.`);
  }
  const d = buildDeck(room.settings.roles, players.length, room.settings.wolves);
  if (d.error) fail(d.error);

  // Players still reading the results are left out. They can rejoin when this game is over.
  playing(room).filter((p) => !players.includes(p)).forEach((p) => {
    parkPlayer(room, p, 'A new game has started without you. You can rejoin the room when it ends.');
  });

  // Fresh start: forget everything about the previous game.
  Object.assign(room, {
    log: [], gmNotes: [], result: null, winner: null, pending: null, night: null, votes: null, voteOrder: [],
    exiled: null, muted: null, wolvesBlocked: false, tannerWon: false, pendingWinner: null,
    chat: room.chat.filter((m) => m.channel === 'public' || m.channel === 'gm'), // old wolf / spirit chats stay hidden
  });
  shuffle(d.deck);
  players.forEach((p, i) => { Object.assign(p, freshRoleState()); p.role = d.deck[i]; });

  room.started = true;
  room.locked = true;
  if (codes.get(room.code) === room.id) codes.delete(room.code); // room code and invite link expire the moment the game starts
  room.round = 0;
  log(room, 'The game begins. The room code and invite link have expired.', 'sys');
  gmLog(room, `Roles dealt: ${players.map((p) => `${p.name} = ${roleName(p.role)}`).join(', ')}.`);
  enterNight(room); // the browsers show the role card for REVEAL_MS first, then the NIGHTTIME card (the first night's timer covers both)
}

/* ---------- night: the moderator calls each role in order ---------- */
function enterNight(room) {
  room.round++;
  room.result = null;
  room.votes = null;
  room.voteOrder = [];
  room.exiled = null; // day effects (pox, silence) end when night falls
  room.muted = null;
  const wolvesBlocked = room.wolvesBlocked;
  room.wolvesBlocked = false;
  room.night = {
    order: CALL_ORDER.filter((r) => r !== 'cupid' || room.round === 1),
    idx: -1, step: null, done: {},
    wolvesBlocked, wolfVotes: {}, wolfTarget: null, wolfLocked: false,
    // the first timer of the night also covers the title-card transition (see shared/transition.js); the very first night also covers the role reveal
    intro: true, introMs: HIDDEN_MS + (room.round === 1 ? REVEAL_MS : 0),
    cupidPair: null, priestTarget: null, bodyguardTarget: null, witchAction: null,
    seerResult: null, sorcererResult: null, muteTarget: null, hagTarget: null,
  };
  setPhase(room, 'NIGHT', null);
  log(room, `🌙 NIGHTTIME · Night ${room.round} falls. The village closes its eyes.`, 'nightstart');
  gmLog(room, `Night ${room.round} begins. Calling roles in order.`);
  nextStep(room);
}

const holders = (room, role) => alivePlayers(room).filter((p) => p.role === role);

function stepActive(room, step) {
  const h = holders(room, step);
  if (!h.length) return false;
  if (step === 'priest') return !h[0].blessingUsed;
  if (step === 'witch') return !h[0].abilityUsed;
  return true;
}

function nextStep(room) {
  const n = room.night;
  for (;;) {
    n.idx++;
    if (n.idx >= n.order.length) return beginDawn(room);
    const step = n.order[n.idx];
    const blocked = step === 'werewolf' && n.wolvesBlocked;
    if (blocked) {
      n.wolfLocked = true;
      gmLog(room, 'The werewolves ate the Diseased last night, so they cannot hunt tonight.');
    }
    // A role in the game that cannot act (dead, banished, ability used up, hunt blocked) is still called while
    // roles are hidden on death: if it were skipped, everyone would learn that player is gone. The call is a decoy that
    // lasts a random 2-5 seconds and cannot be used.
    const decoy = !room.settings.revealRoles && room.players.some((p) => p.role === step) && (blocked || !stepActive(room, step));
    if (!decoy && (blocked || !stepActive(room, step))) continue;
    n.step = step;
    n.decoy = decoy;
    room.phaseStart = now();
    // The countdown everyone sees is always the normal "night time per role call"; a decoy call just ends early
    // on its own separate timer (decoyEndsAt), as if that role had acted quickly.
    const ms = decoy ? 2000 + Math.floor(Math.random() * 3001) : 0;
    const lead = n.intro ? n.introMs : 0;
    room.endsAt = now() + room.settings.nightTime * 1000 + lead;
    n.decoyEndsAt = decoy ? now() + ms + lead : null;
    n.intro = false;
    gmLog(room, decoy
      ? `${ROLES[step].emoji} Calling the ${roleName(step)} for show: nobody can act (dead or unable), but roles are hidden on death. Moving on in ${Math.round(ms / 1000)}s.`
      : `${ROLES[step].emoji} Calling the ${roleName(step)} (${names(holders(room, step))}).`);
    return undefined;
  }
}

// Every role has acted. Wait the phase delay (or until the moderator skips) before daybreak, so the
// moderator has time to read the night log.
function beginDawn(room) {
  const n = room.night;
  n.step = null;
  n.decoy = false;
  n.decoyEndsAt = null;
  n.ending = true;
  room.phaseStart = now();
  room.endsAt = notBeforeSplashEnds(room, now() + delayMs(room, 'nightDelay') + (n.intro ? n.introMs : 0));
  n.intro = false;
  gmLog(room, 'All roles have acted. Daytime begins shortly.');
}

// Called when a role has used (or passed) its ability.
function finishStep(room, step) {
  if (room.night && room.night.step === step) {
    room.night.done[step] = true;
    nextStep(room);
  }
}

// Called when the moderator skips or the step timer runs out.
function endStep(room) {
  const n = room.night;
  const step = n.step;
  if (step && !n.done[step] && !n.decoy) {
    if (step === 'werewolf' && !n.wolfLocked) {
      n.wolfLocked = true;
      n.wolfTarget = null;
      gmLog(room, 'The werewolves did not agree on a target in time, so nobody is attacked.');
    } else {
      gmLog(room, `${ROLES[step].emoji} The ${roleName(step)} did not act.`);
    }
  }
  nextStep(room);
}

function resolveNight(room) {
  const n = room.night;
  n.step = null;
  const shielded = (p) => n.bodyguardTarget === p.num;
  const deaths = [];
  const add = (p) => { if (p && p.alive && !deaths.includes(p)) deaths.push(p); };

  // Tough Guy: dies the night after the wolves wounded him.
  room.players.filter((p) => p.alive && p.doomed).forEach((p) => {
    p.doomed = false;
    if (shielded(p)) gmLog(room, `The Bodyguard saved the wounded ${p.name} (Tough Guy).`);
    else { gmLog(room, `${p.name} (Tough Guy) succumbs to last night's wounds.`); add(p); }
  });

  let diseased = null;
  const target = n.wolfTarget ? byNum(room, n.wolfTarget) : null;
  if (target && target.alive) {
    if (n.witchAction && n.witchAction.type === 'heal') gmLog(room, `The Witch healed ${target.name}.`);
    else if (shielded(target)) gmLog(room, `The Bodyguard protected ${target.name} from the wolves.`);
    else if (target.role === 'toughguy') {
      target.doomed = true;
      gmLog(room, `${target.name} (Tough Guy) was wounded. They die tomorrow night; nobody is told tonight.`);
    } else {
      add(target);
      if (target.role === 'diseased') diseased = target;
    }
  } else gmLog(room, 'The werewolves attacked nobody.');

  if (n.witchAction && n.witchAction.type === 'poison') {
    const t = byNum(room, n.witchAction.target);
    if (t && shielded(t)) gmLog(room, `The Bodyguard protected ${t.name} from the Witch's poison.`);
    else add(t);
  }

  room.muted = n.muteTarget || null;
  room.exiled = n.hagTarget || null;
  setPhase(room, 'DAY', delayMs(room, 'dayDelay'));
  log(room, `☀️ DAYTIME · Day ${room.round} begins.`, 'daystart');
  log(room, deaths.length ? 'The sun rises over a shaken village.' : 'The sun rises. Nobody died last night.', 'dawn');
  if (room.muted) log(room, `${byNum(room, room.muted).name} has been silenced for the day.`, 'effect');
  if (room.exiled) log(room, `${byNum(room, room.exiled).name} is struck by a pox and stays away from the village today.`, 'effect');

  killPlayers(room, deaths, 'night');
  if (diseased && !diseased.alive) {
    room.wolvesBlocked = true;
    gmLog(room, `${diseased.name} (Diseased) was eaten: the werewolves cannot hunt next night.`);
  }
}

/* ---------- deaths ---------- */
function killPlayers(room, victims, cause) {
  const verbs = {
    night: 'was killed in the night', vote: 'was banished by the village',
    hunter: 'was shot by the Hunter', soulmate: 'died of a broken heart',
  };
  const queue = victims.map((p) => ({ p, cause }));
  const died = [];
  while (queue.length) {
    const { p: v, cause: c } = queue.shift();
    if (!v.alive) continue;
    if (v.blessed) { // the Priest's holy power stops the next attempt to kill this player
      v.blessed = false;
      gmLog(room, `The holy blessing protected ${v.name} and is now used up.`);
      if (c === 'vote') {
        log(room, `A holy light shields ${v.name}. The banishment fails.`, 'effect');
        room.result.saved = { num: v.num, by: 'blessing' };
      }
      continue;
    }
    if (c === 'vote' && v.role === 'prince' && !v.princeRevealed) {
      v.princeRevealed = true;
      log(room, `${v.name} is revealed as the Prince and cannot be banished!`, 'effect');
      room.result.saved = { num: v.num, by: 'prince' };
      continue;
    }
    v.alive = false;
    died.push(v);
    const reveal = room.settings.revealRoles ? ` They were the ${roleName(v.role)}.` : '';
    log(room, `${v.name} ${verbs[c]}.${reveal}`, 'death');
    if (v.role === 'tanner') { room.tannerWon = true; gmLog(room, `${v.name} (Tanner) was killed and wins.`); }
    if (v.soulmate && c !== 'vote') { // banishment does not break the bond
      const mate = byNum(room, v.soulmate);
      if (mate && mate.alive) queue.push({ p: mate, cause: 'soulmate' });
    }
  }

  const hunter = died.find((v) => v.role === 'hunter' && !v.hunterShot);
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
  const live = alivePlayers(room);
  const wolves = live.filter((p) => p.role === 'werewolf').length;
  const wolfSide = wolves + live.filter((p) => p.role === 'sorcerer').length;
  if (wolves === 0) room.pendingWinner = 'village';
  else if (wolfSide >= live.length - wolfSide) room.pendingWinner = 'wolves';
}

function endGame(room, winner) {
  room.winner = winner;
  room.pending = null;
  room.players.forEach((p) => { p.back = false; }); // everyone starts on the results screen
  setPhase(room, 'ENDED', null);
  log(room, winner === 'village' ? 'The village has driven out every werewolf. Village wins!' : 'The werewolves have overrun the village. Wolves win!', 'end');
  if (room.tannerWon) log(room, 'The Tanner got what they wanted and wins as well!', 'end');
}

/* ---------- day ---------- */
function enterDiscussion(room) {
  if (!room.settings.discussionTime) { // discussion turned off in the settings: go straight to the vote
    log(room, 'Discussion is turned off. Straight to the vote.', 'sys');
    return enterVoting(room);
  }
  setPhase(room, 'DISCUSSION', room.settings.discussionTime * 1000);
  log(room, 'Discussion begins. Who is lying?', 'sys');
}

// Living players who may vote (anyone under the Old Hag's pox is away today).
const voters = (room) => alivePlayers(room).filter((p) => p.num !== room.exiled);

function enterVoting(room) {
  room.votes = {};
  room.voteOrder = [];
  room.voteEnding = false;
  setPhase(room, 'VOTING', room.settings.votingTime * 1000);
  log(room, 'Voting begins.', 'sys');
}

// Every ballot is in, or time ran out: lock the votes and wait the phase delay before counting them.
function closeVoting(room) {
  room.voteEnding = true;
  room.phaseStart = now();
  room.endsAt = notBeforeSplashEnds(room, now() + delayMs(room, 'voteDelay'));
  log(room, 'The vote is closed. The ballots are about to be counted.', 'sys');
}

function resolveVoting(room) {
  room.voteEnding = false;
  const anon = room.settings.anonymousVote;
  const order = [...room.voteOrder];
  voters(room).forEach((p) => { if (!order.includes(p.id)) order.push(p.id); });
  const counts = {};
  let noVote = 0; // "No Vote" ballots (also players who did not vote) count as one vote together
  const ballots = order.map((pid, i) => {
    const voter = byId(room, pid);
    const raw = room.votes[pid];
    const target = raw > 0 ? byNum(room, raw) : null;
    if (target) counts[target.num] = (counts[target.num] || 0) + (voter.role === 'mayor' ? 2 : 1); // Mayor counts twice
    else noVote++;
    return {
      voter: anon ? `Player ${i + 1}` : voter.name,
      target: target ? target.name : null,
      kind: target ? 'vote' : 'none',
    };
  });
  const players = Object.entries(counts)
    .map(([num, count]) => ({ num: Number(num), name: byNum(room, Number(num)).name, count }))
    .sort((a, b) => b.count - a.count);
  const tally = noVote ? [...players, { num: 0, name: 'No Vote', count: noVote }].sort((a, b) => b.count - a.count) : players;
  const tie = players.length > 1 && players[0].count === players[1].count;
  // "No Vote" competes like a candidate: if it ties or beats the most-voted player, nobody is banished.
  const blocked = !!players.length && !tie && noVote >= players[0].count;
  const eliminated = players.length && !tie && !blocked ? byNum(room, players[0].num) : null;

  setPhase(room, 'RESULT', delayMs(room, 'resultDelay'));
  room.result = { ballots, tally, eliminatedNum: eliminated ? eliminated.num : null, tie, blocked, noVote, anonymous: anon, saved: null };
  room.votes = null;
  if (eliminated) killPlayers(room, [eliminated], 'vote');
  else {
    log(room, tie ? 'The vote is tied. Nobody is banished.' : blocked ? 'Too many players chose No Vote. Nobody is banished.' : 'Nobody was banished.', 'vote');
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

// Moves on when a timer runs out or the moderator skips.
function advance(room) {
  if (room.pendingWinner) return endGame(room, room.pendingWinner);
  switch (room.phase) {
    case 'NIGHT': return room.night && room.night.ending ? resolveNight(room) : endStep(room);
    case 'DAY': return enterDiscussion(room);
    case 'DISCUSSION': return enterVoting(room);
    case 'VOTING': return room.voteEnding ? resolveVoting(room) : closeVoting(room);
    case 'RESULT': return enterNight(room);
    default: return undefined;
  }
}

module.exports = {
  startGame, enterNight, finishStep, resolveVoting, closeVoting, killPlayers, finishDeaths, hunterTimeout, advance, voters,
};
