# Salon Booking

Online booking for a small salon or clinic. Clients pick a service, a person and a free time on a public page. The owner runs the agenda, services, team and hours from a private area. A confirmation goes out right away and a reminder the day before.

**Live demo:** https://salon-booking-gamma-blond.vercel.app (fictional salon, no personal data; the owner area is locked, so it is shown in the recording below)

![Booking a slot as a client, then moving it as the owner](docs/demo.gif)

## What took the care

- **Free times are computed, not stored.** A small pure module (`src/core`) takes working hours, days off, breaks, the service length, a rest buffer and the existing bookings, and returns the free start times. It has no framework or database imports, and an ESLint rule keeps it that way.
- **Time zones and daylight saving.** Times are stored in UTC and shown in the business time zone. The days clocks go forward (5 real hours in a 00:00 to 06:00 window) and back (7) have their own tests, and so does a client booking at 23:30 UTC, which is already tomorrow in Madrid.
- **Two clients, one slot, one winner.** Besides checking the slot in code, the database refuses overlaps with an exclusion constraint (`tstzrange` + `btree_gist`). A test sends 10 simultaneous requests for one slot over parallel Postgres connections and exactly one succeeds.
- **One contract, three stores.** The same test suite runs against an in-memory store, PGlite (Postgres in the process) and a real Postgres, so the fast tests and the real database cannot drift apart.
- **Reminders that are never sent twice.** Each booking has a `reminder_sent_at` mark claimed with one atomic update. Two overlapping runs send one email, a failed send releases the mark so the next run retries, and moving a booking clears it.
- **Private by default.** Only name and email are stored. The cancel link is a random token. Logs never contain client addresses. The owner area needs a signed, expiring cookie and every page and server action checks it on its own.

## Stack

TypeScript (strict), Next.js App Router with Cache Components, PostgreSQL on Neon, Drizzle ORM, Zod, Resend, Vitest, Playwright, GitHub Actions, Vercel (hosting and a daily cron).

## How it is organised

```
src/core      pure availability engine and time zone helpers (no imports from outside)
src/store     Store interface, in-memory and Drizzle implementations, schema, demo data
src/booking   rules that turn the engine and the store into bookable days and bookings
src/reminders emails for confirmation, moves and the day-before reminder
src/email     templates (HTML escaped) and senders: console, Resend, none
src/app       pages, server actions, the cron route and the owner area
drizzle       SQL migrations (the overlap constraint is written by hand)
tests/e2e     Playwright tests against the production build
```

## Decisions and trade-offs

- **The slot check lives in two places on purpose.** Code gives a friendly answer and a fresh list. The constraint is the final guard against a race. The rest buffer between bookings is enforced by the engine only, so two bookings can touch but the buffer is a rule of the schedule, not of the database.
- **No auth library.** There is one owner, so a signed cookie (HS256, 8 hours), a constant-time password check and a login throttle are enough. The throttle is in memory, so each server instance counts on its own.
- **No date library.** Time zone conversion uses `Intl` only. Ambiguous local times (clocks go back) take the earlier instant, and nonexistent ones (clocks go forward) move forward.
- **Pooled connections.** The app uses `node-postgres` with a small pool. The Neon pooler works for it because no query depends on session state. Run migrations on the direct connection when you can.
- **Fails closed.** In production the app refuses to start without `DATABASE_URL`, the cron answers 503 without `CRON_SECRET`, and `/admin` stays locked without its two variables.

## Not covered yet

Deleting services or team members, cancellation emails, more than one owner, payments, and several locations. A booking made after the daily cron for the next day only gets the confirmation.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000, in-memory data with a fictional salon
npm run lint && npm run typecheck && npm test
```

Requires Node 22. Without `DATABASE_URL` the app uses an in-memory store that resets on restart.

## Owner area

`/admin` is locked until two environment variables exist. Copy `.env.example` to `.env.local` and set them:

- `OWNER_PASSWORD`: the owner's password.
- `SESSION_SECRET`: at least 32 characters, signs the login cookie (`openssl rand -base64 32`).

The owner can see the day or week agenda, move or cancel bookings, edit services and team members, set weekly hours and add days off. Five wrong passwords lock logins for ten minutes.

## Emails and reminders

- A confirmation email goes out right after a booking, and a "moved" email when the owner moves one. They are sent after the response, and a failed send never fails the booking.
- `GET /api/cron/reminders` emails every confirmed booking that starts tomorrow (business time zone). `vercel.json` runs it daily at 07:00 UTC. It answers 401 without `Authorization: Bearer $CRON_SECRET` and 503 when `CRON_SECRET` is not set.
- Provider: [Resend](https://resend.com) over plain `fetch`. Set `RESEND_API_KEY` and `EMAIL_FROM` (a verified sender). Without them, development prints emails to the server console and production sends nothing.

## Tests

| Command | What it runs |
| --- | --- |
| `npm test` | Unit tests, plus the store contract against PGlite. |
| `TEST_DATABASE_URL=postgres://... npm test` | The same contract also against a real Postgres, each test in its own throwaway database, including the 10-way race. |
| `E2E_DATABASE_URL=postgres://... npm run test:e2e` | Playwright against the production build and a local Postgres (installed Chrome, no browser download). |

CI runs all three against a Postgres service container.

## Deploy (Vercel + Neon)

1. Create a Neon project and copy its pooled connection string (the host contains `-pooler`).
2. Import the repo in Vercel and set `DATABASE_URL`, `OWNER_PASSWORD`, `SESSION_SECRET`, `CRON_SECRET`, `SEED_DEMO_DATA=1` (demo sites only) and optionally `RESEND_API_KEY` and `EMAIL_FROM`. `SITE_URL` is optional because Vercel provides the production domain.
3. Deploy. The build runs `db:migrate`, and `db:seed` when `SEED_DEMO_DATA=1` (it only adds data when the database has no services). You can also run both by hand with `DATABASE_URL=... npm run db:migrate` and `npm run db:seed`.

`vercel.json` registers the daily reminder cron. `db:reset` wipes and reseeds a database, and it refuses any host that is not on your machine.
