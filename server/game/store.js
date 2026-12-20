// In-memory state and small helpers shared by every other game module.
const crypto = require('crypto');
const { HIDDEN_MS, TOTAL_MS, SPLASH_PHASES } = require('../../shared/transition');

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
// The Game Moderator (room.gmId) narrates and never plays, so these helpers leave them out.
const playing = (room) => room.players.filter((p) => p.id !== room.gmId);
const alivePlayers = (room) => playing(room).filter((p) => p.alive);
const aliveByNum = (room, num) => {
  const p = byNum(room, Number(num));
  return p && p.alive && p.id !== room.gmId ? p : null;
};

function log(room, text, kind = 'info') {
  room.log.push({ t: now(), round: room.round, text, kind });
  if (room.log.length > 300) room.log.shift();
}
// Moderator-only notes: everything that happens in secret.
function gmLog(room, text) {
  room.gmNotes.push({ t: now(), round: room.round, text });
  if (room.gmNotes.length > 300) room.gmNotes.shift();
}

// Per-game state of a player's role. Reset when the game starts.
function freshRoleState() {
  return {
    alive: true, lastProtected: null, hunterShot: false, visions: [], blessed: false, blessingUsed: false,
    abilityUsed: false, doomed: false, princeRevealed: false, soulmate: null, muteHistory: [],
  };
}

function addPlayer(room, name, socketId) {
  const base = name;
  let i = 2;
  const taken = (n) => room.players.some((p) => p.name.toLowerCase() === n.toLowerCase());
  while (taken(name)) name = `${base} (${i++})`;
  const p = {
    id: uid(), num: room.nextNum++, name, socketId, connected: true, alive: true, role: null,
    dcTimer: null, lastChat: 0, back: true, ...freshRoleState(),
  };
  room.players.push(p);
  return p;
}

// A phase that gets the title-card transition is hidden at first, so its timer starts HIDDEN_MS later:
// players still get the full time with the screen visible (see shared/transition.js).
function setPhase(room, phase, ms) {
  room.phase = phase;
  room.phaseStart = now();
  if (SPLASH_PHASES.includes(phase)) room.splashAt = now();
  room.endsAt = ms ? now() + ms + (SPLASH_PHASES.includes(phase) ? HIDDEN_MS : 0) : null;
}


// A phase should not end before its own title-card transition has finished playing, or the next phase
// would start while the card for this one is still on screen. Used for early endings (everyone acted / voted).
// Chat is locked for everyone (moderator included) while a phase is ending: the Daytime hold, the Nighttime wrap-up,
// the Voting count-down after the last ballot and the Voting result screen. Nobody can slip a message in as the next
// state begins.
const chatLocked = (room) => room.phase === 'DAY' || room.phase === 'RESULT'
  || (room.phase === 'NIGHT' && !!(room.night && room.night.ending))
  || (room.phase === 'VOTING' && !!room.voteEnding);

const notBeforeSplashEnds = (room, at) => Math.max(at, (room.splashAt || 0) + TOTAL_MS);

function deleteRoom(room) {
  if (codes.get(room.code) === room.id) codes.delete(room.code); // never drop another room's code
  rooms.delete(room.id);
}

// A room is "in lobby mode" for a player before the first game, and after a game ends once that
// player has pressed "Return to Lobby" (`back`). Players who have not are still on the results screen.
const inLobby = (room, p) => room.phase === 'LOBBY' || (room.phase === 'ENDED' && !!p.back);
// The host runs the room (settings, lock, start, kick, end the session). The Game Moderator (room.gmId)
// narrates and does not play. By default they are the same person, but the host may switch the role off
// (room.gmEnabled = false, gmId = null) and play like everyone else; then the system calls the night itself.
const isHost = (room, p) => p.id === room.hostId;
const capacity = (room) => room.settings.maxPlayers + (room.gmId ? 1 : 0); // the moderator takes a seat on top of maxPlayers
const lobbyMembers = (room) => room.players.filter((p) => p.id !== room.gmId && inLobby(room, p));

// Takes a player out of the room but remembers them, so they can rejoin the session later
// (while it is still open and no game is running). `message` is sent to them if they are online.
function parkPlayer(room, p, message) {
  clearTimeout(p.dcTimer);
  room.players = room.players.filter((x) => x.id !== p.id);
  room.leftPlayers.set(p.id, p);
  if (message && p.socketId) ctx.io.to(p.socketId).emit('kicked', { message, keepSession: true });
  p.socketId = null;
  p.connected = false;
}

module.exports = {
  rooms, codes, ctx, UserError, fail, now, uid, clamp, cleanName, genCode, shuffle,
  byId, byNum, aliveByNum, alivePlayers, playing, log, gmLog, addPlayer, freshRoleState, setPhase, deleteRoom,
  inLobby, lobbyMembers, parkPlayer, isHost, capacity, notBeforeSplashEnds, chatLocked,
};
