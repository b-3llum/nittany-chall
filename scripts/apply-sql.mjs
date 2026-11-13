// Dev helper: applies a .sql file to DATABASE_URL (the test DB). --pick prints the newest local test student.
import mysql from "mysql2/promise";
import { readFileSync } from "node:fs";
const conn = await mysql.createConnection({ uri: process.env.DATABASE_URL, multipleStatements: true });
if (process.argv[2] === "--pick") {
  const [rows] = await conn.query("select email from user where role='student' and email like '%gapcheck.test' order by created_at desc limit 1");
  console.log(rows[0]?.email ?? "");
} else {
  await conn.query(readFileSync(process.argv[2], "utf8"));
  const [r] = await conn.query("select count(*) n from interview_sessions where id like 'demo-%'");
  console.log("demo sessions:", r[0].n);
}
await conn.end();
