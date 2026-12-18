# Deploy Smokly X on Hostinger

Laravel’s **web root must be the `public` folder**, not the project root. If that is wrong, you get **403** or a white page.

## 1. Requirements

- **PHP 8.3+** (hPanel → *Advanced* → *PHP Configuration*).
- Extensions: **mbstring**, **openssl**, **pdo** (pdo_mysql or pdo_sqlite), **tokenizer**, **xml**, **ctype**, **json**, **fileinfo**, **curl**, **intl** (recommended).
- **Composer** on the server (SSH) or run Composer on your PC and upload `vendor/`.

## 2. Upload the project

Upload the whole project **except** (saves space; reinstall on server):

- `node_modules/`
- `.git/` (optional)

**Must include:**

- `app/`, `bootstrap/`, `config/`, `database/`, `public/`, `resources/`, `routes/`, `storage/`, `vendor/`, `artisan`, `composer.json`, `composer.lock`

**Before zip/upload, on your machine:**

```bash
npm run build
composer install --no-dev --optimize-autoloader
```

That fills `public/build/` (Vite) and a lean `vendor/` for production.

**Mind reset MP3s:** keep `public/music/*.mp3` on the server (not removed by `npm run build`).

## 3. Document root (critical)

Point the domain to Laravel **`public`**:

- **hPanel → Domains → your domain → Document Root**  
  Set to something like: `public_html/your-app/public`  
  (exact path depends on where you uploaded the project.)

Alternatively: put only the **contents** of `public/` into `public_html` and adjust `index.php` paths (not recommended; pointing the vhost to `public` is cleaner).

## 4. `.env` on the server

Copy `.env.example` → `.env`, then set at least:

```env
APP_NAME="Smokly X"
APP_ENV=production
APP_KEY=base64:...        # php artisan key:generate
APP_DEBUG=false
APP_URL=https://your-domain.com

TRUSTED_PROXIES=*

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=...
DB_USERNAME=...
DB_PASSWORD=...

SESSION_DRIVER=database
CACHE_STORE=database
QUEUE_CONNECTION=database
```

Create a **MySQL database** in hPanel and put credentials in `.env`.  
If you stay on **SQLite**, set `DB_DATABASE` to the **absolute** path of `database/database.sqlite` and ensure that file is **writable**.

Fill **VAPID_*** for web push, **GOOGLE_*** for login, and **MAIL_*** for mail.

## 5. SSH commands (after upload)

From the project root (where `artisan` lives):

```bash
php artisan storage:link
php artisan migrate --force
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

If something fails, clear caches:

```bash
php artisan optimize:clear
```

## 6. Permissions

Make these writable by the web server user:

- `storage/`
- `bootstrap/cache/`

Often:

```bash
chmod -R ug+rwx storage bootstrap/cache
```

(Exact user/group depends on Hostinger; their docs may suggest `775`.)

## 7. HTTPS and Hostinger proxy

Use **`APP_URL=https://...`** with **no trailing slash**.

Uncomment / set:

```env
TRUSTED_PROXIES=*
```

so Laravel trusts `X-Forwarded-*` headers when Hostinger terminates SSL.

## 8. Cron (scheduler + optional queue)

**hPanel → Cron Jobs**, every minute:

```bash
cd /home/USERNAME/domains/your-domain.com/public_html/PATH_TO_PROJECT && php artisan schedule:run >> /dev/null 2>&1
```

If you rely on the **database queue**, add a worker (SSH screen/supervisor) or a second cron every minute:

```bash
php artisan queue:work database --stop-when-empty
```

For the smallest setup you can set `QUEUE_CONNECTION=sync` in `.env` (no background worker; OK for light traffic).

## 9. Smoke tests

- Open `https://your-domain.com/up` — should return **OK**.
- Register / login, dashboard, static URL: `https://your-domain.com/music/` (MP3 filenames).

## 10. After each deploy

```bash
composer install --no-dev --optimize-autoloader
npm ci && npm run build   # if you rebuild assets on the server
php artisan migrate --force
php artisan optimize
```

---

**Local development after a production build:** run `composer install` (with dev) again so PHPUnit, Pint, etc. are present.
