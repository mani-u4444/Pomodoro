# Cadence — Google Sheets backend + Vercel deploy

Cadence keeps its ledger in Postgres and can mirror every row into **your own Google Sheet** through a small
**Apps Script** web app. The script, the setup steps and all controls live in the app under
**Settings → Google Sheets backend**.

## 1. The sheet (2 minutes)

1. Create a Google Sheet → **Extensions → Apps Script**.
2. In Cadence: **Settings → Google Sheets backend → Copy code** (or *Download Code.gs*) and paste it into the editor.
3. Edit `var SECRET = 'CHANGE_ME_TO_ANY_LONG_STRING';` — pick any long phrase.
4. Save, then run the function **`setup_`** once and authorise. It creates four tabs:

   | Tab        | Contents                                                            |
   | ---------- | ------------------------------------------------------------------- |
   | `Sessions` | one row per interval: work, breaks, free runs, hand-written entries |
   | `Tasks`    | task name, category, colour, estimate, status, notes                |
   | `Routines` | your interval combinations, `steps` stored as JSON                  |
   | `SyncLog`  | audit trail of every sync the app performed                         |

5. **Deploy → New deployment → Web app**, with _Execute as: Me_ and _Who has access: Anyone_. Copy the URL that
   ends in `/exec`.
6. Back in Cadence, paste that URL plus the same secret, press **Test connection**, then **Push all**.

### Protocol

Every request is a `POST` with `Content-Type: text/plain` (Apps Script cannot answer CORS pre-flights) and a JSON body:

```json
{ "secret": "...", "action": "ping | push | append | pull | wipe", "sessions": [], "tasks": [], "routines": [] }
```

Rows are **upserted by `syncId`**, so pushing twice never duplicates. `pull` returns the sheet rows, which Cadence
re-imports into its own database — that is how you restore or migrate a deployment.

## 2. Vercel

```bash
vercel link
vercel env add DATABASE_URL        # postgres: Neon / Supabase / Vercel Postgres
npm run build && vercel deploy --prod
```

* Only `DATABASE_URL` is required. The sheet URL and secret are stored in the `settings` row (and this browser),
  never in build-time env, so you can change them without redeploying.
* After the first deploy the schema is empty: run `npx drizzle-kit push` once locally against that database, or let
  your provider's migration run.
* To bring existing data into the new deployment: open **Settings → Google Sheets backend → Pull from sheet**.
* Client-side only keys: `NEXT_PUBLIC_*` — nothing in Cadence needs one.

## 3. Everyday use

| Want to…                                 | Do this                                                        |
| ---------------------------------------- | -------------------------------------------------------------- |
| Record as you work                       | Console → pick a combination → bind a task → Start (`space`)    |
| Mark a break as wasted                   | Answer the verdict card, or change it later in the Ledger       |
| Add time you already spent               | Ledger → **Log time**                                           |
| See a month at a glance                  | Calendar tab (click a day to open it in the Ledger)             |
| Get the raw rows into a spreadsheet now   | Ledger → **CSV**                                                |
| Keep the sheet current automatically     | Settings → **Auto-push finished intervals**                     |
| Move to a new deployment                 | Push all → redeploy → Pull from sheet                           |

## 4. Mobile (phone / tablet)

* The UI is responsive down to ~360px: bottom tab bar, thumb-height transport controls, sheet-style dialogs,
  clamp-scaled numbers, and a **Compact** density (Settings → Appearance).
* **Vibration** uses the Vibration API — enable _Vibrate with every alert tone_ and press _Test vibration_.
* **Notifications** need HTTPS plus a granted permission. Press _Test notification_ in Settings → Appearance.
* For **lock-screen / background** interval alerts, install the app: Chrome menu → _Add to Home screen_
  (iOS: Share → _Add to Home Screen_). `public/manifest.webmanifest` + `public/sw.js` ship with the app, so the
  installed version registers the service worker, shows notifications with the Cadence icon and reopens the right tab.
* A **wake lock** keeps the screen on during a chain (Settings → Appearance → Keep the screen awake).
* Themes are pure CSS custom-property sets (`src/app/globals.css`, ids in `src/lib/themes.ts`) and are written to
  `localStorage` **and** the `settings` row, so the choice follows you between devices without a rebuild.
