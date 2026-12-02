import { MemoryStore } from "./memory";
import { seedDemo } from "./demo";
import { createPgStore } from "./pg";
import type { Store } from "./types";

const g = globalThis as { __salonStore?: Promise<Store> };

/**
 * The app's store, created once per server instance.
 * - DATABASE_URL set: Postgres through a small pool.
 * - Not set, development or tests: in-memory store seeded with demo data (resets on restart).
 * - Not set in production: refuses to start serving, because bookings would silently
 *   disappear. Set ALLOW_MEMORY_STORE=1 to accept that on purpose (for a throwaway demo).
 * Kept on globalThis so hot reloads in development do not create new pools or wipe memory.
 */
export function getStore(): Promise<Store> {
  g.__salonStore ??= (async () => {
    const url = process.env.DATABASE_URL;
    if (url) return createPgStore(url).store;
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_MEMORY_STORE !== "1") {
      throw new Error("DATABASE_URL is not set. Set it, or set ALLOW_MEMORY_STORE=1 to use throwaway in-memory data.");
    }
    const store = new MemoryStore();
    await seedDemo(store);
    return store;
  })();
  return g.__salonStore;
}
