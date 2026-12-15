import { motion } from './eligibility';
import { eq } from 'drizzle-orm';
import * as Location from 'expo-location';
import { AlertSettingsError, notificationBlocker } from './alerts';
import { confirmNearbyAlerts } from '../components/locationConsent';
import { database } from '../db/database';
import { activeTargets, cachedPlaces, getRadar, saveLookup } from '../db/reminders';
import { lookups, radar } from '../db/schema';
import { buildQuery, CACHE_TTL, fetchPlaces, REQUEST_INTERVAL, searchBoxes } from './overpassClient';
import { ANCHOR_RADIUS, distance, MAX_SITES, nearestSites, PASS_BY_RADIUS, sitesFor, type Point, type Site } from './places';

export const TASK = 'pinminder-geofences-v1';
export const ANCHOR = 'anchor';

function requirePrecise(permission: Location.LocationPermissionResponse) {
  if (!permission.granted || (permission.android && permission.android.accuracy !== 'fine') || permission.ios?.accuracy === 'reduced') {
    throw new AlertSettingsError('Allow precise location in Settings to enable nearby alerts.');
  }
}

function entryRegion({ latitude, longitude, id }: Site, speed?: number | null): Location.LocationRegion {
  const walking = !id.startsWith('pin/') && motion(speed) === 'walking';
  return { latitude, longitude, identifier: id, radius: walking ? 200 : PASS_BY_RADIUS, notifyOnEnter: true, notifyOnExit: false };
}

type LookupState = 'ready' | 'unavailable' | { retryAt: number };
async function summary(count: number, lookupState: LookupState = 'ready') {
  if (!await Location.hasStartedGeofencingAsync(TASK)) return 'Monitoring has not started. Tap Refresh to try again.';
  const watching = count > 0 ? `Watching ${count} ${count === 1 ? 'place' : 'places'}.` : '';
  if (typeof lookupState === 'object') {
    const seconds = Math.ceil((lookupState.retryAt - Date.now()) / 1000);
    const wait = seconds > 0 ? ` in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}` : '';
    const retry = `Tap Refresh${wait} to search for stores.`;
    return watching ? `${watching} ${retry}` : retry;
  }
  if (lookupState === 'unavailable') {
    return watching ? `${watching} Store search unavailable. Using saved places.` : 'Store search unavailable. Check your connection and tap Refresh.';
  }
  return watching || 'No matching places found nearby. Try another store or save one spot.';
}

// Expo's one-shot native request can outlive the screen. Only use a result
// while this refresh is active, even if the OS delivers a fix much later.
async function currentPoint(fresh: boolean, signal?: AbortSignal) {
  let cancel!: () => void;
  const cancelled = new Promise<null>(resolve => { cancel = () => resolve(null); });
  const timeout = setTimeout(cancel, fresh ? 25_000 : 7_000);
  signal?.addEventListener('abort', cancel);
  let finished = false;
  async function locate() {
    const last = fresh ? null : await Location.getLastKnownPositionAsync({ maxAge: 30_000, requiredAccuracy: 250 });
    if (finished || signal?.aborted) return null;
    return last ?? Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  }
  try {
    const fix = await Promise.race([locate(), cancelled]);
    if (!fix || signal?.aborted) return null;
    return { speed: fix.coords.speed, latitude: fix.coords.latitude, longitude: fix.coords.longitude };
  } finally {
    finished = true;
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}

export async function getCurrentPin(): Promise<Point> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) throw new Error('Allow location access or enter the coordinates yourself.');
  const pin = await currentPoint(false);
  if (!pin) throw new Error('Location unavailable. Enter coordinates manually or try again.');
  return pin;
}

let lookup: AbortController | undefined;

export async function setMonitoring(enabled: boolean, onChange?: (value: boolean) => void) {
  const db = await database();
  if (enabled) {
    if (!(await confirmNearbyAlerts())) return 'Nearby alerts are off.';
    const blocked = await notificationBlocker(true);
    if (blocked) throw new AlertSettingsError(blocked);
    requirePrecise(await Location.requestForegroundPermissionsAsync());
    const background = await Location.requestBackgroundPermissionsAsync();
    if (!background.granted) throw new AlertSettingsError('Set location to Always or Allow all the time in Settings to enable nearby alerts.');
  }
  db.update(radar).set({ enabled }).where(eq(radar.id, 1)).run();
  if (!enabled) lookup?.abort();
  onChange?.(enabled);
  return refreshRadar();
}

async function reconcile(anchorExited: boolean): Promise<string> {
  const db = await database();
  const state = getRadar(db);
  const targets = activeTargets(db);
  if (!state.enabled || targets.length === 0) {
    if (await Location.hasStartedGeofencingAsync(TASK)) await Location.stopGeofencingAsync(TASK);
    db.update(radar).set({ anchorLat: null, anchorLon: null }).where(eq(radar.id, 1)).run();
    return state.enabled ? 'Add an active reminder to monitor a place.' : 'Nearby alerts are off.';
  }
  const blocked = await notificationBlocker();
  if (blocked) throw new AlertSettingsError(blocked);
  requirePrecise(await Location.getForegroundPermissionsAsync());
  if (!(await Location.getBackgroundPermissionsAsync()).granted) {
    throw new AlertSettingsError('Restore background location in Settings to resume nearby alerts.');
  }
  if (!await Location.hasServicesEnabledAsync()) return 'Turn on device location, then tap Refresh.';
  if (!getRadar(db).enabled) return 'Nearby alerts are off.';

  // No position or moving search area is needed when every saved pin fits.
  // Count distinct regions, since several reminders can share one pin.
  if (targets.every(target => target.targetType === 'EXACT_PIN')) {
    const pins = sitesFor(targets, []);
    if (pins.size > 0 && pins.size <= MAX_SITES) {
      await Location.startGeofencingAsync(TASK, Array.from(pins.values(), pin => entryRegion(pin)));
      db.update(radar).set({ anchorLat: null, anchorLon: null }).where(eq(radar.id, 1)).run();
      return summary(pins.size);
    }
  }
  const controller = new AbortController();
  lookup = controller;
  const point = await currentPoint(anchorExited, controller.signal).finally(() => { lookup = undefined; });
  if (controller.signal.aborted || !getRadar(db).enabled) return 'Nearby alerts are off.';
  if (!point) return 'Location unavailable. Check GPS and tap Refresh.';
  const { speed, ...here } = point;
  const previous = state.anchorLat !== null && state.anchorLon !== null
    ? { latitude: state.anchorLat, longitude: state.anchorLon } : null;
  const anchor = !anchorExited && previous && distance(here, previous) < ANCHOR_RADIUS ? previous : here;
  const query = buildQuery(anchor, activeTargets(db));
  const now = Date.now();
  // Establish offline coverage before waiting on a slow store lookup.
  const register = async (currentTargets: ReturnType<typeof activeTargets>) => {
    const places = cachedPlaces(db, Date.now(), searchBoxes(anchor));
    const sites = nearestSites(here, sitesFor(currentTargets, places).values());
    const regions: Location.LocationRegion[] = [
      { ...anchor, identifier: ANCHOR, radius: ANCHOR_RADIUS, notifyOnEnter: false, notifyOnExit: true },
      ...sites.map(site => entryRegion(site, speed)),
    ];
    await Location.startGeofencingAsync(TASK, regions);
    db.update(radar).set({ anchorLat: anchor.latitude, anchorLon: anchor.longitude }).where(eq(radar.id, 1)).run();
    return sites.length;
  };
  let lookupState: LookupState = 'ready';
  const coverage = query && db.select().from(lookups).where(eq(lookups.query, query)).get();
  if (query && (!coverage || coverage.expiresAt <= now)) {
    if (state.lastAttemptAt !== null && now - state.lastAttemptAt < REQUEST_INTERVAL) {
      lookupState = { retryAt: state.lastAttemptAt + REQUEST_INTERVAL };
    } else {
      const local = activeTargets(db);
      if (local.some(t => t.targetType === 'EXACT_PIN') || cachedPlaces(db, now, searchBoxes(anchor)).length) {
        await register(local);
        if (!getRadar(db).enabled) return 'Nearby alerts are off.';
      }
      db.update(radar).set({ lastAttemptAt: now }).where(eq(radar.id, 1)).run();
      try {
        lookup = new AbortController();
        const places = await fetchPlaces(query, lookup);
        saveLookup(db, query, places, now, now + CACHE_TTL);
      } catch {
        lookupState = 'unavailable';
      } finally {
        lookup = undefined;
      }
    }
  }
  // Permission or list changes can arrive while the network request is in flight.
  if (!getRadar(db).enabled) return 'Nearby alerts are off.';
  const currentTargets = activeTargets(db);
  if (!currentTargets.length) return reconcile(false);
  const count = await register(currentTargets);
  return summary(count, lookupState);
}

// Expo replaces the entire native list. Apply refreshes in order when several edits arrive.
let queue = Promise.resolve<unknown>(undefined);
let pending: Promise<string> | undefined;
let needsFreshAnchor = false;
export function refreshRadar(anchorExited = false): Promise<string> {
  needsFreshAnchor ||= anchorExited;
  if (pending) return pending;
  const next = queue.then(() => {
    pending = undefined;
    const fresh = needsFreshAnchor;
    needsFreshAnchor = false;
    return reconcile(fresh);
  });
  pending = next;
  queue = next.catch(() => undefined);
  return next;
}
