#!/usr/bin/env bash
set -euo pipefail

HOMEDROID_HOST="${HOMEDROID_HOST:-192.168.4.21}"
HOMEDROID_PORT="${HOMEDROID_PORT:-8022}"
HOMEDROID_KEY="${HOMEDROID_KEY:-$HOME/.ssh/homedroid_ed25519}"
SSH_CMD="ssh -i $HOMEDROID_KEY -p $HOMEDROID_PORT -o BatchMode=yes $HOMEDROID_HOST"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "==> Building NestJS backend..."
(cd "$ROOT_DIR/backend" && npm run build)

echo "==> Building React web frontend..."
(cd "$ROOT_DIR/web" && npm run build)

echo "==> Uploading web static build to Homedroid..."
$SSH_CMD "mkdir -p /data/user/0/dev.homedroid/files/home/www-rodriguez-group"
tar -C "$ROOT_DIR/web/dist" -czf - . | $SSH_CMD "tar -C /data/user/0/dev.homedroid/files/home/www-rodriguez-group -xzf -"

echo "==> Uploading NestJS backend to Homedroid Alpine (/srv/rodriguez-group)..."
$SSH_CMD "mkdir -p /data/user/0/dev.homedroid/files/alpine/srv/rodriguez-group /data/user/0/dev.homedroid/files/db"
tar -C "$ROOT_DIR/backend" --exclude='node_modules' --exclude='data' -czf - package.json package-lock.json dist | $SSH_CMD "tar -C /data/user/0/dev.homedroid/files/alpine/srv/rodriguez-group -xzf -"

echo "==> Installing production dependencies on Homedroid Alpine..."
$SSH_CMD '
. /data/user/0/dev.homedroid/files/etc/mkshrc
alpine -c "cd /srv/rodriguez-group && npm ci --omit=dev"
'

echo "==> Restarting Rodriguez Group NestJS API on Homedroid (port 8001)..."
$SSH_CMD '
pkill -f "rodriguez-group/dist/main.js" 2>/dev/null || true
sleep 1
nohup /bin/sh -c ". /data/user/0/dev.homedroid/files/etc/mkshrc && alpine -c \"cd /srv/rodriguez-group && PORT=8001 HOST=127.0.0.1 SQLITE_DB_PATH=/mnt/db/rodriguez_group.sqlite node /srv/rodriguez-group/dist/main.js\"" > /data/user/0/dev.homedroid/files/logs/rodriguez-group-api.log 2>&1 </dev/null &
sleep 2
cat /data/user/0/dev.homedroid/files/logs/rodriguez-group-api.log
'

echo "==> Deployment complete!"
