# Smokly X

A quiet counter for people who want to smoke less: log each cigarette in a tap, watch the gaps grow, and cut down at your own pace.

- **Front end:** React 19, Vite, React Router, Tailwind CSS (`client/`)
- **API:** Node.js, Express 5 (`server/`)
- **Database:** MySQL / MariaDB

There is no PHP or Laravel in this project. It uses the same database tables as the earlier Laravel version, so existing accounts and history keep working.

## What you need

- Node.js 20 or newer
- MySQL or MariaDB (XAMPP's is fine)

## First-time setup

```bash
npm install                        # installs server and client packages
cp server/.env.example server/.env # then open server/.env and fill it in
```

In `server/.env`:

1. Set `JWT_SECRET` to a long random string:
   `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
2. Set the `DB_*` values for your database.

**Database.** If you already have the database from the Laravel version (`cigragrate_db`), point `DB_NAME` at it and you are done. For a new, empty database, create it and load the tables:

```bash
mysql -u root -e "CREATE DATABASE smoklyx CHARACTER SET utf8mb4"
mysql -u root smoklyx < server/db/schema.sql
```

## Running it while developing

Two terminals:

```bash
npm run dev:server   # API on http://localhost:5050
npm run dev:client   # site on http://localhost:5174
```

Open http://localhost:5174. The site forwards `/api` calls to the API for you.

## Running it for real

```bash
npm run build        # builds the site into client/dist
npm run start        # the API also serves the built site
```

Then open http://localhost:5050 (or whatever `PORT` you set). In production set `NODE_ENV=production` and `APP_URL` to the public address, and serve it over HTTPS — the sign-in cookie is only sent over HTTPS in production, and installing the app and notifications need HTTPS too.

### On a Node.js host (Hostinger and similar)

- Node version: 22
- Install: `npm install` · Build: `npm run build` · Start: `npm start` (entry file `index.js`)
- Set the variables from `server/.env.example` in the host's environment settings instead of a file. The host supplies `PORT` itself.
- Create the tables once by importing `server/db/schema.sql` in phpMyAdmin.

## Pages

| Address | What it is | Who can open it |
| --- | --- | --- |
| `/` | Landing page | Everyone |
| `/login`, `/register`, `/forgot-password` | Sign-in pages | Signed-out visitors |
| `/dashboard` | Today's count, gaps, tools, calendar | Signed-in users |
| `/history` | Weekly and hourly charts | Signed-in users |
| `/leaderboard` | This week's ranking | Signed-in users |
| `/profile` | Name, e-mail, password, delete account | Signed-in users |
| `/admin/users` | Manage users | Admins and super admins |
| `/super` | Platform totals, manage admins | Super admins |

## Optional features

All switched off until you add the keys to `server/.env`:

- **Password-reset e-mails** — `MAIL_*`. Without them the reset link is printed in the API's terminal.
- **Google sign-in** — `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Redirect address: `<APP_URL>/api/auth/google/callback`.
- **Push notifications** — `VAPID_*`. Generate a pair with `npx web-push generate-vapid-keys`.

## Where things live

```
client/
  src/pages/            one file per page (Dashboard is split under pages/dashboard/)
  src/components/       top bar, bottom bar, dialogs, icons, charts
  src/lib/              API client, sign-in state, offline queue and install prompt
  src/styles/           the "Warm Calm" design system
  public/               icons, manifest, service worker, ambience music
server/
  src/routes/           auth, tracking, account, admin
  src/services/         the numbers: stats, gaps, streaks, XP, badges, plans
  db/schema.sql         the tables
```

## Good to know

- Sign-in is a signed cookie that JavaScript cannot read. Requests that change data must come from the site itself (the API checks a request header), which stops other websites from acting on a signed-in person's behalf.
- Days are counted in UTC, the same as the Laravel version.
- Never commit `server/.env`.
