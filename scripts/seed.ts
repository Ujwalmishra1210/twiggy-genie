import { readFileSync } from 'node:fs';
import { pool } from '../lib/db';
const read = (f: string) => readFileSync(f, 'utf8');
await pool.query(read('db/schema.sql'));
for (const t of ['restaurants', 'dishes']) {
  await pool.query(
    `insert into ${t} select * from json_populate_recordset(null::${t}, $1) on conflict (id) do nothing`,
    [read(`data/${t}.json`).replace(/"allergens":\s*\[(.*?)\]/gs,
      (_, a) => `"allergens":"{${a.replace(/["\s]/g, '')}}"`)]);
}
console.log('seeded');
await pool.end();
