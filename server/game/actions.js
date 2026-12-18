// Player actions (night abilities, voting, hunter shot, chat) and moderator controls, keyed by socket event.
const { AFTER_HUNTER_MS } = require('./constants');
const { fail, now, uid, byNum, aliveByNum, log, gmLog } = require('./store');
const { finishStep, resolveVoting, closeVoting, killPlayers, finishDeaths, hunterTimeout, advance, voters, skipVoting, skipCount, skipNeeded } = require('./flow');

const isGM = (room, me) => me.id === room.gmId;

// The moderator "calls" a role; only its holder may act, and only during their call.
function called(room, me, role) {
  if (room.phase !== 'NIGHT' || !room.night || room.night.step !== role || !me.alive || me.role !== role || isGM(room, me)) {
    fail('It is not your turn. Wait until the Game Moderator calls you.');
  }
  return room.night;
}
const livingTarget = (room, num, msg = 'Pick a living player.') => {
  const t = aliveByNum(room, num);
  if (!t) fail(msg);
  return t;
};
const note = (room, text) => gmLog(room, text);

const actions = {
  /* ----- night abilities, in calling order ----- */
  cupidPick(room, me, { a, b }) {
    const n = called(room, me, 'cupid');
    const x = livingTarget(room, a);
    const y = livingTarget(room, b);
    if (x.id === y.id) fail('Pick two different players.');
    x.soulmate = y.num;
    y.soulmate = x.num;
    n.cupidPair = [x.num, y.num];
    note(room, `Cupid linked ${x.name} and ${y.name} as soulmates.`);
    finishStep(room, 'cupid');
  },
  priestBless(room, me, { target }) {
    const n = called(room, me, 'priest');
    if (me.blessingUsed) fail('You have already used your blessing.');
    const t = livingTarget(room, target);
    if (t.id === me.id) fail('The Priest cannot bless himself.');
    t.blessed = true;
    me.blessingUsed = true;
    n.priestTarget = t.num;
    note(room, `The Priest blessed ${t.name}. The next attempt to kill them fails.`);
    finishStep(room, 'priest');
  },
  bodyguardProtect(room, me, { target }) {
    const n = called(room, me, 'bodyguard');
    const t = livingTarget(room, target);
    if (t.id === me.id) fail('The Bodyguard cannot protect himself.');
    if (me.lastProtected === t.num) fail('You cannot protect the same player two nights in a row.');
    me.lastProtected = t.num;
    n.bodyguardTarget = t.num;
    note(room, `The Bodyguard is protecting ${t.name}.`);
    finishStep(room, 'bodyguard');
  },
  wolfVote(room, me, { target }) {
    const n = called(room, me, 'werewolf');
    if (n.wolfLocked) fail('The pack has already chosen.');
    const num = Number(target);
    if (num !== 0) {
      const t = livingTarget(room, num);
      if (t.role === 'werewolf') fail('You cannot target a fellow werewolf.');
    }
    n.wolfVotes[me.id] = num; // 0 = attack nobody
    const wolves = room.players.filter((p) => p.alive && p.role === 'werewolf');
    const votes = wolves.map((w) => n.wolfVotes[w.id]);
    if (votes.every((v) => v !== undefined) && votes.every((v) => v === votes[0])) {
      n.wolfLocked = true;
      n.wolfTarget = votes[0] || null;
      note(room, n.wolfTarget ? `The werewolves agreed to attack ${byNum(room, n.wolfTarget).name}.` : 'The werewolves agreed to attack nobody.');
      finishStep(room, 'werewolf');
    }
  },
  witchHeal(room, me) {
    const n = called(room, me, 'witch');
    if (me.abilityUsed) fail('You have already used your power.');
    if (!n.wolfTarget) fail('The wolves attacked nobody tonight.');
    me.abilityUsed = true;
    n.witchAction = { type: 'heal', target: n.wolfTarget };
    note(room, `The Witch will heal ${byNum(room, n.wolfTarget).name}.`);
    finishStep(room, 'witch');
  },
  witchPoison(room, me, { target }) {
    const n = called(room, me, 'witch');
    if (me.abilityUsed) fail('You have already used your power.');
    const t = livingTarget(room, target);
    if (t.id === me.id) fail('Pick another player.');
    me.abilityUsed = true;
    n.witchAction = { type: 'poison', target: t.num };
    note(room, `The Witch poisoned ${t.name}.`);
    finishStep(room, 'witch');
  },
  seerCheck(room, me, { target }) {
    const n = called(room, me, 'seer');
    const t = livingTarget(room, target);
    if (t.id === me.id) fail('Pick another player.');
    const isWolf = t.role === 'werewolf' || t.role === 'lycan'; // the Lycan looks like a wolf; the Sorcerer looks like a villager
    n.seerResult = { num: t.num, name: t.name, isWolf };
    me.visions.push({ round: room.round, text: `${t.name} ${isWolf ? 'is on the wolf team' : 'is not on the wolf team'}.` });
    note(room, `The Seer looked at ${t.name} and saw ${isWolf ? 'a werewolf' : 'a villager'}.`);
    finishStep(room, 'seer');
  },
  sorcererCheck(room, me, { target }) {
    const n = called(room, me, 'sorcerer');
    const t = livingTarget(room, target);
    if (t.id === me.id) fail('Pick another player.');
    const isSeer = t.role === 'seer';
    n.sorcererResult = { num: t.num, name: t.name, isSeer };
    me.visions.push({ round: room.round, text: `${t.name} ${isSeer ? 'is the Seer' : 'is not the Seer'}.` });
    note(room, `The Sorcerer searched ${t.name}: ${isSeer ? 'the Seer' : 'not the Seer'}.`);
    finishStep(room, 'sorcerer');
  },
  spellcasterMute(room, me, { target }) {
    const n = called(room, me, 'spellcaster');
    const t = livingTarget(room, target);
    if (me.muteHistory.includes(t.num)) fail('You cannot silence the same player twice in one game.');
    me.muteHistory.push(t.num);
    n.muteTarget = t.num;
    note(room, `The Spellcaster silenced ${t.name} for the day.`);
    finishStep(room, 'spellcaster');
  },
  oldHagPox(room, me, { target }) {
    const n = called(room, me, 'oldhag');
    const t = livingTarget(room, target);
    if (t.id === me.id) fail('Pick another player.');
    n.hagTarget = t.num;
    note(room, `The Old Hag cursed ${t.name}. They are away for the day.`);
    finishStep(room, 'oldhag');
  },
  // Any called role except Cupid and the werewolves may choose not to use their ability tonight.
  nightPass(room, me) {
    if (room.phase !== 'NIGHT' || !room.night || !room.night.step || room.night.step !== me.role || !me.alive || isGM(room, me)) {
      fail('It is not your turn.');
    }
    if (me.role === 'cupid' || me.role === 'werewolf') fail('You must choose.');
    note(room, `The ${me.role} chose not to use their ability.`);
    finishStep(room, me.role);
  },

  /* ----- day ----- */
  castVote(room, me, { target }) {
    if (room.phase !== 'VOTING') fail('Voting is not open.');
    if (room.voteEnding) fail('The vote is closed.');
    if (isGM(room, me)) fail('The Game Moderator does not vote.');
    if (!me.alive) fail('Dead players cannot vote.');
    if (room.exiled === me.num) fail('You are away from the village today and cannot vote.');
    const t = Number(target);
    if (t !== 0) {
      const tp = livingTarget(room, t);
      if (tp.id === me.id) fail('You cannot vote for yourself.');
      if (tp.num === room.exiled) fail('That player is away from the village today.');
    }
    if (room.votes[me.id] === undefined) room.voteOrder.push(me.id);
    room.votes[me.id] = t; // 0 = No Vote
    if (voters(room).every((p) => room.votes[p.id] !== undefined)) closeVoting(room);
  },
  // "Skip vote": when more than half of the room's maximum players ask for it, the whole vote is skipped.
  skipVote(room, me) {
    if (room.phase !== 'VOTING') fail('Voting is not open.');
    if (room.voteEnding) fail('The vote is closed.');
    if (isGM(room, me)) fail('The Game Moderator does not vote.');
    if (!me.alive) fail('Dead players cannot vote.');
    if (room.exiled === me.num) fail('You are away from the village today and cannot vote.');
    if (room.votes[me.id] === undefined) room.voteOrder.push(me.id);
    room.votes[me.id] = -1;
    if (skipCount(room) >= skipNeeded(room)) return skipVoting(room);
    if (voters(room).every((p) => room.votes[p.id] !== undefined)) closeVoting(room);
  },
  hunterShoot(room, me, { target }) {
    if (!room.pending || room.pending.playerId !== me.id) fail('You have no shot to take.');
    const num = Number(target);
    let t = null;
    if (num !== 0) {
      t = livingTarget(room, num);
      if (t.num === room.exiled) fail('That player is away from the village and is safe from your shot.');
    }
    room.pending = null;
    room.endsAt = now() + AFTER_HUNTER_MS;
    if (t) {
      log(room, `${me.name} fires at ${t.name}.`, 'hunter');
      killPlayers(room, [t], 'hunter');
    } else {
      log(room, `${me.name} lowers the crossbow and spares everyone.`, 'hunter');
      finishDeaths(room);
    }
  },
  chat(room, me, { text }) {
    text = String(text || '').trim().slice(0, 200);
    if (!text) return;
    if (now() - me.lastChat < 400) return;
    let channel;
    if (isGM(room, me)) channel = 'gm'; // narrator messages reach everyone, at any time
    else if (room.phase === 'LOBBY' || room.phase === 'ENDED') channel = 'public';
    else if (!me.alive) channel = 'dead';
    else if (room.phase === 'NIGHT') {
      if (me.role === 'werewolf') channel = 'wolves';
      else fail('Everyone is asleep.');
    } else if (room.phase === 'VOTING') fail('Chat is closed while voting.');
    else {
      if (room.exiled === me.num) fail('You are away from the village today.');
      if (room.muted === me.num) fail('You have been silenced for the day.');
      channel = 'public';
    }
    me.lastChat = now();
    room.chat.push({ id: uid().slice(0, 8), channel, num: me.num, name: me.name, text, t: now() });
    if (room.chat.length > 200) room.chat.shift();
  },

  /* ----- Game Moderator controls ----- */
  gmSkip(room, me) {
    if (!isGM(room, me)) fail('Only the Game Moderator can skip.');
    if (!room.started || room.phase === 'ENDED') fail('Nothing to skip.');
    if (room.pending) hunterTimeout(room);
    else advance(room);
  },
};

module.exports = { actions };
