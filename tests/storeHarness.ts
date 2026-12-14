import { spatialMigration } from '../src/db/migrations/spatial';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { initialMigration } from '../src/db/migrations/initial';
import * as schema from '../src/db/schema';

// Exercise production queries against SQLite through the small synchronous Expo driver surface.
export function testStore() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec(initialMigration);
  sqlite.exec(spatialMigration);
  const client = {
    prepareSync(query: string) {
      const statement = sqlite.prepare(query);
      return {
        executeSync(params: SQLInputValue[]) { return statement.run(...params); },
        executeForRawResultSync(params: SQLInputValue[]) {
          statement.setReturnArrays(true);
          return { getAllSync: () => statement.all(...params) };
        },
      };
    },
  };
  return { db: drizzle(client as unknown as SQLiteDatabase, { schema }), sqlite };
}
