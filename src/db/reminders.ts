import { and, between, desc, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import { randomUUID } from 'expo-crypto';
import type { CooldownHours } from '../config/cooldowns';
import { categoryTags, parsePin, type Place, type TargetType } from '../engine/places';
import type { Database } from './database';
import type { Bounds } from '../engine/overpassClient';
import { cachedPois, items, itemTargets, lookups, photos, radar } from './schema';

export type Draft = { title: string; notes: string; sourceUrl: string; targetType: TargetType; targetValue: string; jpeg: string | null; cooldownHours?: CooldownHours };

export function addReminder(db: Database, draft: Draft) {
  const title = draft.title.trim();
  let targetValue = draft.targetValue.trim();
  const sourceUrl = draft.sourceUrl.trim();
  if (!title || title.length > 160) throw new Error('Give the reminder a title of 1–160 characters.');
  if (sourceUrl) {
    let url: URL;
    try { url = new URL(sourceUrl); } catch { throw new Error('Enter a full https:// or http:// link.'); }
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) throw new Error('Enter a web link that starts with https:// or http://.');
  }
  if (draft.targetType === 'EXACT_PIN') {
    const pin = parsePin(targetValue);
    if (!pin) throw new Error('Enter a valid latitude and longitude, separated by a comma.');
    targetValue = pin.latitude + ',' + pin.longitude;
  } else if (draft.targetType === 'CATEGORY') {
    if (!categoryTags(targetValue).length) throw new Error('Choose a store type.');
  } else if (!targetValue || targetValue.length > 80 || /[\u0000-\u001f\u007f]/u.test(targetValue)) {
    throw new Error('Enter a retailer name of 1–80 characters.');
  }
  const id = randomUUID();
  db.transaction(tx => {
    tx.insert(items).values({ id, title, notes: draft.notes.trim(), sourceUrl: sourceUrl || null, cooldownHours: draft.cooldownHours, createdAt: Date.now() }).run();
    tx.insert(itemTargets).values({ id: randomUUID(), itemId: id, targetType: draft.targetType, targetValue }).run();
    if (draft.jpeg) tx.insert(photos).values({ itemId: id, jpeg: draft.jpeg }).run();
  });
  return id;
}

export function setReminderCooldown(db: Database, id: string, cooldownHours: CooldownHours) {
  db.update(items).set({ cooldownHours }).where(eq(items.id, id)).run();
}

export function listReminders(db: Database) {
  return db.select({
    id: items.id, title: items.title, notes: items.notes, sourceUrl: items.sourceUrl, status: items.status,
    cooldownHours: items.cooldownHours, targetType: itemTargets.targetType, targetValue: itemTargets.targetValue, photoId: photos.itemId,
  }).from(items).innerJoin(itemTargets, eq(items.id, itemTargets.itemId))
    .leftJoin(photos, eq(items.id, photos.itemId)).orderBy(desc(items.createdAt)).all();
}
export type Reminder = ReturnType<typeof listReminders>[number];

export function activeTargets(db: Database) {
  return db.select({ itemId: itemTargets.itemId, targetType: itemTargets.targetType, targetValue: itemTargets.targetValue })
    .from(itemTargets).innerJoin(items, eq(items.id, itemTargets.itemId))
    .where(and(eq(items.status, 'ACTIVE'), eq(items.triggerMode, 'PASS_BY'))).all();
}

export const getRadar = (db: Database) => db.select().from(radar).where(eq(radar.id, 1)).get()!;

export function cachedPlaces(db: Database, now: number, boxes: Bounds[]) {
  if (boxes.length === 0) return [];
  // R-tree coordinates round outwards. Recheck exact bounds on the candidate rows.
  const candidates = boxes.map(([south, west, north, east]) =>
    sql`SELECT id FROM poi_bounds WHERE north >= ${south} AND south <= ${north}
      AND east >= ${west} AND west <= ${east}`);
  const indexed = sql`${cachedPois.id} IN (${sql.join(candidates, sql` UNION ALL `)})`;
  const local = boxes.map(([south, west, north, east]) => and(
    between(cachedPois.latitude, south, north), between(cachedPois.longitude, west, east),
  ));
  return db.select().from(cachedPois).where(and(indexed, gt(cachedPois.expiresAt, now), or(...local))).all();
}

export function saveLookup(db: Database, query: string, places: Place[], now: number, expiresAt: number) {
  db.transaction(tx => {
    tx.delete(cachedPois).where(lte(cachedPois.expiresAt, now)).run();
    tx.delete(lookups).where(lte(lookups.expiresAt, now)).run();
    for (const place of places) {
      const row = { ...place, openingHours: place.openingHours ?? null, expiresAt };
      tx.insert(cachedPois).values(row).onConflictDoUpdate({ target: cachedPois.osmId, set: row }).run();
    }
    tx.insert(lookups).values({ query, expiresAt }).onConflictDoUpdate({ target: lookups.query, set: { expiresAt } }).run();
  });
}

// An atomic compare-and-set prevents duplicate OS events from claiming the same reminder.
export function claimAlert(db: Database, id: string, now: number) {
  const eligible = or(isNull(items.lastTriggeredAt), lte(items.lastTriggeredAt, sql`${now} - ${items.cooldownHours} * 3600000`));
  return db.update(items).set({ lastTriggeredAt: now }).where(and(
    eq(items.id, id), eq(items.status, 'ACTIVE'), eq(items.triggerMode, 'PASS_BY'), eligible,
  )).returning({ title: items.title }).get();
}

export function releaseFailedAlert(db: Database, id: string, claimedAt: number) {
  db.update(items).set({ lastTriggeredAt: null }).where(and(eq(items.id, id), eq(items.lastTriggeredAt, claimedAt))).run();
}
