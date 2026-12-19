// Socket.IO wiring: connection handlers, lobby actions, and the phase timer loop.
const { sanitizeSettings } = require('./settings');
const { buildDeck } = require('../../shared/deck');
const { broadcast } = require('./view');
const { startGame, advance, hunterTimeout } = require('./flow');
const { actions } = require('./actions');
const {
  rooms, codes, ctx, UserError, fail, now, uid, cleanName, genCode, byId, byNum, addPlayer, deleteRoom,
  inLobby, lobbyMembers, parkPlayer, isHost, capacity,
} = require('./store');

let io = null;

function removePlayer(room, p, kicked) {
  clearTimeout(p.dcTimer);
  room.players = room.players.filter((x) => x.id !== p.id);
  if (kicked && p.socketId) io.to(p.socketId).emit('kicked');
  if (!room.players.length) return deleteRoom(room);
  if (room.hostId === p.id) { // the next person becomes host, and Game Moderator too if the role is on
    room.hostId = room.players[0].id;
    room.gmId = room.gmEnabled ? room.hostId : null;
  }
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
          } else if ((room.endsAt && t >= room.endsAt) || (room.phase === 'NIGHT' && room.night && room.night.decoy && t >= room.night.decoyEndsAt)) { advance(room); broadcast(room); }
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
        ok: true, exists: true, locked: room.locked, full: room.players.length >= capacity(room),
        count: room.players.length - (room.gmId ? 1 : 0), max: room.settings.maxPlayers,
      };
    });

    on('createRoom', ({ name, settings }) => {
      const nm = cleanName(name);
      if (!nm) fail('Enter your name first.');
      const room = {
        id: uid(), code: genCode(), gmId: null, hostId: null, gmEnabled: true, gmNotes: [], exiled: null, muted: null, wolvesBlocked: false, tannerWon: false, settings: sanitizeSettings(settings), locked: false,
        started: false, phase: 'LOBBY', round: 0, phaseStart: now(), endsAt: null, players: [], nextNum: 1,
        chat: [], log: [], night: null, votes: null, voteOrder: [], result: null, pending: null,
        pendingWinner: null, winner: null, lastActive: now(), leftPlayers: new Map(), // players who went home but may rejoin
      };
      const p = addPlayer(room, nm, socket.id);
      room.gmId = p.id;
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
      if (room.players.length >= capacity(room)) fail('This room is full.');
      const nm = cleanName(name);
      if (!nm) fail('Enter your name first.');
      const p = addPlayer(room, nm, socket.id);
      bind(room, p);
      broadcast(room);
      return { ok: true, code: room.code, roomId: room.id, playerId: p.id };
    });

    on('rejoin', ({ roomId, playerId, name }) => {
      const room = rooms.get(roomId);
      if (!room) fail('Your session has expired.');
      let p = byId(room, playerId);
      if (!p) {
        // A player who pressed "Back to home" can return while the session is open and no game is running.
        const parked = room.leftPlayers.get(playerId);
        if (!parked) fail('Your session has expired.');
        if (room.phase !== 'ENDED' && room.phase !== 'LOBBY') fail('Game still on going.');
        if (room.players.length >= capacity(room)) fail('This room is full.');
        p = parked;
        room.leftPlayers.delete(playerId);
        const base = cleanName(name) || p.name;
        p.name = base;
        let i = 2;
        while (room.players.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) p.name = `${base} (${i++})`;
        p.back = true; // coming back means they want the lobby
        room.players.push(p);
      }
      // The player may have changed their display name while away. Apply it between games only,
      // so names never change under everyone's feet during a round.
      const fresh = cleanName(name);
      if (fresh && fresh !== p.name && (room.phase === 'LOBBY' || (room.phase === 'ENDED' && p.back))) {
        let nm = fresh, i = 2;
        while (room.players.some((x) => x.id !== p.id && x.name.toLowerCase() === nm.toLowerCase())) nm = `${fresh} (${i++})`;
        p.name = nm;
      }
      bind(room, p);
      broadcast(room);
      return { ok: true };
    });

    on('setLock', ({ locked }) => {
      const { room, player } = ctx();
      if (!isHost(room, player)) fail('Only the host can lock the room.');
      if (!inLobby(room, player)) fail('The game has already started.');
      room.locked = !!locked;
      broadcast(room);
    });

    // The Game Moderator can change any room setting while the room is still in the lobby.
    on('updateSettings', ({ settings }) => {
      const { room, player } = ctx();
      if (!isHost(room, player)) fail('Only the host can change the settings.');
      if (!inLobby(room, player)) fail('Settings are locked once the game has started.');
      const next = sanitizeSettings(settings);
      const seated = lobbyMembers(room).length;
      if (next.maxPlayers < seated) {
        fail(`${seated} players have already joined. Set the limit to ${seated} or more, or remove players first.`);
      }
      const deck = buildDeck(next.roles, next.maxPlayers, next.wolves);
      if (deck.error) fail(`${deck.error} Raise the player limit or remove a role.`);
      room.settings = next;
      broadcast(room);
    });

    on('kick', ({ num }) => {
      const { room, player } = ctx();
      if (!isHost(room, player)) fail('Only the host can remove players.');
      if (!inLobby(room, player)) fail('You can only remove players in the lobby.');
      const t = byNum(room, Number(num));
      if (!t || t.id === player.id) fail('Pick another player.');
      removePlayer(room, t, true);
    });

    on('transferGM', ({ num }) => {
      const { room, player } = ctx();
      if (!isHost(room, player)) fail('Only the host can hand over the Game Moderator role.');
      if (!room.gmEnabled) fail('Turn the Game Moderator role back on before handing it over.');
      if (!inLobby(room, player)) fail('The role can only be transferred in the lobby.');
      const t = byNum(room, Number(num));
      if (!t || t.id === player.id) fail('Pick another player.');
      if (!inLobby(room, t)) fail(`${t.name} is still reading the results and has not returned to the lobby yet.`);
      room.gmId = t.id;
      room.hostId = t.id; // whoever holds the role also runs the room
      broadcast(room);
    });

    // Hands the room over to another player in the lobby. While the Game Moderator role is on it travels
    // with the host (the moderator always runs the room); with the role off only the host seat moves.
    on('transferHost', ({ num }) => {
      const { room, player } = ctx();
      if (!isHost(room, player)) fail('Only the host can hand over the room.');
      if (!inLobby(room, player)) fail('The host can only be changed in the lobby.');
      const t = byNum(room, Number(num));
      if (!t || t.id === player.id) fail('Pick another player.');
      if (!inLobby(room, t)) fail(`${t.name} is still reading the results and has not returned to the lobby yet.`);
      room.hostId = t.id;
      if (room.gmEnabled) room.gmId = t.id;
      broadcast(room);
    });

    // The host chooses whether to be the Game Moderator (default) or to play like everyone else.
    on('setGM', ({ enabled }) => {
      const { room, player } = ctx();
      if (!isHost(room, player)) fail('Only the host can change this.');
      if (!inLobby(room, player)) fail('This can only be changed in the lobby.');
      if (enabled) {
        room.gmEnabled = true;
        room.gmId = room.hostId;
      } else {
        const seated = room.players.filter((p) => inLobby(room, p)).length; // the host will count as a player
        if (seated > room.settings.maxPlayers) {
          fail(`The room is full (${room.settings.maxPlayers} players). Raise the player limit first, or keep the moderator role.`);
        }
        room.gmEnabled = false;
        room.gmId = null;
      }
      broadcast(room);
    });

    on('startGame', () => {
      const { room, player } = ctx();
      startGame(room, player);
      broadcast(room);
    });

    // After a game: this player goes back to the lobby. When the host does it, the
    // room reopens: the room code and invite link work again for new and returning players.
    on('returnToLobby', () => {
      const { room, player } = ctx();
      if (room.phase !== 'ENDED') fail('Game still on going.');
      player.back = true;
      if (isHost(room, player) && codes.get(room.code) !== room.id) {
        if (codes.has(room.code)) room.code = genCode(); // the old code was taken by another room meanwhile
        codes.set(room.code, room.id);
        room.locked = false;
      }
      broadcast(room);
    });

    // After a game: "Back to home". The host ends the session for everyone; anyone else just leaves
    // the room, and can come back until the session is ended or a new game starts.
    on('leaveSession', () => {
      const { room, player } = ctx();
      if (room.phase !== 'ENDED') fail('Game still on going.');
      socket.data.roomId = null;
      socket.data.playerId = null;
      if (isHost(room, player)) {
        room.players.filter((p) => p.id !== player.id && p.connected && p.socketId).forEach((p) => {
          io.to(p.socketId).emit('sessionEnded', { message: 'The host ended the session.' });
        });
        deleteRoom(room);
        return;
      }
      parkPlayer(room, player);
      broadcast(room);
    });

    // The host ends the whole session at any time (also mid-game): everyone is sent home and the room is deleted.
    on('endSession', () => {
      const { room, player } = ctx();
      if (!isHost(room, player)) fail('Only the host can end the session.');
      socket.data.roomId = null;
      socket.data.playerId = null;
      room.players.filter((p) => p.id !== player.id && p.connected && p.socketId).forEach((p) => {
        io.to(p.socketId).emit('sessionEnded', { message: 'The host ended the session.' });
      });
      deleteRoom(room);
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
