import type { Db } from './types';
import { migrate } from './migrations';

/** Vraie base SQLite en mémoire, réservée aux tests. */
export async function createTestDb(schema?: number): Promise<Db> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  type Params = (string | number | null)[];

  const db = {
    execAsync: async (sql: string) => raw.exec(sql),
    runAsync: async (sql: string, ...params: Params) => {
      const result = raw.prepare(sql).run(...params);
      return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
    },
    getFirstAsync: async (sql: string, ...params: Params) => raw.prepare(sql).get(...params) ?? null,
    getAllAsync: async (sql: string, ...params: Params) => raw.prepare(sql).all(...params),
    withTransactionAsync: async (task: () => Promise<void>) => {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  } as unknown as Db;

  await migrate(db, schema);
  return db;
}
