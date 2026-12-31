// Development: rebuilds the web pages and restarts the server when files change.
import { spawn } from 'node:child_process';

const run = (cmd, args) => spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
const web = run('node', ['scripts/build-web.mjs', '--watch']);
const api = run('npx', ['tsx', 'watch', 'server/index.ts']);
const stop = () => { web.kill(); api.kill(); process.exit(); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
