import { and, between, desc, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import { randomUUID } from 'expo-crypto';
import type { CooldownHours } from '../config/cooldowns';
import { categoryTags, parsePin, type Place, type TargetType } from '../engine/places';
import type { Database } from './database';
import type { Bounds } from '../engine/overpassClient';
import { cachedPois, items, itemTargets, lookups, photos, radar } from './schema';

export type Draft = { title: string; notes: string; sourceUrl: string; targetType: TargetType; targetValue: string; jpeg: string | null; cooldownHours?: CooldownHours };

function draftValues(draft: Draft) {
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
    if (!targetValue) throw new Error('Use current location or enter a spot manually.');
    const pin = parsePin(targetValue);
    if (!pin) throw new Error('Enter a valid latitude and longitude, separated by a comma.');
    targetValue = pin.latitude + ',' + pin.longitude;
  } else if (draft.targetType === 'CATEGORY') {
    if (!categoryTags(targetValue).length) throw new Error('Choose a store type.');
  } else if (!targetValue || targetValue.length > 80 || /[\u0000-\u001f\u007f]/u.test(targetValue)) {
    throw new Error('Enter a retailer name of 1–80 characters.');
  }
  return { item: { title, notes: draft.notes.trim(), sourceUrl: sourceUrl || null, cooldownHours: draft.cooldownHours }, target: { targetType: draft.targetType, targetValue } };
}

export function addReminder(db: Database, draft: Draft) {
  const { item, target } = draftValues(draft);
  const id = randomUUID();
  db.transaction(tx => {
    tx.insert(items).values({ id, ...item, createdAt: Date.now() }).run();
    tx.insert(itemTargets).values({ id: randomUUID(), itemId: id, ...target }).run();
    if (draft.jpeg) tx.insert(photos).values({ itemId: id, jpeg: draft.jpeg }).run();
  });
  return id;
}

export function updateReminder(db: Database, reminder: Reminder, draft: Draft) {
  const { item, target } = draftValues(draft);
  db.transaction(tx => {
    const updated = tx.update(itemTargets).set(target).where(and(
      eq(itemTargets.itemId, reminder.id), eq(itemTargets.id, reminder.targetId),
    )).returning({ id: itemTargets.id }).get();
    if (!updated) throw new Error('This reminder is no longer available.');
    tx.update(items).set(item).where(eq(items.id, reminder.id)).run();
    if (draft.jpeg) {
      tx.insert(photos).values({ itemId: reminder.id, jpeg: draft.jpeg })
        .onConflictDoUpdate({ target: photos.itemId, set: { jpeg: draft.jpeg } }).run();
    } else {
      tx.delete(photos).where(eq(photos.itemId, reminder.id)).run();
    }
  });
  return reminder.targetType !== target.targetType || reminder.targetValue !== target.targetValue;
}

export function reminderPhoto(db: Database, itemId: string) {
  return db.select({ jpeg: photos.jpeg }).from(photos).where(eq(photos.itemId, itemId)).get()?.jpeg ?? null;
}

export function setReminderCooldown(db: Database, id: string, cooldownHours: CooldownHours) {
  db.update(items).set({ cooldownHours }).where(eq(items.id, id)).run();
}

export function listReminders(db: Database) {
  return db.select({
    id: items.id, title: items.title, notes: items.notes, sourceUrl: items.sourceUrl, status: items.status,
    cooldownHours: items.cooldownHours, targetId: itemTargets.id, targetType: itemTargets.targetType, targetValue: itemTargets.targetValue, photoId: photos.itemId,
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

// A claim can run on its own or inside a caller's transaction, so several claims share one commit.
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type Store = Database | Transaction;

export type AlertClaim = { itemId: string; title: string; claimedAt: number; previousTriggeredAt: number | null };

export function claimAlert(db: Store, id: string, now: number): AlertClaim | undefined {
  const eligible = or(isNull(items.lastTriggeredAt), lte(items.lastTriggeredAt, sql`${now} - ${items.cooldownHours} * 3600000`));
  // Take the write lock before reading the timestamp that a failed delivery must restore.
  return db.transaction(tx => {
    const previous = tx.select({ title: items.title, previousTriggeredAt: items.lastTriggeredAt })
      .from(items).where(and(eq(items.id, id), eq(items.status, 'ACTIVE'), eq(items.triggerMode, 'PASS_BY'), eligible)).get();
    if (!previous) return;
    tx.update(items).set({ lastTriggeredAt: now }).where(eq(items.id, id)).run();
    return { ...previous, itemId: id, claimedAt: now };
  }, { behavior: 'immediate' });
}

export function releaseFailedAlert(db: Store, claim: AlertClaim) {
  db.update(items).set({ lastTriggeredAt: claim.previousTriggeredAt }).where(and(
    eq(items.id, claim.itemId), eq(items.lastTriggeredAt, claim.claimedAt),
  )).run();
}
