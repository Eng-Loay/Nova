/**
 * Embedded MySQL + backend only (frontend runs separately).
 */
import { createDB } from 'mysql-memory-server';
import { execSync, spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.join(__dirname, '..');
const prismaCli = path.join(backendRoot, 'node_modules', 'prisma', 'build', 'index.js');
const seedScript = path.join(backendRoot, 'prisma', 'seed.js');

function freePort(port) {
  if (process.platform !== 'win32') return;

  try {
    const output = execSync(`netstat -ano | findstr :${port} | findstr LISTENING`, {
      encoding: 'utf8',
    });

    for (const line of output.split('\n')) {
      const pid = line.trim().split(/\s+/).pop();
      if (!pid || !/^\d+$/.test(pid)) continue;

      try {
        execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' });
        console.log(`Stopped process ${pid} that was using port ${port}`);
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* port already free */
  }
}

function assertPortAvailable(port) {
  return new Promise((resolve, reject) => {
    const tester = net.createServer();

    tester.once('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        reject(
          new Error(
            `Port ${port} is still in use after cleanup.\n` +
              `Run: netstat -ano | findstr :${port}\nThen: taskkill /PID <pid> /F`
          )
        );
        return;
      }
      reject(err);
    });

    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });

    tester.listen(Number(port), '127.0.0.1');
  });
}

function runNodeScript(scriptPath, args, env) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: backendRoot,
    env,
    stdio: 'inherit',
  });
}

function spawnDevServer(env) {
  if (process.platform === 'win32') {
    return spawn('cmd.exe', ['/d', '/s', '/c', 'npm run dev'], {
      cwd: backendRoot,
      env,
      stdio: 'inherit',
      windowsHide: true,
    });
  }

  return spawn('npm', ['run', 'dev'], {
    cwd: backendRoot,
    env,
    stdio: 'inherit',
    shell: false,
  });
}

console.log('\nEmbedded MySQL: starting (first run may download MySQL)...\n');

const dbInstance = await createDB({
  dbName: 'saas_chatbot',
  version: '8.0.x',
  logLevel: 'WARN',
});

const DATABASE_URL = `mysql://root:@127.0.0.1:${dbInstance.port}/${dbInstance.dbName}`;
const BACKEND_PORT = process.env.PORT || '5055';
const env = {
  ...process.env,
  DATABASE_URL,
  PORT: BACKEND_PORT,
  BACKEND_URL: `http://127.0.0.1:${BACKEND_PORT}`,
};

console.log(`MySQL ready on port ${dbInstance.port}`);

freePort(BACKEND_PORT);

try {
  await assertPortAvailable(BACKEND_PORT);
} catch (error) {
  console.error(`\n${error.message}\n`);
  try {
    await dbInstance.stop();
  } catch {
    /* ignore */
  }
  process.exit(1);
}

console.log('Running prisma db push...\n');

let push = runNodeScript(prismaCli, ['db', 'push'], env);
if (push.status !== 0) {
  console.log('\nRetrying prisma db push with --skip-generate...\n');
  push = runNodeScript(prismaCli, ['db', 'push', '--skip-generate'], env);
}

if (push.status !== 0) {
  console.error('\nprisma db push failed.\n');
  try {
    await dbInstance.stop();
  } catch {
    /* ignore */
  }
  process.exit(push.status ?? 1);
}

console.log('\nRunning db seed...\n');
runNodeScript(seedScript, [], env);

console.log(`\nBackend http://127.0.0.1:${BACKEND_PORT}\n`);

const backend = spawnDevServer(env);

const shutdown = async (reason) => {
  console.log(`\nStopping (${reason})...\n`);
  try {
    backend.kill('SIGTERM');
  } catch {
    /* ignore */
  }
  try {
    await dbInstance.stop();
  } catch {
    /* ignore mysql already stopped */
  }
  process.exit(0);
};

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

backend.on('exit', (code) => {
  if (code) void shutdown('backend exited');
});
