// Standalone realtime game server (no Next.js). Use this when the website is hosted on Vercel.
// Required env: CORS_ORIGIN = allowed website origins, comma-separated. Supports * wildcards,
// e.g. https://werewolf.vercel.app,https://*.vercel.app
const { createServer } = require('http');
const { Server } = require('socket.io');
const { attach } = require('./lib/game');

const port = parseInt(process.env.PORT || '4000', 10);
const hostname = process.env.HOST || '0.0.0.0';

const patterns = (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean)
  .map((p) => new RegExp('^' + p.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$'));
if (!patterns.length) console.warn('! CORS_ORIGIN is not set: browsers on other domains (e.g. Vercel) will be blocked.');
const allowed = (origin) => !origin || patterns.some((re) => re.test(origin));

const httpServer = createServer((req, res) => {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end('{"status":"ok"}');
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Ultimate Werewolf game server\n');
});

const io = new Server(httpServer, {
  cors: { origin: (origin, cb) => cb(null, allowed(origin)), methods: ['GET', 'POST'] },
});
attach(io);

httpServer.listen(port, hostname, () => console.log(`> Game server on http://${hostname}:${port}`));

const shutdown = (sig) => {
  console.log(`${sig} received, shutting down`);
  io.close(() => httpServer.close(() => process.exit(0)));
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
