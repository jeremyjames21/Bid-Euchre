import { pool } from "@workspace/db";

/**
 * Creates the tables on a fresh database. Keep in step with lib/db/src/schema.
 * Skipped in Replit deployments, where publishing applies the schema.
 */
export async function ensureSchema(): Promise<void> {
  if (process.env.REPLIT_DEPLOYMENT) return;
  // One query string runs as one transaction; the lock stops instances racing.
  await pool.query(`
    SELECT pg_advisory_xact_lock(hashtext('horses_schema'));
    CREATE TABLE IF NOT EXISTS rooms (
      code text PRIMARY KEY,
      state jsonb NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS rooms_updated_at_idx ON rooms (updated_at);
  `);
}
