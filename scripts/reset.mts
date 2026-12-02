import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { seedDemo } from "../src/store/demo";
import { connect } from "./_db.mts";

// Destroys all data, so it only runs against a database on this machine.
const host = new URL(process.env.DATABASE_URL ?? "postgres://invalid").hostname;
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
  console.error(`Refusing to reset "${host}": db:reset only works on a local database.`);
  process.exit(1);
}

const { db, store, close } = connect();
await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
await db.execute(sql`CREATE SCHEMA public`);
await migrate(db, { migrationsFolder: "./drizzle" });
await seedDemo(store);
await close();
console.log("Local database reset, migrated and seeded.");
