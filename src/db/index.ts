import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const host = process.env['SQL_HOST'] || process.env['PGHOST'];
    const user = process.env['SQL_USER'] || process.env['PGUSER'];
    const password = process.env['SQL_PASSWORD'] || process.env['PGPASSWORD'];
    const database = process.env['SQL_DB_NAME'] || process.env['PGDATABASE'];
    const rawPort = process.env['SQL_PORT'] || process.env['PGPORT'];
    const port = rawPort ? Number(rawPort) : undefined;
    const isUnixSocket = Boolean(host && host.startsWith('/'));
    const isRailwayPublicProxy = Boolean(host && /\.rlwy\.net$/i.test(host));
    const useSsl =
      !isUnixSocket &&
      (process.env['PGSSLMODE'] === 'require' ||
        process.env['SQL_SSL'] === 'true' ||
        isRailwayPublicProxy);

    global._postgresPool = new Pool({
      host,
      user,
      password,
      database,
      ...(port && Number.isInteger(port) ? { port } : {}),
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
export { pool };
