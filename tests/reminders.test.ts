import { eq } from 'drizzle-orm';
import { activeTargets, addReminder, cachedPlaces, claimAlert, listReminders, releaseFailedAlert, saveLookup, setReminderCooldown, type Draft } from '../src/db/reminders';
import { items } from '../src/db/schema';
import { testStore } from './storeHarness';

jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
const draft: Draft = { title: ' Pullover ', notes: 'Size M', sourceUrl: '', targetType: 'EXACT_PIN', targetValue: ' 0.0,2.50 ', jpeg: 'jpeg-data' };
let store: ReturnType<typeof testStore>;
beforeEach(() => { store = testStore(); });
afterEach(() => store.sqlite.close());

test('persists notes, normalized pin and photo, with cascading deletion', () => {
  const id = addReminder(store.db, draft);
  expect(listReminders(store.db)[0]).toMatchObject({ id, title: 'Pullover', notes: 'Size M', targetValue: '0,2.5', photoId: id });
  store.db.delete(items).where(eq(items.id, id)).run();
  for (const table of ['items', 'item_targets', 'item_photos']) {
    expect(store.sqlite.prepare('SELECT count(*) AS n FROM ' + table).get()).toEqual({ n: 0 });
  }
});

test('invalid drafts never leave partial rows', () => {
  for (const patch of [{ title: ' ' }, { sourceUrl: 'file:///local' }, { targetValue: '91,2' }, { targetType: 'CATEGORY' as const, targetValue: 'unknown' }]) {
    expect(() => addReminder(store.db, { ...draft, ...patch })).toThrow();
  }
  expect(listReminders(store.db)).toEqual([]);
});

test('cooldown claims are atomic, retryable after a delivery failure, and skip completed reminders', () => {
  const id = addReminder(store.db, draft);
  const now = 1_000_000;
  const first = claimAlert(store.db, id, now)!;
  expect(first).toEqual({ itemId: id, title: 'Pullover', claimedAt: now, previousTriggeredAt: null });
  expect(claimAlert(store.db, id, now + 1)).toBeUndefined();
  releaseFailedAlert(store.db, first);
  const retry = claimAlert(store.db, id, now + 2)!;
  expect(retry.previousTriggeredAt).toBeNull();
  const next = claimAlert(store.db, id, retry.claimedAt + 86_400_000)!;
  expect(next.previousTriggeredAt).toBe(retry.claimedAt);
  releaseFailedAlert(store.db, retry);
  expect(claimAlert(store.db, id, next.claimedAt + 1)).toBeUndefined();
  store.db.update(items).set({ status: 'COMPLETED' }).where(eq(items.id, id)).run();
  expect(activeTargets(store.db)).toEqual([]);
  expect(claimAlert(store.db, id, now + 3 * 86_400_000)).toBeUndefined();
});

test('editing the interval uses the last arrival and persists the new choice', () => {
  const id = addReminder(store.db, draft);
  expect(listReminders(store.db)[0]?.cooldownHours).toBe(24);
  const firstArrival = 1_000_000;
  expect(claimAlert(store.db, id, firstArrival)).toBeTruthy();
  setReminderCooldown(store.db, id, 168);
  expect(listReminders(store.db)[0]?.cooldownHours).toBe(168);
  expect(claimAlert(store.db, id, firstArrival + 24 * 3_600_000)).toBeUndefined();
  setReminderCooldown(store.db, id, 1);
  expect(claimAlert(store.db, id, firstArrival + 24 * 3_600_000)).toBeTruthy();
});

test('cache upserts names, expires rows and records successful empty searches', () => {
  const place = { osmId: 'node/14', latitude: 1, longitude: 2, category: 'shop=clothes', name: 'Shop', brand: null };
  saveLookup(store.db, 'area', [place], 100, 200);
  saveLookup(store.db, 'area', [{ ...place, name: 'Renamed' }], 101, 201);
  expect(cachedPlaces(store.db, 200, [[0, 0, 3, 3]]).map(p => p.name)).toEqual(['Renamed']);
  expect(cachedPlaces(store.db, 200, [[10, 10, 11, 11]])).toEqual([]);
  expect(cachedPlaces(store.db, 201, [[0, 0, 3, 3]])).toEqual([]);
  saveLookup(store.db, 'empty area', [], 202, 302);
  expect(store.sqlite.prepare('SELECT query FROM lookups').all()).toEqual([{ query: 'empty area' }]);
});
