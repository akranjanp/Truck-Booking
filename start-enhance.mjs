import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.join(__dirname, 'backend');
const frontendDir = path.join(__dirname, 'frontend');
const buildOnly = process.argv.includes('--build-only');

const FRONTEND_PORT = Number(process.env.PORT || 3000);
const BACKEND_PORT = Number(process.env.BACKEND_PORT || 5000);
const INTERNAL_API_URL = `http://127.0.0.1:${BACKEND_PORT}/api/v1`;

// Store SQLite DB & uploads outside deploys/current so GitHub auto-deploys never wipe data!
const persistentDataDir = process.env.DATA_DIR || path.join(os.homedir(), 'truckbharat-data');
const sqlitePath = process.env.SQLITE_PATH || path.join(persistentDataDir, 'truckbharat.sqlite');
const dbClient = process.env.DB_CLIENT || (process.env.DATABASE_URL?.startsWith('postgres') ? 'pg' : 'sqlite');

function log(msg) {
  console.log(`[TruckBharat] ${msg}`);
}

function resolveNpm() {
  const sibling = path.join(path.dirname(process.execPath), process.platform === 'win32' ? 'npm.cmd' : 'npm');
  return fs.existsSync(sibling) ? sibling : 'npm';
}

function runCmd(cmd, args, cwd, extraEnv = {}) {
  const actualCmd = cmd === 'npm' ? resolveNpm() : cmd;
  log(`Running "${cmd} ${args.join(' ')}" in ${path.basename(cwd)}...`);
  const res = spawnSync(actualCmd, args, {
    cwd,
    stdio: 'inherit',
    env: {
      ...process.env,
      PATH: `${path.dirname(process.execPath)}:${process.env.PATH || ''}`,
      ...extraEnv,
    },
  });
  if (res.status !== 0) {
    throw new Error(
      `Command failed (status=${res.status}, signal=${res.signal || 'none'}, error=${res.error?.message || 'none'}): ${cmd} ${args.join(' ')} in ${cwd}`
    );
  }
}

function ensureBuilt() {
  fs.mkdirSync(persistentDataDir, { recursive: true });

  // 1. Backend install & build
  if (!fs.existsSync(path.join(backendDir, 'node_modules'))) {
    runCmd('npm', ['install', '--no-audit', '--no-fund'], backendDir);
  }
  if (!fs.existsSync(path.join(backendDir, 'dist', 'server.js'))) {
    runCmd('npm', ['run', 'build'], backendDir);
  }

  // 2. Frontend install & build
  if (!fs.existsSync(path.join(frontendDir, 'node_modules'))) {
    runCmd('npm', ['install', '--no-audit', '--no-fund'], frontendDir);
  }
  const standaloneServer = path.join(frontendDir, '.next', 'standalone', 'server.js');
  if (!fs.existsSync(standaloneServer)) {
    runCmd('npm', ['run', 'build'], frontendDir, {
      NEXT_TELEMETRY_DISABLED: '1',
      NODE_OPTIONS: process.env.NODE_OPTIONS || '--max-old-space-size=768',
      NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || '/api/v1',
      NEXT_PUBLIC_SOCKET_URL: process.env.NEXT_PUBLIC_SOCKET_URL || '',
      INTERNAL_API_URL,
    });
    log('Frontend production build finished!');
  }

  // Copy static assets into standalone bundle (required by Next.js output: 'standalone')
  const standaloneDir = path.join(frontendDir, '.next', 'standalone');
  const staticSrc = path.join(frontendDir, '.next', 'static');
  const staticDest = path.join(standaloneDir, '.next', 'static');
  const publicSrc = path.join(frontendDir, 'public');
  const publicDest = path.join(standaloneDir, 'public');

  if (fs.existsSync(staticSrc) && !fs.existsSync(staticDest)) {
    fs.cpSync(staticSrc, staticDest, { recursive: true });
  }
  if (fs.existsSync(publicSrc) && !fs.existsSync(publicDest)) {
    fs.cpSync(publicSrc, publicDest, { recursive: true });
  }
}

async function waitForHealth(url, timeoutMs = 40000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // still booting
    }
    await new Promise((r) => setTimeout(r, 700));
  }
  throw new Error(`Backend healthcheck timed out at ${url}`);
}

async function main() {
  log(`Node ${process.version} | DB_CLIENT=${dbClient} | DataDir=${persistentDataDir}`);
  ensureBuilt();

  if (buildOnly) {
    log('Build complete (--build-only).');
    return;
  }

  const children = [];
  let shuttingDown = false;

  const shutdown = (code = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    log('Shutting down backend & frontend...');
    for (const child of children) {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
    setTimeout(() => process.exit(code), 800);
  };

  process.on('SIGTERM', () => shutdown(0));
  process.on('SIGINT', () => shutdown(0));

  // Start Backend API + Socket.IO on 127.0.0.1:5000
  log(`Starting Backend API on port ${BACKEND_PORT}...`);
  const backend = spawn(process.execPath, ['dist/server.js'], {
    cwd: backendDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: process.env.NODE_ENV || 'production',
      PORT: String(BACKEND_PORT),
      DB_CLIENT: dbClient,
      SQLITE_PATH: sqlitePath,
      DEMO_OTP_ENABLED: process.env.DEMO_OTP_ENABLED || 'true',
      JWT_SECRET: process.env.JWT_SECRET || 'truckbharat_enhance_change_this_secret_key_2026',
    },
  });
  children.push(backend);
  backend.on('exit', (code) => {
    if (!shuttingDown) {
      log(`Backend exited unexpectedly with code ${code}`);
      shutdown(code || 1);
    }
  });

  await waitForHealth(`http://127.0.0.1:${BACKEND_PORT}/api/v1/health`);
  log('Backend API is healthy!');

  // Start Frontend Next.js standalone server on 0.0.0.0:3000
  log(`Starting Frontend Web App on http://0.0.0.0:${FRONTEND_PORT}...`);
  const standaloneServer = path.join(frontendDir, '.next', 'standalone', 'server.js');
  const frontend = spawn(process.execPath, [standaloneServer], {
    cwd: path.join(frontendDir, '.next', 'standalone'),
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(FRONTEND_PORT),
      HOSTNAME: '0.0.0.0',
      INTERNAL_API_URL,
      NEXT_TELEMETRY_DISABLED: '1',
    },
  });
  children.push(frontend);
  frontend.on('exit', (code) => {
    if (!shuttingDown) {
      log(`Frontend exited unexpectedly with code ${code}`);
      shutdown(code || 1);
    }
  });
}

main().catch((err) => {
  console.error('[TruckBharat FATAL]', err);
  process.exit(1);
});
