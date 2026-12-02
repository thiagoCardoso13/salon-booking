import { createPgStore } from "../src/store/pg";

export function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("Set DATABASE_URL first, for example: DATABASE_URL=postgres://user:pass@host/db npm run db:migrate");
    process.exit(1);
  }
  return createPgStore(url, { max: 1 });
}
