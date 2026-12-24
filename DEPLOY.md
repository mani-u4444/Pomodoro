# Cadence — Google Sheets is the backend

Cadence writes every interval, task, combination and profile setting into **your own Google Sheet** through a small
Apps Script web app. There is no database service, no API key and **nothing to configure in the deployment's
environment variables** — the sheet URL and secret live in the app (Settings → Google Sheets backend), saved to your
browser and to your profile, so you can change them any time without redeploying.

## 1. Connect your sheet (2 minutes, one time)

1. Open (or create) a Google Sheet → **Extensions → Apps Script**.
2. **Settings → Google Sheets backend → Copy code** (or *Download Code.gs*) and paste it into the editor.
3. Replace `CHANGE_ME_TO_ANY_LONG_STRING` in `var SECRET` with any long phrase; put the same phrase in the Secret
   field in Settings.
4. Save, then run **`setup_`** once and authorise — it creates the tabs (it also self-heals them on later writes).
5. **Deploy → New deployment → Web app**, _Execute as: Me_, _Who has access: Anyone_. Copy the URL ending in `/exec`.
6. Paste that URL + secret into Settings and press **Test connection** → then **Push all**.

That is the whole setup. From here the app syncs on its own.

## 2. Sync behaviour

* The client runs a loop every **`syncSeconds`** seconds — default **2** (choose 1 / 2 / 5 / 15 / 60 in Settings).
* Locally changed ledger rows are pushed on the next tick, together with the task and combination lists.
* The sheet is re-read every ~15 seconds and whenever the tab becomes visible, so edits made in Google Sheets or on
  another phone show up by themselves.
* Rows are matched on `syncId` ↔ `sessions.remote_id`, so pushing the same interval twice never duplicates it.
* Requests go **directly from the browser to Google**. If that is blocked (strict network, extension, VPN), the exact
  same request is retried through `/api/sheets` on the deployed app — no configuration, no keys.
* The header pill tells you the truth: `sheets idle · 12:04:31`, `syncing`, `error · <reason>`, plus a queue count
  while you are offline. Queued rows are sent as soon as the connection returns.

## 3. What each tab holds

| Tab | Contents |
| --- | --- |
| `Sessions` | one row per interval: date, start/end, kind, label, task, routine, minutes, planned, completed, verdict, tag, drift taps, note |
| `Tasks` | task name, category, colour, estimate, status, notes |
| `Routines` | your interval combinations, `steps` stored as JSON |
| `Settings` | your profile per key (theme, density, tones, goal, sync cadence) |
| `SyncLog` | timestamped audit of every sync the app performed |

Settings are written to the sheet with the rest of the push, and read back on **Pull from sheet** — so signing in on a
new device and pulling restores your whole setup.

## 4. Deploying

Push the repo to GitHub and import it in Vercel; **add no environment variables**. The build works with the defaults:

* With a SQL connection string attached (any provider you already have), Cadence uses it as an *optional* cache for
  accounts and settings and you get the **People** screen for multiple users.
* Without one, Cadence runs entirely on your Google Sheet plus this browser's profile. The sign-in screen offers
  **Use this device profile** and every feature keeps working — timer, ledger, calendar, insights, tones, sync.

## 5. Mobile

* Responsive to ~360px: bottom tab bar, thumb-height transport controls, sheet-style dialogs, compact density.
* Vibration per tone (Settings → Alert tones → *Vibrate too*, or *Test vibration* in Appearance).
* Notifications need HTTPS plus permission: Settings → Appearance → *Test notification*.
* For lock-screen alerts, install it: Chrome menu → *Add to Home screen* (iOS: Share → *Add to Home Screen*). The
  bundled `manifest.webmanifest` + `sw.js` register the service worker, so interval alerts arrive with the Cadence
  icon and tapping one returns to the app.
* *Keep the screen awake* holds a wake lock while a chain runs.

## 6. Everyday use

| Want to… | Do this |
| --- | --- |
| Record as you work | Console → pick a combination → bind a task → Start (`space`) |
| Mark a break as wasted | Answer the verdict card, or change it later in the Ledger |
| Add time you already spent | Ledger → **Log time** |
| See a month at a glance | Calendar tab (click a day to open it in the Ledger) |
| Move to a new sheet | Settings → paste the new URL → **Push all** |
| Move to a new device | Sign in → Settings → paste URL + secret → **Pull from sheet** |
| Get the raw rows now | Ledger → **CSV** |
