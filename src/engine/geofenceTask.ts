import { motion, openAt } from './eligibility';
import { and, eq, gt } from 'drizzle-orm';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { notificationBlocker, sendArrivalAlert } from './alerts';
import { database } from '../db/database';
import { activeTargets, claimAlert, getRadar, releaseFailedAlert } from '../db/reminders';
import { cachedPois } from '../db/schema';
import { ANCHOR, refreshRadar, TASK } from './geofenceManager';
import { sitesFor } from './places';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

type RegionEvent = { eventType: Location.GeofencingEventType; region: Location.LocationRegion };
TaskManager.defineTask<RegionEvent>(TASK, async ({ data, error }) => {
  if (error || !data?.region.identifier) return;
  const id = data.region.identifier;
  const db = await database();
  if (!getRadar(db).enabled) return;
  if (id === ANCHOR) {
    if (data.eventType === Location.GeofencingEventType.Exit) await refreshRadar(true);
    return;
  }
  if (data.eventType !== Location.GeofencingEventType.Enter) return;
  const store = !id.startsWith('pin/');
  const now = Date.now();
  // Read SQLite first. A closed store or a stale region needs no native location call.
  // Exact pins come from the reminder itself, so they skip the place cache.
  const places = store
    ? db.select().from(cachedPois).where(and(eq(cachedPois.osmId, id), gt(cachedPois.expiresAt, now))).all()
    : [];
  if (store && openAt(places[0]?.openingHours, new Date(now)) === false) return;
  if (!sitesFor(activeTargets(db), places).has(id)) return;
  const [fix, blocked] = await Promise.all([
    store ? Location.getLastKnownPositionAsync({ maxAge: 30000, requiredAccuracy: 100 }).catch(() => null) : null,
    // Android may silently discard a notification if its channel was muted.
    // Leave the reminder eligible for the next entry after permission returns.
    notificationBlocker(),
  ]);
  // Alerts can be switched off while the native calls run.
  if (blocked || motion(fix?.coords.speed) === 'fast' || !getRadar(db).enabled) return;
  // One commit for every reminder at this site.
  const claims = db.transaction(tx => {
    // A reminder may have changed stores while the native checks were pending.
    const site = sitesFor(activeTargets(tx), places).get(id);
    return site ? [...site.itemIds].flatMap(itemId => claimAlert(tx, itemId, now) ?? []) : [];
  });
  if (!claims.length) return;
  try {
    await sendArrivalAlert(claims.map(claim => claim.itemId));
  } catch (reason) {
    db.transaction(tx => { for (const claim of claims) releaseFailedAlert(tx, claim); });
    throw reason;
  }
});
