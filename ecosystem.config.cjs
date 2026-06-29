// PM2 config for SaaS Chatbot on builder.anmka.com
// Ports: Backend 5051, Frontend 3080
module.exports = {
  apps: [
    {
      name: 'builder-chatbot-api',
      cwd: '/home/adminanmkavps/web/builder.anmka.com/public_html/saas-chatbot/backend',
      script: 'src/server.js',
      node_args: '--experimental-vm-modules',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '800M',
      env: { NODE_ENV: 'production' },
      error_file: '/home/adminanmkavps/web/builder.anmka.com/public_html/saas-chatbot/logs/api-error.log',
      out_file: '/home/adminanmkavps/web/builder.anmka.com/public_html/saas-chatbot/logs/api-out.log',
    },
    {
      name: 'builder-chatbot-web',
      cwd: '/home/adminanmkavps/web/builder.anmka.com/public_html/saas-chatbot/frontend',
      script: 'node_modules/next/dist/bin/next',
      args: 'start',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '800M',
      env: { NODE_ENV: 'production', PORT: '3080' },
      error_file: '/home/adminanmkavps/web/builder.anmka.com/public_html/saas-chatbot/logs/web-error.log',
      out_file: '/home/adminanmkavps/web/builder.anmka.com/public_html/saas-chatbot/logs/web-out.log',
    },
  ],
};
