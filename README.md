# Salon Booking

Online booking for a small salon or clinic, built with TypeScript and Next.js.

Status: phase 4 done (availability engine in `src/core`, data layer in `src/store`, public booking flow at `/book`, owner area at `/admin`). The app runs on an in-memory demo store for now, so bookings reset on restart. See [docs/PLAN.md](docs/PLAN.md) for the full plan.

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
