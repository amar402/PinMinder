import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const items = sqliteTable('items', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  notes: text('notes').notNull().default(''),
  sourceUrl: text('source_url'),
  triggerMode: text('trigger_mode', { enum: ['PASS_BY', 'IN_STORE_DWELL'] }).notNull().default('PASS_BY'),
  cooldownHours: integer('cooldown_hours').notNull().default(24),
  lastTriggeredAt: integer('last_triggered_at'),
  status: text('status', { enum: ['ACTIVE', 'SNOOZED', 'COMPLETED'] }).notNull().default('ACTIVE'),
  createdAt: integer('created_at').notNull(),
});

export const itemTargets = sqliteTable('item_targets', {
  id: text('id').primaryKey(),
  itemId: text('item_id').notNull().references(() => items.id, { onDelete: 'cascade' }),
  targetType: text('target_type', { enum: ['BRAND', 'CATEGORY', 'EXACT_PIN'] }).notNull(),
  targetValue: text('target_value').notNull(),
});

export const photos = sqliteTable('item_photos', {
  itemId: text('item_id').primaryKey().references(() => items.id, { onDelete: 'cascade' }),
  jpeg: text('jpeg').notNull(),
});

export const cachedPois = sqliteTable('cached_pois', {
  id: integer('id').primaryKey(),
  osmId: text('osm_id').notNull().unique(),
  name: text('name').notNull(),
  brand: text('brand'),
  category: text('category').notNull(),
  latitude: real('lat').notNull(),
  longitude: real('lon').notNull(),
  openingHours: text('opening_hours'),
  mallGroupId: text('mall_group_id'),
  expiresAt: integer('expires_at').notNull(),
});

export const lookups = sqliteTable('lookups', {
  query: text('query').primaryKey(),
  expiresAt: integer('expires_at').notNull(),
});

export const radar = sqliteTable('radar', {
  id: integer('id').primaryKey(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(false),
  anchorLat: real('anchor_lat'),
  anchorLon: real('anchor_lon'),
  lastAttemptAt: integer('last_attempt_at'),
});
