// Applies pending SQL migrations from ./drizzle. Runs on every container start (idempotent).
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

for (let attempt = 1; ; attempt++) {
  try {
    const conn = await mysql.createConnection({ uri: url, multipleStatements: true });
    await migrate(drizzle({ client: conn }), { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
    await conn.end();
    console.log("[migrate] database is up to date");
    break;
  } catch (e) {
    if (attempt >= 10) throw e;
    console.log(`[migrate] waiting for database (${attempt}/10)…`, e.code ?? e.message);
    await new Promise((r) => setTimeout(r, 3000));
  }
}
