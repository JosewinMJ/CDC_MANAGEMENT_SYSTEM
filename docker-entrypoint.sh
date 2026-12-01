#!/bin/sh
set -e

cd /var/www/html

# Auto-detect MySQL (DB_HOST / MYSQLHOST / DB_URL) or fall back to SQLite when no external DB is configured yet
if [ -n "${DB_URL}" ] || [ -n "${DATABASE_URL}" ]; then
  export DB_URL="${DB_URL:-${DATABASE_URL}}"
  export DB_CONNECTION="${DB_CONNECTION:-mysql}"
elif [ -n "${DB_HOST}" ] || [ -n "${MYSQLHOST}" ]; then
  export DB_CONNECTION="${DB_CONNECTION:-mysql}"
  export DB_HOST="${DB_HOST:-${MYSQLHOST}}"
  export DB_PORT="${DB_PORT:-${MYSQLPORT:-3306}}"
  export DB_DATABASE="${DB_DATABASE:-${MYSQLDATABASE:-cdc_industrial}}"
  export DB_USERNAME="${DB_USERNAME:-${MYSQLUSER:-root}}"
  export DB_PASSWORD="${DB_PASSWORD:-${MYSQLPASSWORD:-}}"
else
  echo "Notice: No external MySQL DB_HOST/MYSQLHOST configured. Starting with container SQLite database."
  export DB_CONNECTION="sqlite"
  export DB_DATABASE="/var/www/html/database/database.sqlite"
  touch "${DB_DATABASE}"
fi

export SESSION_DRIVER="${SESSION_DRIVER:-file}"
export CACHE_STORE="${CACHE_STORE:-file}"

if [ -z "${APP_KEY}" ]; then
  export APP_KEY="base64:$(php -r 'echo base64_encode(random_bytes(32));')"
fi

# Configure Apache to listen on platform $PORT (default 8000)
LISTEN_PORT="${PORT:-8000}"
sed -i "s/Listen 80/Listen ${LISTEN_PORT}/g" /etc/apache2/ports.conf
sed -i "s/:80>/:${LISTEN_PORT}>/g" /etc/apache2/sites-available/000-default.conf

mkdir -p storage/framework/sessions storage/framework/views storage/framework/cache storage/logs bootstrap/cache
chown -R www-data:www-data storage bootstrap/cache database

php artisan storage:link >/dev/null 2>&1 || true
php artisan migrate --force

# Seed initial institutional data once when the database is empty
USER_COUNT=$(php -r 'require "vendor/autoload.php"; $app=require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo \App\Models\User::count();' 2>/dev/null || echo "0")
if [ "${USER_COUNT}" = "0" ]; then
  php artisan db:seed --force
fi

php artisan config:cache
php artisan route:cache

# Run Laravel scheduler (including nightly DSA sync at 23:00 IST) in background
php artisan schedule:work >/dev/null 2>&1 &

exec apache2-foreground
