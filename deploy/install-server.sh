#!/bin/bash
# Nova SaaS — install/update on HestiaCP VPS (only restarts nova-* PM2 apps)
set -euo pipefail

APP_ROOT=/home/adminanmkavps/web/nova.anmka.com/public_html

echo "==> Nova install on $(hostname) at $APP_ROOT"

mkdir -p "$APP_ROOT/logs" "$APP_ROOT/backend/uploads/logos" "$APP_ROOT/backend/sessions/whatsapp" "$APP_ROOT/backend/logs"
chown -R adminanmkavps:adminanmkavps "$APP_ROOT" 2>/dev/null || true

cd "$APP_ROOT/backend"
if [ -f "$APP_ROOT/deploy/backend.env" ]; then
  cp "$APP_ROOT/deploy/backend.env" .env
fi
npm install --omit=dev
npx prisma generate
npx prisma db push --accept-data-loss 2>/dev/null || npx prisma migrate deploy 2>/dev/null || true

cd "$APP_ROOT/frontend"
cp "$APP_ROOT/deploy/frontend.env.production" .env.production
set -a
source "$APP_ROOT/deploy/frontend.env.production"
set +a
npm install
if [ ! -f .next/BUILD_ID ]; then
  npm run build
fi

if pm2 describe nova-backend >/dev/null 2>&1; then
  pm2 delete nova-backend nova-frontend 2>/dev/null || true
fi
pm2 start "$APP_ROOT/deploy/ecosystem.config.cjs"
pm2 save

nginx -t && systemctl reload nginx

echo "==> Health: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5060/health)"
echo "==> Frontend: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3025/)"
echo "==> Done."
