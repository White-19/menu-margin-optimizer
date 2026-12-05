import { spawn } from 'node:child_process';

const server = spawn('node', ['--watch', 'server/index.js'], { stdio: 'inherit' });
const client = spawn('npm', ['--prefix', 'client', 'run', 'dev'], { stdio: 'inherit' });

function shutdown(signal) {
  server.kill(signal);
  client.kill(signal);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
