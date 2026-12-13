// pm2 start ecosystem.config.js   (one instance only: rooms live in memory)
module.exports = {
  apps: [{
    name: 'werewolf', script: 'server/index.js', args: '--prod', instances: 1, exec_mode: 'fork',
    env: { NODE_ENV: 'production', PORT: 3000 }, max_memory_restart: '500M',
  }],
};
