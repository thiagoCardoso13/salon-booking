import { MemoryStore } from "./memory";
import { seedDemo } from "./demo";
import type { Store } from "./types";

const g = globalThis as { __salonStore?: Promise<Store> };

/**
 * The app's store. For now an in-memory store seeded with demo data (it resets
 * when the server restarts). The Postgres-backed store replaces it in the deploy phase.
 * Kept on globalThis so hot reloads in development do not wipe it.
 */
export function getStore(): Promise<Store> {
  g.__salonStore ??= (async () => {
    const store = new MemoryStore();
    await seedDemo(store);
    return store;
  })();
  return g.__salonStore;
}
