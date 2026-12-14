import { spatialMigration } from './migrations/spatial';
import { getRandomBytesAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { openDatabaseSync } from 'expo-sqlite';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { initialMigration } from './migrations/initial';
import * as schema from './schema';

const KEY_NAME = 'pinminder.sqlite.key.v1';
const keyOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

async function openStore() {
  const savedKey = await SecureStore.getItemAsync(KEY_NAME, keyOptions);
  const key = savedKey ?? Array.from(await getRandomBytesAsync(32), byte => byte.toString(16).padStart(2, '0')).join('');
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('The device could not unlock your reminders.');
  const native = openDatabaseSync('pinminder.db');
  try {
    const cipher = native.getFirstSync<{ cipher_version: string }>('PRAGMA cipher_version');
    if (!cipher?.cipher_version) throw new Error('Install a PinMinder native build with SQLCipher to save reminders.');
    native.execSync(`PRAGMA key = "x'${key}'"`);
    const version = native.getFirstSync<{ user_version: number }>('PRAGMA user_version')!.user_version;
    if (version > 2) throw new Error('Update PinMinder to read this database.');
    if (!savedKey) await SecureStore.setItemAsync(KEY_NAME, key, keyOptions);
    native.execSync('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    if (version === 0) native.withTransactionSync(() => native.execSync(initialMigration));
    if (version < 2) native.withTransactionSync(() => native.execSync(spatialMigration));
    return drizzle(native, { schema });
  } catch (error) {
    native.closeSync();
    throw error;
  }
}

export type Database = Awaited<ReturnType<typeof openStore>>;
let pending: Promise<Database> | undefined;

export function database(): Promise<Database> {
  return pending ??= openStore().catch(error => {
    pending = undefined;
    throw error;
  });
}
