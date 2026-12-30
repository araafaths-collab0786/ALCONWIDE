import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const sqlHost = process.env['SQL_HOST'] || process.env['PGHOST'];
const sqlDbName = process.env['SQL_DB_NAME'] || process.env['PGDATABASE'];
const user = process.env['SQL_ADMIN_USER'] || process.env['SQL_USER'] || process.env['PGUSER'];
const password =
  process.env['SQL_ADMIN_PASSWORD'] || process.env['SQL_PASSWORD'] || process.env['PGPASSWORD'];
const rawPort = process.env['SQL_PORT'] || process.env['PGPORT'];
const port = rawPort ? Number(rawPort) : undefined;
const isUnixSocket = Boolean(sqlHost && sqlHost.startsWith('/'));
const useSsl =
  !isUnixSocket &&
  (process.env['PGSSLMODE'] === 'require' || process.env['SQL_SSL'] === 'true');

if (!sqlHost) throw new Error('SQL_HOST (or PGHOST) must be set in environment variables.');
if (!sqlDbName) throw new Error('SQL_DB_NAME (or PGDATABASE) must be set in environment variables.');
if (!user) throw new Error('SQL_ADMIN_USER (or PGUSER) must be set in environment variables.');
if (!password) throw new Error('SQL_ADMIN_PASSWORD (or PGPASSWORD) must be set in environment variables.');

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: sqlHost,
    user,
    password,
    database: sqlDbName,
    ...(port && Number.isInteger(port) ? { port } : {}),
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  },
  verbose: true,
});
