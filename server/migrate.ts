import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, query } from './db.ts';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'migrations');

async function main() {
  await query(`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await query<{ name: string }>(`SELECT name FROM schema_migrations`)).map(r => r.name));
  const files = readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  let applied = 0;
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = readFileSync(join(dir, f), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [f]);
      await client.query('COMMIT');
      console.log(`applied ${f}`);
      applied++;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      console.error(`failed ${f}:`, (e as Error).message);
      process.exitCode = 1;
      break;
    } finally {
      client.release();
    }
  }
  if (!applied && !process.exitCode) console.log('database is up to date');
  await pool.end();
}

main();
