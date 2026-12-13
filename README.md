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

- **Rooms**: the host creates a room and gets a 6-character code plus an invite link (`/room/CODE`). The host can lock the room; while locked, nobody new can join by code or link. When the game starts, the code and link expire.
- **Roles**: Villager, Werewolf and Seer are always on. Optional: Doctor, Witch, Hunter (one each). Wolves = floor(players / 4), minimum 1.
- **Phases**: Nighttime → Daytime (who died) → Discussion → Voting → Voting Result → Nighttime… until the village or the wolves win.
- **Anonymous vote**: the Voting Result lists voters as `Player 1`, `Player 2`… in the order the first ballots were cast, so names are hidden. Switch it off to show real names.
- Players can reconnect after a refresh (session kept in localStorage).

## Layout

    server.js          Single-host mode: Next.js + Socket.IO in one process
    game-server.js     Game server only (use with the website on Vercel)
    lib/game.js        rooms, phases, roles, socket events (all game rules)
    lib/roles.js       role metadata shared by server and UI
    app/               home, create-room and room pages
    components/        Lobby, Game, Chat, PlayerList
