import "server-only";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pool?: mysql.Pool };

// mysql2 pools connect lazily, so a missing URL only fails on the first query (keeps `next build` working).
function getPool() {
  const uri = process.env.DATABASE_URL ?? "mysql://missing-DATABASE_URL@127.0.0.1:3306/none";
  globalForDb.pool ??= mysql.createPool({ uri, connectionLimit: 10, timezone: "Z" });
  return globalForDb.pool;
}

export const db = drizzle({ client: getPool(), schema, mode: "default" });
export { schema };
