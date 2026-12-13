// Player actions (night abilities, voting, hunter shot, chat), keyed by socket event name.
const { AFTER_HUNTER_MS } = require('./constants');
const { fail, now, uid, aliveByNum, alivePlayers, log } = require('./store');
const { afterNightAction, lockWolves, resolveVoting, killPlayers } = require('./flow');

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

module.exports = { actions };
