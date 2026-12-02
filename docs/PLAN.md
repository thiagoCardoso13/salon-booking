# Salon Booking — plan

Online booking for a small salon or clinic. Clients pick a service, a professional and a free slot on a public page. The owner manages services, staff and the agenda from a private dashboard. Email reminders go out the day before.

Stack (all free tier): TypeScript (strict), Next.js App Router, PostgreSQL on Neon, Drizzle ORM, Zod, Vitest, Playwright, Resend (email), Vercel (hosting + cron), GitHub Actions CI.

## What makes it different from Space Booking API

- Services have different durations; each professional has their own weekly hours and days off.
- Slots are computed, not fixed 60-minute blocks.
- Web UI for clients and for the owner (the API-only project had none).
- Reminders by email through a daily cron.

## Design

- **Pure core** (`src/core`): availability engine, no database or framework imports. Input: working hours, existing bookings, service duration, time zone. Output: free slots. This is where most unit tests live.
- **Store behind an interface** (`src/store`): Drizzle implementation plus an in-memory one for tests.
- **Time zone:** store UTC, show in the business time zone (Europe/Madrid). DST days get explicit tests.
- **No double booking:** enforced by the database (exclusion constraint on professional + time range), not only by application code.
- **Privacy:** store only name, email and booking data; a cancellation link lets the client delete their booking; demo data is fake; no secrets in git.

## Phases

0. **Skeleton.** Repo, Next.js + TypeScript strict, lint, Vitest, CI green, health route.
1. **Availability engine.** Weekly hours, days off, breaks, service duration, buffer; DST cases; property-style tests for "no overlaps".
2. **Data layer.** Drizzle schema, migrations, exclusion constraint, in-memory store, concurrency test (two clients, same slot, one wins).
3. **Public booking flow.** Service → professional → day → slot → details → confirmation page with cancel link. Zod validation on the server.
4. **Owner dashboard.** Login (single owner, signed cookie), day/week agenda, manage services, staff and hours, cancel or move a booking.
5. **Reminders.** Resend email on confirmation, daily Vercel cron for next-day reminders, idempotent (a `reminder_sent` flag).
6. **E2E and deploy.** Playwright happy path and double-booking path in CI; deploy to Vercel + Neon; seed with fake data.
7. **Wrap-up.** README with architecture and trade-offs, GIF, portfolio card, LinkedIn entry, Obsidian status, post (date to agree before scheduling).

## Out of scope

Payments, multiple locations, SMS, calendar sync, client accounts. Each is listed in the README as a possible next step.

## Done means

CI green, live URL working, README explains the pure core and the database-level overlap guard, demo data only.
