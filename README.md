# Salon Booking

Online booking for a small salon or clinic, built with TypeScript and Next.js.

Status: phase 3 done (availability engine in `src/core`, data layer in `src/store`, public booking flow at `/book`). The app runs on an in-memory demo store for now, so bookings reset on restart. See [docs/PLAN.md](docs/PLAN.md) for the full plan.

## Run

```bash
npm install
npm run dev        # http://localhost:3000, health check at /api/health
npm run lint && npm run typecheck && npm test && npm run build
```

Requires Node 22.
