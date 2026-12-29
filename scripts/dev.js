'use strict';

const { spawn } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const children = [];

function run(script, label) {
  const child = spawn(process.execPath, [path.join(root, script)], {
    cwd: root,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  child.stdout.on('data', (chunk) => process.stdout.write(`[${label}] ${chunk}`));
  child.stderr.on('data', (chunk) => process.stderr.write(`[${label}] ${chunk}`));
  child.on('exit', (code, signal) => {
    console.log(`[${label}] 退出 code=${code} signal=${signal || ''}`);
    if (code && code !== 0) {
      stop(code);
    }
  });
  return child;
}

function stop(code = 0) {
  for (const child of children) {
    if (!child.killed) {
      try {
        child.kill();
      } catch {
        // ignore
      }
    }
  }
  process.exit(code);
}

run('music-server.js', 'music');
const game = run('server.js', 'game');

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
