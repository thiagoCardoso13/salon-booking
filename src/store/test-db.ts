import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { DrizzleStore } from "./drizzle";
import * as schema from "./schema";

/** A fresh in-process Postgres (PGlite) with the real migrations applied. Test use only. */
export async function createTestStore() {
  const client = new PGlite({ extensions: { btree_gist } });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return { store: new DrizzleStore(db), db, close: () => client.close() };
}
