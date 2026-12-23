import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { env } from '../config/env';

type ParamValue = unknown;

interface DbAdapter {
  client: 'pg' | 'sqlite';
  query<T = Record<string, unknown>>(sql: string, params?: ParamValue[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: ParamValue[]): Promise<T | null>;
  execute(sql: string, params?: ParamValue[]): Promise<{ rowCount: number }>;
  execScript(sql: string): Promise<void>;
  close(): Promise<void>;
}

let dbInstance: DbAdapter | null = null;

function toSqliteParams(params: ParamValue[] = []): (string | number | null)[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'number' || typeof p === 'string') return p;
    return String(p);
  });
}

function convertPgPlaceholdersToSqlite(sql: string): string {
  return sql.replace(/\$\d+/g, '?');
}

function convertBooleanLiterals(sql: string): string {
  return sql;
}

export async function getDb(): Promise<DbAdapter> {
  if (dbInstance) return dbInstance;

  if (env.dbClient === 'pg' && env.databaseUrl) {
    const pool = new Pool({
      connectionString: env.databaseUrl,
      max: 15,
      idleTimeoutMillis: 30000,
    });

    // Verify connection with retry (handles slow container boot / PG init)
    let connected = false;
    let lastErr: unknown;
    for (let attempt = 1; attempt <= 10; attempt++) {
      try {
        await pool.query('SELECT 1');
        connected = true;
        break;
      } catch (err) {
        lastErr = err;
        console.warn(`[DB] Waiting for PostgreSQL (attempt ${attempt}/10)...`);
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    if (!connected) throw lastErr;
    console.log('[DB] Connected to PostgreSQL');

    dbInstance = {
      client: 'pg',
      async query<T>(sql: string, params: ParamValue[] = []): Promise<T[]> {
        const res = await pool.query(sql, params);
        return res.rows as T[];
      },
      async get<T>(sql: string, params: ParamValue[] = []): Promise<T | null> {
        const res = await pool.query(sql, params);
        return (res.rows[0] as T) || null;
      },
      async execute(sql: string, params: ParamValue[] = []) {
        const res = await pool.query(sql, params);
        return { rowCount: res.rowCount ?? 0 };
      },
      async execScript(sql: string) {
        await pool.query(sql);
      },
      async close() {
        await pool.end();
      },
    };
    return dbInstance;
  }

  // Fallback / local dev: Built-in Node.js SQLite (zero native compilation required)
  const dir = path.dirname(env.sqlitePath);
  fs.mkdirSync(dir, { recursive: true });

  // Dynamic require keeps TypeScript happy across Node 22/24 Docker images
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const sqliteModule = require('node:sqlite');
  const DatabaseSync = sqliteModule.DatabaseSync;
  const database = new DatabaseSync(env.sqlitePath);
  database.exec('PRAGMA journal_mode = WAL;');
  database.exec('PRAGMA foreign_keys = ON;');
  console.log(`[DB] Connected to SQLite at ${env.sqlitePath}`);

  dbInstance = {
    client: 'sqlite',
    async query<T>(sql: string, params: ParamValue[] = []): Promise<T[]> {
      const stmt = database.prepare(convertPgPlaceholdersToSqlite(convertBooleanLiterals(sql)));
      return stmt.all(...toSqliteParams(params)) as T[];
    },
    async get<T>(sql: string, params: ParamValue[] = []): Promise<T | null> {
      const stmt = database.prepare(convertPgPlaceholdersToSqlite(convertBooleanLiterals(sql)));
      const row = stmt.get(...toSqliteParams(params));
      return (row as T) || null;
    },
    async execute(sql: string, params: ParamValue[] = []) {
      const stmt = database.prepare(convertPgPlaceholdersToSqlite(convertBooleanLiterals(sql)));
      const info = stmt.run(...toSqliteParams(params));
      return { rowCount: Number(info.changes ?? 0) };
    },
    async execScript(sql: string) {
      database.exec(sql);
    },
    async close() {
      database.close();
    },
  };

  return dbInstance;
}

export function nowIso(): string {
  return new Date().toISOString();
}
