# Ultimate Werewolf

Realtime werewolf board game: Next.js (pages) + Node.js custom server + Socket.IO. No accounts. State lives in server memory.

## Production

Vercel + separate game server: see **DEPLOY.md**. Single-host mode (below) serves pages and game from one Node process.

    # Option A: Node (build is already included in this zip)
    npm install --omit=dev
    npm start                        # PORT=8080 npm start to change the port

    # Option B: Docker
    docker compose up -d --build

    # Option C: pm2
    npm install --omit=dev && pm2 start ecosystem.config.js && pm2 save

Rebuild after changing code: `npm install && npm run build`. Health check: `GET /healthz`.
Run exactly one instance (rooms live in memory). Behind nginx/Caddy, WebSocket upgrades must be forwarded.
Requires Node 20.9+ (tested with Next 16 / React 19).

## Develop

    npm install
    npm run dev                      # http://localhost:3000
    # production
    npm run build && npm start       # PORT=8080 npm start to change the port

To put it online for anyone with the link, follow **DEPLOY.md** (website on Vercel + game server on Render/Railway/Fly.io, or everything on one Node host). On a local network, friends can join at `http://<your-LAN-IP>:3000`.

Run `npm run test:smoke` (with the server running) to play a scripted game end to end.

## Rules as implemented

- **Rooms**: the host creates a room and gets a 6-character code plus an invite link (`/room/CODE`). The Game Moderator can lock the room; while locked, nobody new can join by code or link. When the game starts, the code and link expire.
- **Game Moderator** (🎙️): the host starts as the moderator and can hand the role to any player in the lobby (the new moderator also gets the lock, remove and start controls). The moderator narrates and controls the game but does not play and does not count toward "maximum players". They see every role, a secret log of every night action, and a status board (soulmates, blessings, wounds...). They can skip a role call or phase and speak to everyone in the narrator chat. The sheet lists no exceptions to what the moderator may see, so there are none.
- **Roles**: imported from `Werewolf.xlsx` into `shared/roles.js` (17 roles, each with its point value = impact on the village). Villager, Werewolf and Seer are always on; every other role appears once. Werewolves = floor(players / 4), minimum 1. The create-room page shows the points total as a balance meter.
- **Night**: the moderator automatically calls roles in the sheet's order (Priest, Bodyguard, Werewolves, Witch, Seer, Spellcaster, Old Hag). Cupid (night 1 only, first) and Sorcerer (after the Seer) are not on the sheet's calling list but have night abilities, so they were slotted in. Only the called role can act, and each call lasts the "night time per role call" setting. Werewolves must all pick the same victim in time, otherwise nobody is attacked.
- **Day**: Daytime (who died) -> Discussion -> Voting -> Voting Result. Mayor counts as two votes; Prince survives the first banishment; Old Hag's target is away for the day (no chat, no voting, cannot be voted, safe from the Hunter); Spellcaster's target is silenced but can still vote.
- **Win**: the village wins when no Werewolf is left. The wolves win when Werewolves + Sorcerer are at least half of the living players. The Tanner wins in addition if he is killed.
- **Anonymous vote**: the Voting Result lists voters as `Player 1`, `Player 2`... in the order the first ballots were cast. Switch it off to show real names.
- Players can reconnect after a refresh (session kept in localStorage).

## Tests

    npm run test:rules        # deterministic check of every role's rule (no server needed)
    npm start                 # in another terminal, then:
    URL=http://localhost:3000 GAMES=4 npm run test:smoke   # bots play full games over sockets

## Project structure

    app/                     Routes only. Every page.js is one line that points to a screen
      page.js                  /               -> screens/NameScreen
      play/page.js             /play           -> screens/PlayScreen
      create/page.js           /create         -> screens/CreateRoomScreen
      room/[code]/page.js      /room/CODE      -> screens/RoomScreen
      layout.js, globals.css
    screens/                 One file per page, named after the screen (edit page logic here)
      NameScreen.js            enter display name (first page)
      PlayScreen.js            create room or enter room code
      CreateRoomScreen.js      host settings form
      RoomScreen.js            connects to the room, shows Lobby / Game / JoinCard
    components/
      common/                  Chat, PlayerList, Targets, Range, Switch, RolePicker, BalanceMeter
      lobby/Lobby.js           waiting room (code, invite link, lock, start)
      game/                    Game (layout) + NightPanel (player abilities), GmPanel (moderator),
                               VotingPanel, ResultPanel, HunterBox, EventList, phases
      room/JoinCard.js         join form for invite links
    lib/                     Browser helpers: socket.js, session.js (name + saved room), format.js
    shared/roles.js          Roles imported from Werewolf.xlsx + night CALL_ORDER (edit roles here)
    shared/deck.js           Builds the role deck and the balance score (server + UI)
    server/
      index.js                 single-host mode: Next.js + Socket.IO in one process
      game-server.js           game server only (use with the website on Vercel)
      game/
        constants.js           timers and player limits
        settings.js            validates create-room settings
        store.js               in-memory rooms and shared helpers
        view.js                what each player is allowed to see
        flow.js                night call sequence, night resolution, deaths, voting, win check
        actions.js             role abilities, votes, hunter shot, chat, moderator skip
        sockets.js             Socket.IO events and the phase timer loop
    scripts/rules-test.js    one check per role rule
    scripts/smoke-test.js    bots play full games over sockets

Where to change things: a rule or timer -> `server/game/`; a page layout -> `screens/`; a piece of UI shared between screens -> `components/`; a role's text -> `shared/roles.js`.
