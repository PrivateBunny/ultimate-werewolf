# Deploy: website on Vercel + game server elsewhere

Vercel runs short-lived serverless functions, so it cannot hold the live WebSocket connections and in-memory rooms this game needs. The project is therefore split in two:

- **Website** (Next.js pages) on Vercel.
- **Game server** (`server/game-server.js`, Socket.IO) on a host that keeps a Node process running: Render, Railway, Fly.io or a VPS.

Players open the Vercel link; their browser connects to the game server. Invite links point at your Vercel domain.

## Step 1: deploy the game server (Render example)

1. Push this project to a GitHub repository (`.gitignore` is included).
2. On https://render.com: New > Web Service, pick the repository.
   - Build Command: `npm install`
   - Start Command: `npm run start:game`
   - Health Check Path: `/healthz`
   - Environment: `NODE_VERSION=22`
   (`render.yaml` contains the same settings: New > Blueprint.)
3. Deploy and copy the service URL, for example `https://werewolf-game-server.onrender.com`.

## Step 2: deploy the website on Vercel

1. On https://vercel.com: Add New > Project, import the same repository (framework: Next.js, nothing else to change).
2. Add an environment variable before deploying:

       NEXT_PUBLIC_SOCKET_URL = https://werewolf-game-server.onrender.com

   Use the https URL from step 1, with no trailing slash.
3. Deploy. Copy your site address, for example `https://ultimate-werewolf.vercel.app` (or add your own domain under Settings > Domains).

## Step 3: allow the website to talk to the game server

In Render, add the environment variable `CORS_ORIGIN` to the game server and redeploy:

    CORS_ORIGIN = https://ultimate-werewolf.vercel.app,https://*.vercel.app

List every address players use (custom domain included). `*` works as a wildcard, so `https://*.vercel.app` also covers Vercel preview deployments.

## Checks

- `https://<game-server>/healthz` shows `{"status":"ok"}`.
- Open the Vercel site, create a room, open the invite link on a phone and join.
- If a room page says "Can't reach the game server": `NEXT_PUBLIC_SOCKET_URL` is missing or wrong, or `CORS_ORIGIN` does not include the site address. `NEXT_PUBLIC_` variables are baked in at build time, so redeploy the site on Vercel after changing it.

## Limits

- Run exactly one game-server instance: rooms live in its memory. A restart or redeploy ends games in progress.
- Free plans may sleep when idle; the first connection after a pause can take a while. Use an always-on plan for regular play.
- Prefer a single host for everything? Run `npm run build && npm start` on any Node host (see README); that serves pages and game together.

## Images not loading after deploy

Images live in `public/imgs/` and are served from `/imgs/...`. If you deploy with the Dockerfile, the final image must
copy `public/` (the Dockerfile does: `COPY --from=build /app/public ./public`). Open
`https://YOUR-SITE/imgs/bg-nighttime.webp` in a browser: you should see the picture, not a 404. If your website runs on
Vercel and only the game server is on Render, the images come from Vercel, so make sure `public/` is committed to git.
