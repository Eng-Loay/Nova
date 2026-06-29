/**
 * Starts embedded MySQL (mysql-memory-server), prisma db push, optional seed,
 * then backend + frontend. Ctrl+C stops everything.
 */
import { createDB } from 'mysql-memory-server';
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.join(__dirname, '..');
const frontendRoot = path.join(backendRoot, '..', 'frontend');

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const children = [];
let shuttingDown = false;
let dbInstance = null;

async function shutdown(reason) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\nStopping (${reason})...\n`);
  for (const c of children) {
    try {
      c.kill('SIGTERM');
    } catch {
      /* ignore */
    }
  }
  if (dbInstance) {
    try {
      await dbInstance.stop();
    } catch {
      /* ignore */
    }
  }
  process.exit(0);
}

async function main() {
  console.log(
    '\nEmbedded MySQL: starting (first run may download MySQL; can take several minutes)...\n'
  );

  dbInstance = await createDB({
    dbName: 'saas_chatbot',
    version: '8.0.x',
    logLevel: 'WARN',
  });

  const DATABASE_URL = `mysql://root:@127.0.0.1:${dbInstance.port}/${dbInstance.dbName}`;
  // macOS often uses port 5000 for AirPlay Receiver — avoid clash
  const BACKEND_PORT = process.env.PORT || '5055';
  const env = {
    ...process.env,
    DATABASE_URL,
    PORT: BACKEND_PORT,
    BACKEND_URL: `http://127.0.0.1:${BACKEND_PORT}`,
  };

  console.log(`\nMySQL ready — DATABASE_URL port ${dbInstance.port}\n`);

  console.log('prisma db push...\n');
  const push = spawnSync(npmCmd, ['run', 'db:push'], {
    cwd: backendRoot,
    env,
    stdio: 'inherit',
  });
  if (push.status !== 0) {
    await dbInstance.stop();
    process.exit(push.status ?? 1);
  }

  console.log('\ndb:seed...\n');
  spawnSync(npmCmd, ['run', 'db:seed'], {
    cwd: backendRoot,
    env,
    stdio: 'inherit',
  });

  console.log(
    `\nBackend http://127.0.0.1:${BACKEND_PORT} | Frontend http://localhost:3000/saas-chatbot\n`
  );

  const backend = spawn(npmCmd, ['run', 'dev'], {
    cwd: backendRoot,
    env,
    stdio: 'inherit',
  });
  children.push(backend);

  const frontendEnv = {
    ...process.env,
    NEXT_PUBLIC_API_URL: `http://127.0.0.1:${BACKEND_PORT}`,
    NEXT_PUBLIC_SITE_URL:
      process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000/saas-chatbot',
  };

  const frontend = spawn(npmCmd, ['run', 'dev'], {
    cwd: frontendRoot,
    env: frontendEnv,
    stdio: 'inherit',
  });
  children.push(frontend);

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  backend.on('exit', (code) => {
    if (code && !shuttingDown) void shutdown('backend exited');
  });
  frontend.on('exit', (code) => {
    if (code && !shuttingDown) void shutdown('frontend exited');
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
