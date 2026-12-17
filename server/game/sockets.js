// Socket.IO wiring: connection handlers, lobby actions, and the phase timer loop.
const { sanitizeSettings } = require('./settings');
const { buildDeck } = require('../../shared/deck');
const { broadcast } = require('./view');
const { startGame, advance, hunterTimeout } = require('./flow');
const { actions } = require('./actions');
const {
  rooms, codes, ctx, UserError, fail, now, uid, cleanName, genCode, byId, byNum, addPlayer, deleteRoom,
} = require('./store');

let io = null;

function removePlayer(room, p, kicked) {
  clearTimeout(p.dcTimer);
  room.players = room.players.filter((x) => x.id !== p.id);
  if (kicked && p.socketId) io.to(p.socketId).emit('kicked');
  if (!room.players.length) return deleteRoom(room);
  if (room.gmId === p.id) room.gmId = room.players[0].id; // the next person becomes Game Moderator
  broadcast(room);
}

function attach(ioServer) {
  io = ioServer;
  ctx.io = ioServer;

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
        ok: true, exists: true, locked: room.locked, full: room.players.length >= room.settings.maxPlayers + 1,
        count: room.players.length - 1, max: room.settings.maxPlayers,
      };
    });

    on('createRoom', ({ name, settings }) => {
      const nm = cleanName(name);
      if (!nm) fail('Enter your name first.');
      const room = {
        id: uid(), code: genCode(), gmId: null, gmNotes: [], exiled: null, muted: null, wolvesBlocked: false, tannerWon: false, settings: sanitizeSettings(settings), locked: false,
        started: false, phase: 'LOBBY', round: 0, phaseStart: now(), endsAt: null, players: [], nextNum: 1,
        chat: [], log: [], night: null, votes: null, voteOrder: [], result: null, pending: null,
        pendingWinner: null, winner: null, lastActive: now(),
      };
      const p = addPlayer(room, nm, socket.id);
      room.gmId = p.id;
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
      // the Game Moderator takes one seat on top of maxPlayers
      if (room.players.length >= room.settings.maxPlayers + 1) fail('This room is full.');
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
      if (player.id !== room.gmId) fail('Only the Game Moderator can lock the room.');
      if (room.phase !== 'LOBBY') fail('The game has already started.');
      room.locked = !!locked;
      broadcast(room);
    });

    // The Game Moderator can change any room setting while the room is still in the lobby.
    on('updateSettings', ({ settings }) => {
      const { room, player } = ctx();
      if (player.id !== room.gmId) fail('Only the Game Moderator can change the settings.');
      if (room.phase !== 'LOBBY') fail('Settings are locked once the game has started.');
      const next = sanitizeSettings(settings);
      const seated = room.players.filter((p) => p.id !== room.gmId).length;
      if (next.maxPlayers < seated) {
        fail(`${seated} players have already joined. Set the limit to ${seated} or more, or remove players first.`);
      }
      const deck = buildDeck(next.roles, next.maxPlayers);
      if (deck.error) fail(`${deck.error} Raise the player limit or remove a role.`);
      room.settings = next;
      broadcast(room);
    });

    on('kick', ({ num }) => {
      const { room, player } = ctx();
      if (player.id !== room.gmId) fail('Only the Game Moderator can remove players.');
      if (room.phase !== 'LOBBY') fail('You can only remove players in the lobby.');
      const t = byNum(room, Number(num));
      if (!t || t.id === player.id) fail('Pick another player.');
      removePlayer(room, t, true);
    });

    on('transferGM', ({ num }) => {
      const { room, player } = ctx();
      if (player.id !== room.gmId) fail('Only the Game Moderator can hand over the role.');
      if (room.phase !== 'LOBBY') fail('The role can only be transferred in the lobby.');
      const t = byNum(room, Number(num));
      if (!t || t.id === player.id) fail('Pick another player.');
      room.gmId = t.id;
      broadcast(room);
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
