// PM2 config for Nova on nova.anmka.com — ports 5060 (API) / 3025 (web)
const APP_ROOT = '/home/adminanmkavps/web/nova.anmka.com/public_html';

module.exports = {
  apps: [
    {
      name: 'nova-backend',
      cwd: `${APP_ROOT}/backend`,
      script: 'src/server.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: 5060,
      },
      max_memory_restart: '800M',
      error_file: `${APP_ROOT}/logs/backend-error.log`,
      out_file: `${APP_ROOT}/logs/backend-out.log`,
    },
    {
      name: 'nova-frontend',
      cwd: `${APP_ROOT}/frontend`,
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3025',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: 3025,
      },
      max_memory_restart: '600M',
      error_file: `${APP_ROOT}/logs/frontend-error.log`,
      out_file: `${APP_ROOT}/logs/frontend-out.log`,
    },
  ],
};
