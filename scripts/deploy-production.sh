#!/usr/bin/env bash
# Smokly X — production deploy (run on the server after uploading code or from CI)
# Usage: chmod +x scripts/deploy-production.sh && ./scripts/deploy-production.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "==> Smokly X deploy from $ROOT"

if [[ ! -f .env ]]; then
  echo "ERROR: .env missing. Copy .env.example to .env and configure APP_KEY, DB_*, APP_URL, TRUSTED_PROXIES." >&2
  exit 1
fi

echo "==> Composer (no dev, optimized)"
composer install --no-dev --optimize-autoloader --no-interaction --prefer-dist

if command -v npm >/dev/null 2>&1; then
  echo "==> npm ci + build (Vite)"
  npm ci
  npm run build
else
  echo "WARN: npm not found — run on a machine with Node, then upload public/build, or install Node on the server."
fi

echo "==> Laravel optimize + migrations"
php artisan migrate --force --no-interaction
php artisan storage:link --force 2>/dev/null || true
php artisan optimize
php artisan view:cache

echo "==> Writable storage & cache (adjust user:group for your web server, e.g. www-data)"
mkdir -p storage/framework/{sessions,views,cache} storage/logs bootstrap/cache
chmod -R ug+rwx storage bootstrap/cache || true

echo "==> Done. Verify: php artisan about"
echo "    Health check: GET /up (see bootstrap/app.php withRouting health: '/up')"
echo "    Queue (if QUEUE_CONNECTION=database): run supervisor for 'php artisan queue:work --sleep=3 --tries=3'"
