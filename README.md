# 💍 Hochzeit Planner

A shared, bilingual (German/English) wedding-planning app for the phone. Organizes
tasks, payments and deadlines, shows a progress dashboard, and records **who changed
what and when** ("last changed by <name>").

Features a **seating plan** tab: create named tables with a chosen size, place guests
by tapping their chip and picking a destination (or a waiting-list card below), and
import whole name lists at once — known guests are seated, unknown ones are offered
as new guests. Auto-arrange seats everyone remaining in one tap and grows tables
when space runs out.

Built as a **PWA** (progressive web app): open it in Safari, tap **Share → Add to
Home Screen** — it installs like a native app, no App Store needed.

## Run it locally

```powershell
node --version          # needs Node 18+ (v26 installed)
npm install
npm run dev             # http://localhost:5173
```

Other commands:

```powershell
npm run build           # type-check + production build to dist/
npm run preview         # serve the production build locally
npm test                # unit tests (vitest)
```

Regenerate the PWA icons (two-ring mark, no external deps):

```powershell
node tools/make-icons.cjs
```

## How the app is split

| Part | Where it lives today | Syncs? |
|---|---|---|
| Tasks, payments, activity | each phone's `localStorage` | no — per device |
| App shell (PWA) | served from anywhere static | — |

**Right now the app is fully functional and free** — but changes are per-device, so
they do not yet sync between phones. That's the intentional first milestone.

## Making it shared & synced (the free part)

To get real-time, everyone-sees-it sync + "last changed by" across phones, connect
the Supabase **free tier** (hosted Postgres + realtime, $0):

1. Create a free account at supabase.com, make a project.
2. Open the SQL editor, paste and run `supabase/schema.sql`
   (creates `tasks`, `payments`, `activity` + realtime + open read/write for the shared link).
3. Copy your project's `URL` and `anon key` from Settings → API into a `.env`
   (see `.env.example`). The sync layer will use them; the anon key is meant to be
   public (that's how the shared-link model works).
4. Seed once: the app's first write can push the imported `seed.ts` data into the DB.

Because the DB is the single source of truth, phones B and C open a realtime
subscription and update within a second when person A ticks a task. Every row carries
`updated_by`/`updated_at`, so each item shows *"Last updated by Julia · 2h ago"* and
the Activity tab shows a full audit trail. No paid hosting, no App Store, no
subscription for your family.

**Cost:** $0 (Supabase free tier covers one wedding with far more than 10 people).
**Caveat:** syncing needs a network connection; the PWA itself still opens offline.

## Data already imported

All ~140 items from your Apple Reminders export (`Erinnerungen_list.pdf`) are in
`src/seed.ts`, grouped into 9 categories (Organisieren, Kuchen & Getränke,
Basteln & Plotten, Kaufen, Deko & Blumen, Kurz davor, Zur Scheune mitnehmen,
Am Tag der Hochzeit, Sonstiges). People named in the reminders (Mama, Kerstin,
Bettina, Rohit, Ke, Oli…) are pre-set as `assignee` where the notes said
"zugewiesen an …".

## Deploy the free tier

Any static host works — no credit card, no subscription:

- **Cloudflare Pages** / **Netlify** / **Vercel**: drag-and-drop the `dist/` folder
  (after `npm run build`) or connect the repo.
- Then share the resulting URL; each person does *Share → Add to Home Screen*.

## Ideas for later

- Countdown to the wedding date on the dashboard
- Per-person filter ("show me tasks assigned to me")
- Photos / links per task (e.g. the QR-code for photo uploads)
- Email/WhatsApp nudge for overdue tasks
- Guest count + RSVP list
- Move to per-user accounts (Supabase email auth) if you want logins instead of names
