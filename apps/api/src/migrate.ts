import { pool } from "./db.js";
import { runMigrations } from "./schema.js";

runMigrations()
  .then(async () => {
    console.log("✅ Database schema is ready");
    await pool.end();
  })
  .catch(async (err) => {
    console.error("❌ Migration failed:", err.message);
    await pool.end();
    process.exit(1);
  });
