import { openDatabaseSync } from 'expo-sqlite';
import { database } from '../src/db/database';

jest.mock('expo-crypto', () => ({ getRandomBytesAsync: jest.fn() }));
jest.mock('expo-secure-store', () => ({ getItemAsync: async () => 'af'.repeat(32) }));
jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));

test('a build without SQLCipher refuses to write user data and can retry initialization', async () => {
  const native = { getFirstSync: jest.fn(() => null), execSync: jest.fn(), closeSync: jest.fn() };
  jest.mocked(openDatabaseSync).mockReturnValue(native as unknown as ReturnType<typeof openDatabaseSync>);
  await expect(database()).rejects.toThrow('SQLCipher');
  await expect(database()).rejects.toThrow('SQLCipher');
  expect(native.getFirstSync).toHaveBeenCalledWith('PRAGMA cipher_version');
  expect(native.execSync).not.toHaveBeenCalled();
  expect(native.closeSync).toHaveBeenCalledTimes(2);
});
