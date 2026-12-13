# Put the game online

Goal: anyone with the link (for example https://werewolf.yourdomain.com or https://ultimate-werewolf.onrender.com) can open it, host a room and share the invite link.

The app is one Node process (pages + Socket.IO). It needs a host that keeps a Node process running and allows WebSockets. Vercel and Netlify do not work.

## Option 1: Render (easiest, no server to manage)

1. Create a GitHub repository and push this project (without `node_modules`; `.gitignore` is included).
2. On https://render.com choose New > Web Service (or New > Blueprint to use `render.yaml`) and select the repository.
3. Settings: Runtime Node, Build Command `npm install && npm run build`, Start Command `npm start`, Health Check Path `/healthz`, environment variable `NODE_VERSION=22`.
4. Deploy. Render gives you a public https URL. Add your own domain under Settings > Custom Domains.

Railway works the same way (deploy from GitHub; build `npm run build`, start `npm start`). Fly.io can use the included `Dockerfile` (`fly launch`).

Free tiers can put the app to sleep when idle, and a restart wipes games in progress because rooms are kept in memory. Use an always-on paid plan for regular play.

## Option 2: Your own VPS with a domain (Ubuntu)

1. Rent a small VPS and point a DNS A record (for example `werewolf.yourdomain.com`) to its IP address.
2. On the server install Node 22 (or Docker), then upload and unzip the project.
3. Start the app:

       npm install --omit=dev
       npm install -g pm2
       pm2 start ecosystem.config.js && pm2 save && pm2 startup

   Or with Docker: `docker compose up -d --build`.
4. Install Caddy (https://caddyserver.com/docs/install), put your domain in `Caddyfile`, copy it to `/etc/caddy/Caddyfile`, then `sudo systemctl reload caddy`. HTTPS is set up automatically.
5. Open ports 80 and 443 in the firewall (`sudo ufw allow 80,443/tcp`).

## Checks after deploying

- `https://your-domain/healthz` shows `{"status":"ok"}`.
- Create a room, open the invite link in another browser or on a phone, and join.
- If the page loads but joining never works, the proxy is blocking WebSockets: forward the `Upgrade` header (nginx) or use Caddy.

## Rules to keep

- Run exactly one instance. Rooms are stored in memory, so several instances would split players across servers.
- Serve the pages and the socket from the same domain (the default). Only set `CORS_ORIGIN` if you split them.
