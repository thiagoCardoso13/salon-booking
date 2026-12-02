import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createPgStore } from "./pg";
import { DrizzleStore } from "./drizzle";
import * as schema from "./schema";

/** A fresh in-process Postgres (PGlite) with the real migrations applied. Test use only. */
export async function createTestStore() {
  const client = new PGlite({ extensions: { btree_gist } });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return { store: new DrizzleStore(db), db, close: () => client.close() };
}

/**
 * A store on a real Postgres server (TEST_DATABASE_URL), in a brand-new database
 * that is dropped on close. Several pooled connections, so simultaneous requests
 * really run in parallel, unlike PGlite which handles one query at a time.
 * (A database per test, not a schema: the generated foreign keys point at "public".)
 */
export async function createRealPgTestStore(baseUrl: string) {
  const name = `t_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: baseUrl, max: 1 });
  await admin.query(`CREATE DATABASE ${name}`);
  const url = new URL(baseUrl);
  url.pathname = `/${name}`;
  const pg = createPgStore(url.toString(), { max: 10 });
  await migratePg(pg.db, { migrationsFolder: "./drizzle" });
  return {
    store: pg.store,
    close: async () => {
      await pg.close();
      await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
      await admin.end();
    },
  };
}
