import { confirmNearbyAlerts } from '../src/components/locationConsent';
import { eq } from 'drizzle-orm';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { database } from '../src/db/database';
import { addReminder, getRadar, type Draft } from '../src/db/reminders';
import { items } from '../src/db/schema';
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
  getBackgroundPermissionsAsync: jest.fn(), requestForegroundPermissionsAsync: jest.fn(), requestBackgroundPermissionsAsync: jest.fn(),
  startGeofencingAsync: jest.fn(), stopGeofencingAsync: jest.fn(),
}));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 }, IosAuthorizationStatus: { PROVISIONAL: 3 },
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
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue(allowed);
  jest.mocked(Location.requestBackgroundPermissionsAsync).mockResolvedValue(allowed);
  jest.mocked(Location.getBackgroundPermissionsAsync).mockResolvedValue(allowed);
  jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValue({ granted: true } as Notifications.NotificationPermissionsStatus);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue({ coords: { latitude: 0, longitude: 0 } } as Location.LocationObject);
  jest.mocked(Location.hasStartedGeofencingAsync).mockResolvedValue(false);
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

test('an anchor exit requests a fresh fix and replaces the old anchor', async () => {
  addReminder(store.db, draft);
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
  expect(await refreshRadar()).toMatch(/in a minute/);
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
    addReminder(store.db, draft);
    let deliver!: (fix: Location.LocationObject) => void;
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValueOnce(null);
    jest.mocked(Location.getCurrentPositionAsync).mockReturnValueOnce(new Promise(resolve => { deliver = resolve; }));
    const waiting = setMonitoring(true);
    await jest.advanceTimersByTimeAsync(7000);
    expect(await waiting).toMatch(/tap Refresh/);
    expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
    expect(await refreshRadar()).toMatch(/Watching 1 place/);
    deliver({ coords: { latitude: 20, longitude: 20 } } as Location.LocationObject);
    await jest.advanceTimersByTimeAsync(1);
    expect(Location.startGeofencingAsync).toHaveBeenCalledTimes(1);
    expect(getRadar(store.db)).toMatchObject({ anchorLat: 0, anchorLon: 0 });
  } finally {
    jest.useRealTimers();
  }
});

test('switching off during a stalled location read immediately cancels the refresh', async () => {
  addReminder(store.db, draft);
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
