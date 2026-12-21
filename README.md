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
- Create the tables once by importing `server/db/schema.sql` in phpMyAdmin. Later changes to the tables are applied by the app itself when it starts (every file in `server/db/migrations/`, oldest first). If the database user may not change tables, run those files by hand.
- Open `<your address>/api/health` to check the result: it shows whether the database, the site files, the notification tables and push are working.
- If the host puts the app to sleep when nobody is visiting, reminders stop too. See "Keeping reminders running" below.

## Pages

| Address | What it is | Who can open it |
| --- | --- | --- |
| `/` | Landing page | Everyone |
| `/login`, `/register`, `/forgot-password` | Sign-in pages | Signed-out visitors |
| `/dashboard` | Today's count, gaps, tools, calendar | Signed-in users |
| `/history` | This week against last week, weekly and hourly charts, the craving journal | Signed-in users |
| `/leaderboard` | This week's ranking | Signed-in users |
| `/buddies` | Invite a friend by link; buddies see each other's streak and weekly total | Signed-in users |
| `/profile` | Name, e-mail, password, light or dark theme, data download (CSV), delete account | Signed-in users |
| `/notifications` | Notification center: history, unread, filters | Signed-in users |
| `/notifications/settings` | What to send, schedule, quiet hours, devices, install steps | Signed-in users |
| `/admin/users` | Manage users | Admins and super admins |
| `/super` | Platform totals, manage admins | Super admins |

## Optional features

All switched off until you add the keys to `server/.env`:

- **E-mail** — `MAIL_*` (SMTP). Used for password resets, a welcome message, and the notifications people switch on by e-mail (weekly report, daily reminders, limit alerts). Port 465 uses SSL. Without them nothing is e-mailed and the reset link is printed in the API's terminal. `/api/health` shows `mail: ok` when it is set.
- **Google sign-in** — `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and `APP_URL` set to the site's real address. In Google Cloud, the OAuth client's authorised redirect URI must be exactly `<APP_URL>/api/auth/google/callback`; anything else gives `redirect_uri_mismatch`. `/api/health` shows `google: ok` when it is ready.
- **Push notifications** — `VAPID_*`. Generate a pair with `npx web-push generate-vapid-keys` (run it in `server/`). Without them everything still works inside the app; nothing is pushed to devices.

## Notifications and the installable app

Smokly X is a website that can be installed (a PWA). There is no native Android or iOS app.

### What is sent

| Kind | When | Sent by |
| --- | --- | --- |
| Daily limit | At 75% and 90% of the limit, on reaching it, and on going over. Once each per day. | The API, when a cigarette is logged |
| Target gap | "Almost there" at 80% of the target (targets of 20 minutes or more) and "reached" at 100%. | Scheduler |
| Cooldown cut short | A note in the app when a cigarette is logged before the target gap. Not pushed. | The API |
| Morning, afternoon, evening | At the times the person chose, on their own clock. | Scheduler |
| Quit & delay | When a delay timer ends; a note after a won delay; a daily reminder of the person's reason for quitting. | Scheduler / the API |
| Weekly report | Monday morning: last week against the week before, days within the limit, money spent and saved. | Scheduler |

Every notification is stored first, with a key for the event it is about (for example `limit_reached:2026-12-18`). The database refuses a second row with the same key, so nothing is announced twice, even after a restart or with two copies of the app running. Quiet hours hold back the push but keep the entry in the notification center.

### Setting it up

1. In `server/`, run `npx web-push generate-vapid-keys` and put the two keys in `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. Set `VAPID_SUBJECT` to `mailto:` and a real address. The private key never leaves the server; keep the same pair for good, because changing it cuts off every device that has subscribed.
2. Serve the site over HTTPS (browsers only allow push and installing on HTTPS; `localhost` is the one exception).
3. Start the app. It adds the notification tables by itself. If your database user may not change tables, run `server/db/migrations/2026_12_18_notifications.sql` once by hand.

### Keeping reminders running

Reminders are sent by a job inside the API that checks once a minute. It needs the API to be running. Some hosts stop an app that has had no visitors for a while; reminders would stop with it. On such a host:

1. Set `CRON_SECRET` to a long random string (16 characters or more).
2. Add a cron job in the host's panel that runs every minute:
   `curl -s "https://your-site/api/cron/tick?key=YOUR_SECRET" > /dev/null`

The job and the cron call can both run; a database lock lets only one of them work at a time. If you run several copies of the app, leave `SCHEDULER_ENABLED=true` on one and set it to `false` on the others.

### Offline logging

A cigarette logged with no connection is kept on the device (IndexedDB) and sent later, oldest first. A pill at the bottom of the screen shows how many are waiting and when they have synced.

- Each tap gets an id on the device. The server ignores an id it has already saved, so an entry that is sent twice counts once.
- Each entry carries the time of the tap, so it lands at the right place in the day and the gaps around it are recalculated. Times in the future or more than 7 days old are replaced with the time of arrival.
- A pause (panic, focus, delay) does not block an entry that was already smoked while offline.
- An entry saved while a different account was signed in is refused, not added to the wrong account.
- Chrome and Edge send the queue in the background with Background Sync, even after the app is closed. Safari and Firefox do not have it: there the app sends the queue when it is next opened, when the connection returns, and every half minute while anything is waiting.

The app also opens with no connection: the service worker keeps the app's files, and the last dashboard is kept on the device.

### What each browser can do

| | Push | Install | Background Sync | Notes |
| --- | --- | --- | --- | --- |
| Chrome, Edge, Samsung Internet on Android | Yes | Yes | Yes | Push arrives with the browser closed. |
| Installed app on Android | Yes | — | Yes | Number badge on the icon where the launcher supports it. |
| Chrome, Edge on Windows, macOS, Linux | Yes | Yes | Yes | The browser must be running (in the background is enough). |
| Firefox on desktop | Yes | No | No | Queue is sent when the app is open. |
| Firefox on Android | Yes | Yes | No | |
| Safari on macOS 13 or newer | Yes | Yes (macOS 14: Add to Dock) | No | |
| Safari on iPhone and iPad, in the browser | **No** | Share, then Add to Home Screen | No | Apple gives web push only to apps on the Home Screen. The settings page shows the steps. |
| Installed app on iPhone and iPad, iOS 16.4 or newer | Yes | — | No | No vibration pattern, action buttons or small badge icon; the sound follows the phone's own settings. |
| In-app browsers (Instagram, Facebook and similar) | No | No | No | Open the site in the real browser. |

Where push is missing, the settings page says why and the notification center still collects everything while the app is open. The sound setting can make a push silent or drop the vibration; the actual sound is always the device's own.

### Testing

```bash
mysql -u root -e "CREATE DATABASE sx_test CHARACTER SET utf8mb4"
mysql -u root sx_test < server/db/schema.sql
DB_NAME=sx_test npm test --prefix server
```

The tests use a stand-in for the push services and refuse to run against a database whose name does not contain "test". They cover: no duplicates, preferences, quiet hours across time zones, several devices per person, one person never receiving another's, expired subscriptions being removed, retries, and the scheduler's timing.

On real devices, check these by hand (they need HTTPS, so use the live site):

1. Android Chrome: turn notifications on in settings, send a test, close the tab, log up to the limit from another device.
2. Android installed app: install from the browser menu, repeat step 1, check the notification opens the right page.
3. iPhone: Add to Home Screen, open from the Home Screen, turn notifications on, send a test, lock the phone.
4. Website closed: set the evening summary to two minutes from now and close every tab.
5. Offline: switch on airplane mode, log two cigarettes, switch it off, watch the pill go from "2 logs waiting" to "synced".
6. Permission denied: block notifications for the site and open settings; it should explain how to allow them.
7. Quiet hours: set them to include the current time and send yourself an alert by reaching the limit; it should appear in the notification center, marked "Held during quiet hours", with no push.

## Where things live

```
client/
  src/pages/            one file per page (Dashboard is split under pages/dashboard/)
  src/components/       top bar, bottom bar, dialogs, icons, charts
  src/lib/              API client, sign-in state, offline queue, push and install prompt
  src/styles/           the "Warm Calm" design system
  public/               icons, manifest, service worker, offline page, ambience music
server/
  src/routes/           auth, tracking, account, admin, notifications
  src/services/         the numbers: stats, gaps, streaks, XP, badges, plans
                        notify, push, alerts, scheduler: notifications
  src/migrate.js        brings an existing database up to date at start-up
  db/schema.sql         the tables
  db/migrations/        the same changes as plain SQL
  test/                 server tests
scripts/make-icons.py   makes the app icons from scripts/logo.png
```

## Good to know

- Sign-in is a signed cookie that JavaScript cannot read. Requests that change data must come from the site itself (the API checks a request header), which stops other websites from acting on a signed-in person's behalf.
- Days are counted in UTC, the same as the Laravel version. Reminder times and quiet hours follow each person's own time zone; the daily count and the limit alerts follow the UTC day the rest of the app uses.
- Never commit `server/.env`.
