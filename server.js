// Custom Node server: Next.js for pages + Socket.IO for realtime game state.
if (process.argv.includes('--prod')) process.env.NODE_ENV = 'production';

const { createServer } = require('http');
const next = require('next');
const { Server } = require('socket.io');
const { attach } = require('./lib/game');

const dev = process.env.NODE_ENV !== 'production';
const port = parseInt(process.env.PORT || '3000', 10);
const hostname = process.env.HOST || '0.0.0.0';

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    if (req.url === '/healthz') { // for load balancers / Docker health checks
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end('{"status":"ok"}');
    }
    return handle(req, res);
  });
  const io = new Server(httpServer, {
    // Set CORS_ORIGIN (comma-separated) only if the pages are served from a different origin.
    cors: process.env.CORS_ORIGIN ? { origin: process.env.CORS_ORIGIN.split(',') } : undefined,
  });
  attach(io);

  httpServer.listen(port, hostname, () => {
    console.log(`> Ultimate Werewolf ready on http://${hostname}:${port} (${dev ? 'development' : 'production'})`);
  });

  const shutdown = (sig) => {
    console.log(`${sig} received, shutting down`);
    io.close(() => httpServer.close(() => process.exit(0)));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
});
