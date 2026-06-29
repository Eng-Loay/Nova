#!/bin/bash
# متابعة لوج رسائل الواتساب فقط
# Usage: ./scripts/tail-whatsapp-logs.sh   أو   bash scripts/tail-whatsapp-logs.sh

cd "$(dirname "$0")/.."
LOG_DIR="./logs"

# إذا كان التشغيل عبر PM2، اللوج يظهر في backend-out.log
if [ -f "$LOG_DIR/backend-out.log" ]; then
  echo "=== متابعة لوج الواتساب (PM2 backend-out) - اضغط Ctrl+C للإيقاف ==="
  tail -f "$LOG_DIR/backend-out.log" | grep --line-buffered "\[WhatsApp MSG\]"
else
  echo "=== متابعة لوج الواتساب (combined.log) - اضغط Ctrl+C للإيقاف ==="
  tail -f "$LOG_DIR/combined.log" | grep --line-buffered "\[WhatsApp MSG\]"
fi
