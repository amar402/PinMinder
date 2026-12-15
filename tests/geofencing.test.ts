import { confirmNearbyAlerts } from '../src/components/locationConsent';
import { eq } from 'drizzle-orm';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { database } from '../src/db/database';
import { addReminder, getRadar, listReminders, updateReminder, setReminderCooldown, type Draft } from '../src/db/reminders';
import { items } from '../src/db/schema';
import { AlertSettingsError, sendTestAlert } from '../src/engine/alerts';
import { ANCHOR, getCurrentPin, refreshRadar, setMonitoring, TASK } from '../src/engine/geofenceManager';
import { fetchPlaces } from '../src/engine/overpassClient';
import '../src/engine/geofenceTask';
import { testStore } from './storeHarness';

jest.mock('../src/components/locationConsent', () => ({ confirmNearbyAlerts: jest.fn() }));
jest.mock('../src/db/database', () => ({ database: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 }, GeofencingEventType: { Enter: 1, Exit: 2 },
  getLastKnownPositionAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), hasStartedGeofencingAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(), getForegroundPermissionsAsync: jest.fn(),
  getBackgroundPermissionsAsync: jest.fn(), requestForegroundPermissionsAsync: jest.fn(), requestBackgroundPermissionsAsync: jest.fn(),
  startGeofencingAsync: jest.fn(), stopGeofencingAsync: jest.fn(),
}));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { NONE: 2, DEFAULT: 5 }, IosAuthorizationStatus: { PROVISIONAL: 3 },
  getPermissionsAsync: jest.fn(), getNotificationChannelAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(), setNotificationChannelAsync: jest.fn(),
  setNotificationHandler: jest.fn(), scheduleNotificationAsync: jest.fn(),
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('../src/engine/overpassClient', () => ({ ...jest.requireActual('../src/engine/overpassClient'), fetchPlaces: jest.fn() }));

const handleRegion = (TaskManager.defineTask as jest.Mock).mock.calls[0]![1] as (event: { data: { region: { identifier: string }; eventType: number } }) => Promise<void>;
const enter = (id: string) => handleRegion({ data: { eventType: Location.GeofencingEventType.Enter, region: { identifier: id } } });
const draft: Draft = { title: 'Notebook', notes: '', sourceUrl: '', jpeg: null, targetType: 'EXACT_PIN', targetValue: '0,0' };
let store: ReturnType<typeof testStore>;
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(confirmNearbyAlerts).mockResolvedValue(true);
  store = testStore();
  jest.mocked(database).mockResolvedValue(store.db);
  const allowed = { granted: true } as Location.LocationPermissionResponse;
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(allowed);
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: true } as Notifications.NotificationPermissionsStatus);
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue(allowed);
  jest.mocked(Location.requestBackgroundPermissionsAsync).mockResolvedValue(allowed);
  jest.mocked(Location.getBackgroundPermissionsAsync).mockResolvedValue(allowed);
  jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValue({ granted: true } as Notifications.NotificationPermissionsStatus);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue({ coords: { latitude: 0, longitude: 0 } } as Location.LocationObject);
  let registered = false;
  jest.mocked(Location.startGeofencingAsync).mockImplementation(async () => { registered = true; });
  jest.mocked(Location.stopGeofencingAsync).mockImplementation(async () => { registered = false; });
  jest.mocked(Location.hasStartedGeofencingAsync).mockImplementation(async () => registered);
});
afterEach(() => store.sqlite.close());

test('pin-only monitoring registers one exit anchor and at most 15 places without a network call', async () => {
  for (let i = 0; i < 20; i++) addReminder(store.db, { ...draft, targetValue: '0,' + i });
  await setMonitoring(true);
  const regions = jest.mocked(Location.startGeofencingAsync).mock.calls[0]![1] ?? [];
  expect(regions).toHaveLength(16);
  expect(regions[0]).toMatchObject({ identifier: ANCHOR, notifyOnExit: true, notifyOnEnter: false, radius: 5000 });
  expect(regions[1]).toMatchObject({ identifier: 'pin/0,0', radius: 500 });
  expect(fetchPlaces).not.toHaveBeenCalled();
  jest.mocked(Location.hasStartedGeofencingAsync).mockResolvedValue(true);
  await setMonitoring(false);
  expect(Location.stopGeofencingAsync).toHaveBeenCalledWith(TASK);
  expect(getRadar(store.db)).toMatchObject({ enabled: false, anchorLat: null });
});

test('denied background permission keeps monitoring off and avoids store lookups', async () => {
  addReminder(store.db, { ...draft, targetType: 'BRAND', targetValue: 'Best Buy' });
  jest.mocked(Location.requestBackgroundPermissionsAsync).mockResolvedValue({ granted: false } as Location.LocationPermissionResponse);
  await expect(setMonitoring(true)).rejects.toThrow(/Settings/);
  expect(getRadar(store.db).enabled).toBe(false);
  expect(fetchPlaces).not.toHaveBeenCalled();
  expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
});

test('an empty cache reports a failed search, the remaining retry wait, and a completed empty search', async () => {
  const startedAt = Date.now();
  const clock = jest.spyOn(Date, 'now').mockReturnValue(startedAt);
  try {
    addReminder(store.db, { ...draft, targetType: 'BRAND', targetValue: 'Best Buy' });
    jest.mocked(fetchPlaces).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
    await expect(setMonitoring(true)).resolves.toBe('Store search unavailable. Check your connection and tap Refresh.');

    clock.mockReturnValue(startedAt + 10_501);
    await expect(refreshRadar()).resolves.toBe('Tap Refresh in 50 seconds to search for stores.');
    clock.mockReturnValue(startedAt + 59_999);
    await expect(refreshRadar()).resolves.toBe('Tap Refresh in 1 second to search for stores.');
    expect(fetchPlaces).toHaveBeenCalledTimes(1);

    clock.mockReturnValue(startedAt + 60_000);
    await expect(refreshRadar()).resolves.toBe('No matching places found nearby. Try another store or save one spot.');
    expect(fetchPlaces).toHaveBeenCalledTimes(2);
  } finally {
    clock.mockRestore();
  }
});

test('an anchor exit requests a fresh fix and replaces the old anchor', async () => {
  for (let i = 0; i < 16; i++) addReminder(store.db, { ...draft, targetValue: '0,' + i });
  await setMonitoring(true);
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue({ coords: { latitude: 0.06, longitude: 0.04 } } as Location.LocationObject);
  await handleRegion({ data: { eventType: Location.GeofencingEventType.Exit, region: { identifier: ANCHOR } } });
  expect(getRadar(store.db)).toMatchObject({ anchorLat: 0.06, anchorLon: 0.04 });
  expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
});

test('empty store responses are reused when refreshing the same anchor', async () => {
  addReminder(store.db, { ...draft, targetType: 'BRAND', targetValue: 'Best Buy' });
  jest.mocked(fetchPlaces).mockResolvedValueOnce([]);
  await setMonitoring(true);
  await refreshRadar();
  expect(fetchPlaces).toHaveBeenCalledTimes(1);
  expect(Location.startGeofencingAsync).toHaveBeenLastCalledWith(TASK, [expect.objectContaining({ identifier: ANCHOR })]);
});

test('lookup failure still arms exact pins and rate-limits retries', async () => {
  addReminder(store.db, draft);
  addReminder(store.db, { ...draft, targetType: 'BRAND', targetValue: 'Best Buy' });
  jest.mocked(fetchPlaces).mockRejectedValueOnce(new Error('offline'));
  expect(await setMonitoring(true)).toMatch(/Using saved places/);
  expect(await refreshRadar()).toMatch(/^Watching 1 place\. Tap Refresh in \d+ seconds? to search for stores\.$/);
  expect(fetchPlaces).toHaveBeenCalledTimes(1);
  expect(Location.startGeofencingAsync).toHaveBeenLastCalledWith(TASK, expect.arrayContaining([expect.objectContaining({ identifier: 'pin/0,0' })]));
});

test('native entries retry after delivery failure, suppress duplicates, and ignore completed items', async () => {
  const id = addReminder(store.db, draft);
  await setMonitoring(true);
  jest.mocked(Notifications.scheduleNotificationAsync).mockRejectedValueOnce(new Error('unavailable'));
  await expect(enter('pin/0,0')).rejects.toThrow('unavailable');
  await enter('pin/0,0'); await enter('pin/0,0');
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenLastCalledWith(expect.objectContaining({
    content: expect.objectContaining({ data: { itemId: id }, title: 'A reminder is nearby' }),
  }));
  store.db.update(items).set({ status: 'COMPLETED', lastTriggeredAt: null }).where(eq(items.id, id)).run();
  await enter('pin/0,0');
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
});

test('reminders at the same pin become eligible again at their own intervals', async () => {
  const hourly = addReminder(store.db, { ...draft, cooldownHours: 1 });
  addReminder(store.db, draft);
  await setMonitoring(true);
  const firstArrival = Date.now();
  const clock = jest.spyOn(Date, 'now').mockReturnValue(firstArrival);
  try {
    await enter('pin/0,0');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenLastCalledWith(expect.objectContaining({
      content: expect.objectContaining({ title: '2 reminders nearby' }),
    }));
    clock.mockReturnValue(firstArrival + 3_600_000 - 1);
    await enter('pin/0,0');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(firstArrival + 3_600_000);
    await enter('pin/0,0');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenLastCalledWith(expect.objectContaining({
      content: expect.objectContaining({ data: { itemId: hourly } }),
    }));
  } finally {
    clock.mockRestore();
  }
});

test('a failed repeat alert preserves the last successful arrival when the interval increases', async () => {
  const itemId = addReminder(store.db, { ...draft, cooldownHours: 1 });
  await setMonitoring(true);
  const hour = 3_600_000;
  const firstArrival = Date.now();
  const clock = jest.spyOn(Date, 'now').mockReturnValue(firstArrival);
  const schedule = jest.mocked(Notifications.scheduleNotificationAsync);
  try {
    await enter('pin/0,0');
    expect(schedule).toHaveBeenCalledTimes(1);

    clock.mockReturnValue(firstArrival + hour);
    schedule.mockRejectedValueOnce(new Error('unavailable'));
    await expect(enter('pin/0,0')).rejects.toThrow('unavailable');

    setReminderCooldown(store.db, itemId, 168);
    clock.mockReturnValue(firstArrival + 2 * hour);
    await enter('pin/0,0');
    expect(schedule).toHaveBeenCalledTimes(2);

    clock.mockReturnValue(firstArrival + 168 * hour);
    await enter('pin/0,0');
    expect(schedule).toHaveBeenCalledTimes(3);
    expect(schedule).toHaveBeenLastCalledWith(expect.objectContaining({
      content: expect.objectContaining({ data: { itemId } }),
    }));
  } finally {
    clock.mockRestore();
  }
});

test('closed and fast entries leave the cooldown available for a walking visit', async () => {
  addReminder(store.db, { ...draft, targetType: 'BRAND', targetValue: 'Best Buy' });
  const location = (speed: number) => ({ coords: { latitude: 0, longitude: 0, speed } } as Location.LocationObject);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(location(1));
  jest.mocked(fetchPlaces).mockResolvedValueOnce([{ osmId:'node/1', name:'Best Buy', category:'shop=electronics',
    latitude:0, longitude:0, brand:null, openingHours:'off' }]);
  await setMonitoring(true);
  expect(jest.mocked(Location.startGeofencingAsync).mock.calls[0]![1]?.[1]?.radius).toBe(200);
  await enter('node/1');
  store.sqlite.exec("UPDATE cached_pois SET opening_hours='24/7'");
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValueOnce(location(8));
  await enter('node/1');
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  await enter('node/1');
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
});

test('an exact pin is armed before a slow lookup and queued refreshes coalesce', async () => {
  addReminder(store.db, draft);
  addReminder(store.db, {...draft, targetType: 'BRAND', targetValue: 'Best Buy'});
  let finish!: () => void;
  const delayed = new Promise<[]>(resolve => { finish = () => resolve([]); });
  let started!: () => void;
  const lookup = new Promise<void>(resolve => { started = resolve; });
  jest.mocked(fetchPlaces).mockImplementationOnce(() => { started(); return delayed; });
  const enabling = setMonitoring(true);
  await lookup;
  expect(Location.startGeofencingAsync).toHaveBeenCalledWith(TASK,
    expect.arrayContaining([expect.objectContaining({ identifier: 'pin/0,0' })]));
  const first = refreshRadar();
  expect(refreshRadar()).toBe(first);
  finish();
  await Promise.all([enabling, first]);
  expect(fetchPlaces).toHaveBeenCalledTimes(1);
});

test('a missing location releases the refresh queue and a late fix cannot overwrite the retry', async () => {
  jest.useFakeTimers();
  try {
    for (let i = 0; i < 16; i++) addReminder(store.db, { ...draft, targetValue: '0,' + i });
    let deliver!: (fix: Location.LocationObject) => void;
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValueOnce(null);
    jest.mocked(Location.getCurrentPositionAsync).mockReturnValueOnce(new Promise(resolve => { deliver = resolve; }));
    const waiting = setMonitoring(true);
    await jest.advanceTimersByTimeAsync(7000);
    expect(await waiting).toMatch(/tap Refresh/);
    expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
    expect(await refreshRadar()).toMatch(/Watching 15 places/);
    deliver({ coords: { latitude: 20, longitude: 20 } } as Location.LocationObject);
    await jest.advanceTimersByTimeAsync(1);
    expect(Location.startGeofencingAsync).toHaveBeenCalledTimes(1);
    expect(getRadar(store.db)).toMatchObject({ anchorLat: 0, anchorLon: 0 });
  } finally {
    jest.useRealTimers();
  }
});

test('switching off during a stalled location read immediately cancels the refresh', async () => {
  addReminder(store.db, { ...draft, targetType: 'CATEGORY', targetValue: 'Electronics' });
  let ready!: () => void;
  const started = new Promise<void>(resolve => { ready = resolve; });
  let finish!: () => void;
  jest.mocked(Location.getLastKnownPositionAsync).mockImplementationOnce(() => {
    ready();
    return new Promise(resolve => { finish = () => resolve(null); });
  });
  const enabling = setMonitoring(true);
  await started;
  expect(await setMonitoring(false)).toMatch(/off/);
  expect(await enabling).toMatch(/off/);
  finish();
  await Promise.resolve();
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
});

test('pin capture returns to manual entry when the last known position never arrives', async () => {
  jest.useFakeTimers();
  try {
    jest.mocked(Location.getLastKnownPositionAsync).mockReturnValueOnce(new Promise(() => {}));
    const result = expect(getCurrentPin()).rejects.toThrow(/Enter coordinates/);
    await jest.advanceTimersByTimeAsync(7000);
    await result;
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
    await expect(getCurrentPin()).resolves.toMatchObject({ latitude: 0, longitude: 0 });
  } finally {
    jest.useRealTimers();
  }
});


test('declining the disclosure keeps monitoring off without requesting native permissions', async () => {
  addReminder(store.db, draft);
  jest.mocked(confirmNearbyAlerts).mockResolvedValueOnce(false);
  expect(await setMonitoring(true)).toMatch(/off/);
  expect(getRadar(store.db).enabled).toBe(false);
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(Location.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
});

test('a registration request alone cannot produce a watching status', async () => {
  addReminder(store.db, draft);
  jest.mocked(Location.hasStartedGeofencingAsync).mockResolvedValueOnce(false);
  await expect(setMonitoring(true)).resolves.toMatch(/Monitoring has not started/);
  await expect(refreshRadar()).resolves.toBe('Watching 1 place.');
});

test('15 distinct saved pins skip all location fixes, store requests and the exit anchor', async () => {
  for (let i = 0; i < 15; i++) addReminder(store.db, { ...draft, targetValue: '0,' + i });
  addReminder(store.db, { ...draft, targetValue: '0.0,0.0' });
  expect(await setMonitoring(true)).toBe('Watching 15 places.');
  expect(Location.getLastKnownPositionAsync).not.toHaveBeenCalled();
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  expect(fetchPlaces).not.toHaveBeenCalled();
  const regions = jest.mocked(Location.startGeofencingAsync).mock.calls[0]![1]!;
  expect(regions).toHaveLength(15);
  expect(regions.every(r => r.identifier?.startsWith('pin/') && r.radius === 500 && r.notifyOnEnter && !r.notifyOnExit)).toBe(true);
  await enter('pin/0,0');
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
    content: expect.objectContaining({ title: '2 reminders nearby', data: {} }),
  }));
});

test('removing the last store replaces the search area with just the remaining pin', async () => {
  addReminder(store.db, draft);
  const brand = addReminder(store.db, { ...draft, targetType: 'BRAND', targetValue: 'Best Buy' });
  jest.mocked(fetchPlaces).mockResolvedValueOnce([]);
  await setMonitoring(true);
  expect(getRadar(store.db).anchorLat).toBe(0);
  store.db.delete(items).where(eq(items.id, brand)).run();
  expect(await refreshRadar()).toBe('Watching 1 place.');
  expect(getRadar(store.db)).toMatchObject({ anchorLat: null, anchorLon: null });
  expect(Location.startGeofencingAsync).toHaveBeenLastCalledWith(TASK, [
    expect.objectContaining({ identifier: 'pin/0,0' }),
  ]);
});

test('a test alert opens the selected item without revealing it or using location or cooldown', async () => {
  const itemId = addReminder(store.db, draft);
  await sendTestAlert(itemId);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
    content: { title: 'PinMinder test alert', body: 'Tap to open your reminder. This test skips location.', data: { itemId } },
  }));
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(Location.getLastKnownPositionAsync).not.toHaveBeenCalled();
  expect(getRadar(store.db).enabled).toBe(false);
  await setMonitoring(true);
  await enter('pin/0,0');
  await sendTestAlert(itemId);
  await enter('pin/0,0');
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(3);
});

test('a test alert explains denied permission without requesting location', async () => {
  jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValueOnce({ granted: false } as Notifications.NotificationPermissionsStatus);
  await expect(sendTestAlert('example')).rejects.toThrow(AlertSettingsError);
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});

test('revoked notification permission blocks refresh and preserves the next entry', async () => {
  addReminder(store.db, draft);
  await setMonitoring(true);
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: false } as Notifications.NotificationPermissionsStatus);
  await expect(refreshRadar()).rejects.toThrow(/notifications/);
  await enter('pin/0,0');
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: true } as Notifications.NotificationPermissionsStatus);
  await enter('pin/0,0');
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
});

test.each([{ android: { accuracy: 'coarse' } }, { ios: { accuracy: 'reduced' } }])(
  'refresh reports lost precision before relaying a store search (%j)', async details => {
    addReminder(store.db, { ...draft, targetType: 'BRAND', targetValue: 'Best Buy' });
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValueOnce({ granted: true, ...details } as Location.LocationPermissionResponse);
    await expect(setMonitoring(true)).rejects.toThrow(/precise location/);
    expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
    expect(fetchPlaces).not.toHaveBeenCalled();
  },
);

test('disabled device location cannot produce a watching status and recovers on refresh', async () => {
  addReminder(store.db, draft);
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValueOnce(false);
  expect(await setMonitoring(true)).toMatch(/Turn on device location/);
  expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
  expect(await refreshRadar()).toBe('Watching 1 place.');
});

describe('entry order', () => {
  const bestBuy = { osmId: 'node/1', name: 'Best Buy', category: 'shop=electronics', latitude: 0, longitude: 0, brand: null };
  const watchStore = async (openingHours: string, reminders = 1) => {
    const ids = Array.from({ length: reminders }, () => addReminder(store.db, { ...draft, targetType: 'BRAND', targetValue: 'Best Buy' }));
    jest.mocked(fetchPlaces).mockResolvedValueOnce([{ ...bestBuy, openingHours }]);
    await setMonitoring(true);
    jest.clearAllMocks();
    return ids;
  };
  const triggered = (ids: string[]) => ids.map(id => store.db.select().from(items).where(eq(items.id, id)).get()!.lastTriggeredAt);

  test.each([1, 2])('rechecks %i store reminders after a pending location fix', async count => {
    const ids = await watchStore('24/7', count);
    let finish!: () => void;
    jest.mocked(Location.getLastKnownPositionAsync).mockImplementationOnce(() =>
      new Promise(resolve => { finish = () => resolve(null); }));
    const entry = enter('node/1');
    await new Promise(resolve => setImmediate(resolve));
    const edited = listReminders(store.db).find(item => item.id === ids[0])!;
    updateReminder(store.db, edited, { ...draft, targetType: 'BRAND', targetValue: 'Walmart' });
    finish();
    await entry;
    expect(triggered(ids)[0]).toBeNull();
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(count - 1);
    if (count === 2) {
      expect(triggered(ids)[1]).toEqual(expect.any(Number));
      expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
        content: expect.objectContaining({ data: { itemId: ids[1] } }),
      }));
    }
  });

  test('a closed store skips the location fix', async () => {
    await watchStore('off');
    await enter('node/1');
    expect(Location.getLastKnownPositionAsync).not.toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  test('a region without an active reminder skips the location fix', async () => {
    await watchStore('24/7');
    await enter('node/999');
    expect(Location.getLastKnownPositionAsync).not.toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  test('two reminders at one store produce one notification and two claims', async () => {
    const ids = await watchStore('24/7', 2);
    await enter('node/1');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(triggered(ids).every(at => typeof at === 'number')).toBe(true);
  });

  test('a failed delivery releases every claim', async () => {
    const ids = await watchStore('24/7', 2);
    jest.mocked(Notifications.scheduleNotificationAsync).mockRejectedValueOnce(new Error('unavailable'));
    await expect(enter('node/1')).rejects.toThrow('unavailable');
    expect(triggered(ids)).toEqual([null, null]);
  });

  test('switching alerts off during the location fix prevents the alert', async () => {
    const ids = await watchStore('24/7');
    let finish!: () => void;
    jest.mocked(Location.getLastKnownPositionAsync).mockImplementationOnce(() =>
      new Promise(resolve => { finish = () => resolve({ coords: { latitude: 0, longitude: 0, speed: 1 } } as Location.LocationObject); }));
    const entry = enter('node/1');
    await new Promise(resolve => setImmediate(resolve));
    await setMonitoring(false);
    finish();
    await entry;
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(triggered(ids)).toEqual([null]);
  });
});
