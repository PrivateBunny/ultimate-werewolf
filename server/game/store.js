// In-memory state and small helpers shared by every other game module.
const crypto = require('crypto');

const rooms = new Map(); // roomId -> room
const codes = new Map(); // joinable code -> roomId (removed when the game starts)
const ctx = { io: null }; // Socket.IO server, set by sockets.attach()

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


function deleteRoom(room) {
  codes.delete(room.code);
  rooms.delete(room.id);
}

module.exports = {
  rooms, codes, ctx, UserError, fail, now, uid, clamp, cleanName, genCode, shuffle,
  byId, byNum, aliveByNum, alivePlayers, log, addPlayer, setPhase, deleteRoom,
};
