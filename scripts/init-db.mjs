import fs from "node:fs";
import pg from "pg";

const { Pool } = pg;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

const sql = fs.readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8");

try {
  await pool.query(sql);
  console.log("Database schema initialized.");
} catch (error) {
  if (error && typeof error === "object" && "code" in error && error.code === "ECONNREFUSED") {
    console.error("Could not connect to PostgreSQL.");
    console.error("Start services first: docker compose up -d");
    console.error(`Then retry: npm --prefix backend run db:init`);
  } else {
    console.error("Database initialization failed:", error);
  }
  process.exitCode = 1;
} finally {
  await pool.end();
}
