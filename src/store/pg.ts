import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import { DrizzleStore } from "./drizzle";
import * as schema from "./schema";

/** A Postgres-backed store over a connection pool (Neon, local Docker, any Postgres). */
export function createPgStore(connectionString: string, config: PoolConfig = {}) {
  const pool = new Pool({ connectionString, max: 5, ...config });
  const db = drizzle(pool, { schema });
  return { store: new DrizzleStore(db), db, pool, close: () => pool.end() };
}
