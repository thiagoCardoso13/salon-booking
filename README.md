# Salon Booking

Online booking for a small salon or clinic, built with TypeScript and Next.js.

Status: phase 6 in progress, code done and CI green, waiting for the deploy (availability engine in `src/core`, data layer in `src/store`, public booking flow at `/book`, owner area at `/admin`, email reminders). The app runs on an in-memory demo store for now, so bookings reset on restart. See [docs/PLAN.md](docs/PLAN.md) for the full plan.

## Run

```bash
npm install
npm run dev        # http://localhost:3000, health check at /api/health
npm run lint && npm run typecheck && npm test && npm run build
```

Requires Node 22.

## Owner area

`/admin` is locked until two environment variables exist. Copy `.env.example` to `.env.local` and set them:

- `OWNER_PASSWORD`: the owner's password.
- `SESSION_SECRET`: at least 32 characters, signs the login cookie (`openssl rand -base64 32`).

The owner can see the day or week agenda, move or cancel bookings, edit services and team members, set weekly hours and add days off. Every page and every server action checks the session itself. Five wrong passwords lock logins for ten minutes (counted in memory per server instance). Not covered yet: deleting services or team members, and more than one owner account.

## Emails and reminders

- A confirmation email goes out right after a booking, and a "moved" email when the owner moves one. They are sent after the response, and a failed send never fails the booking.
- `GET /api/cron/reminders` emails every confirmed booking that starts tomorrow (business time zone). `vercel.json` runs it daily at 07:00 UTC. It answers 401 without `Authorization: Bearer $CRON_SECRET` and 503 when `CRON_SECRET` is not set.
- Each booking has a `reminder_sent_at` mark that is claimed with one atomic update, so overlapping runs send once. A failed send releases the mark and the next run retries. Moving a booking clears the mark.
- Provider: [Resend](https://resend.com) over plain `fetch`. Set `RESEND_API_KEY` and `EMAIL_FROM` (a verified sender). Without them, development prints emails to the server console and production sends nothing. Logs never contain client email addresses.
- Not covered: cancellation emails, or reminders for bookings made the evening before the cron already ran.

## Tests

| Command | What it runs |
| --- | --- |
| `npm test` | Unit tests, plus the store contract against PGlite (in-process Postgres). |
| `TEST_DATABASE_URL=postgres://... npm test` | The same contract also against a real Postgres, each test in its own throwaway database. Includes the race where 10 simultaneous requests fight for one slot over parallel connections. |
| `E2E_DATABASE_URL=postgres://... npm run test:e2e` | Playwright against the production build and a local Postgres (installed Chrome, no browser download). |

CI runs all three against a Postgres service container.

## Deploy (Vercel + Neon)

1. Create a Neon project. Copy the direct connection string (for migrations) and the pooled one (host contains `-pooler`, for the app).
2. Create the tables and, for a demo site, add the fictional salon (use the direct string):
   ```bash
   DATABASE_URL='postgres://...' npm run db:migrate
   DATABASE_URL='postgres://...' npm run db:seed   # only adds data when the database has no services
   ```
3. Import the repo in Vercel (the build runs `db:migrate` by itself, and `db:seed` too when `SEED_DEMO_DATA=1`, so step 2 can be skipped) and set these environment variables: `DATABASE_URL` (pooled string), `OWNER_PASSWORD`, `SESSION_SECRET`, `CRON_SECRET`, `SEED_DEMO_DATA=1` (demo sites only), and optionally `SITE_URL` (Vercel provides the production domain on its own), plus `RESEND_API_KEY` and `EMAIL_FROM`.
4. Deploy. In production the app refuses to start without `DATABASE_URL` (set `ALLOW_MEMORY_STORE=1` only for a throwaway demo). `vercel.json` registers the daily reminder cron; Vercel sends `CRON_SECRET` as a bearer token on its own.
