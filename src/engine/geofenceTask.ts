import { motion, openAt } from './eligibility';
import { and, eq, gt } from 'drizzle-orm';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { database } from '../db/database';
import { activeTargets, claimAlert, getRadar, releaseFailedAlert } from '../db/reminders';
import { cachedPois } from '../db/schema';
import { ANCHOR, CHANNEL, refreshRadar, TASK } from './geofenceManager';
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
  const store = !id.startsWith("pin/");
  const fix = store ? await Location.getLastKnownPositionAsync({ maxAge: 30000, requiredAccuracy: 100 }).catch(() => null) : null;
  if (!getRadar(db).enabled || motion(fix?.coords.speed) === "fast") return;
  const now = Date.now();
  const places = db.select().from(cachedPois).where(and(eq(cachedPois.osmId, id), gt(cachedPois.expiresAt, now))).all();
  if (store && openAt(places[0]?.openingHours, new Date(now)) === false) return;
  const site = sitesFor(activeTargets(db), places).get(id);
  if (!site) return;
  const claimed = [...site.itemIds].filter(itemId => claimAlert(db, itemId, now));
  if (!claimed.length) return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: claimed.length === 1 ? 'A reminder is nearby' : `${claimed.length} reminders nearby`,
        body: 'Open PinMinder to see what you saved.',
        data: claimed.length === 1 ? { itemId: claimed[0] } : {},
      },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
    });
  } catch (reason) {
    for (const itemId of claimed) releaseFailedAlert(db, itemId, now);
    throw reason;
  }
});
