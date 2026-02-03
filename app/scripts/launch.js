// Launch script that removes ELECTRON_RUN_AS_NODE before starting electron-vite
// This is needed because Claude Code sets this env var, which breaks Electron apps

delete process.env.ELECTRON_RUN_AS_NODE;

const { spawn } = require('child_process');
const path = require('path');

const args = process.argv.slice(2);
const command = args[0] || 'dev';

// Use npx to run electron-vite to avoid path space issues
const child = spawn('npx', ['electron-vite', command], {
  stdio: 'inherit',
  shell: true,
  cwd: path.join(__dirname, '..'),
  env: process.env
});

child.on('exit', (code) => {
  process.exit(code);
});
