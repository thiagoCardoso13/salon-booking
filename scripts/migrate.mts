import { migrate } from "drizzle-orm/node-postgres/migrator";
import { connect } from "./_db.mts";

// Prefer a direct (non-pooled) connection string for migrations.
const { db, close } = connect();
await migrate(db, { migrationsFolder: "./drizzle" });
await close();
console.log("Migrations applied.");
