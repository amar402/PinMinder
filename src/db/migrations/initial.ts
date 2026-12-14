// SQLite user_version is advanced in the same transaction as the schema.
export const initialMigration = `
  CREATE TABLE items (
    id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL CHECK(length(trim(title)) > 0),
    notes TEXT NOT NULL DEFAULT '', source_url TEXT,
    trigger_mode TEXT NOT NULL DEFAULT 'PASS_BY' CHECK(trigger_mode IN ('PASS_BY','IN_STORE_DWELL')),
    cooldown_hours INTEGER NOT NULL DEFAULT 24 CHECK(cooldown_hours >= 0),
    last_triggered_at INTEGER,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','SNOOZED','COMPLETED')),
    created_at INTEGER NOT NULL
  );
  CREATE TABLE item_targets (
    id TEXT PRIMARY KEY NOT NULL, item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL CHECK(target_type IN ('BRAND','CATEGORY','EXACT_PIN')),
    target_value TEXT NOT NULL CHECK(length(trim(target_value)) > 0)
  );
  CREATE INDEX target_items ON item_targets(item_id);
  CREATE TABLE item_photos (
    item_id TEXT PRIMARY KEY NOT NULL REFERENCES items(id) ON DELETE CASCADE, jpeg TEXT NOT NULL
  );
  CREATE TABLE cached_pois (
    osm_id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, brand TEXT, category TEXT NOT NULL,
    lat REAL NOT NULL CHECK(lat BETWEEN -90 AND 90), lon REAL NOT NULL CHECK(lon BETWEEN -180 AND 180),
    mall_group_id TEXT, expires_at INTEGER NOT NULL
  );
  CREATE INDEX poi_expiry ON cached_pois(expires_at);
  CREATE TABLE lookups (query TEXT PRIMARY KEY NOT NULL, expires_at INTEGER NOT NULL);
  CREATE TABLE radar (
    id INTEGER PRIMARY KEY CHECK(id = 1), enabled INTEGER NOT NULL DEFAULT 0,
    anchor_lat REAL, anchor_lon REAL, last_attempt_at INTEGER
  );
  INSERT INTO radar(id) VALUES(1);
  PRAGMA user_version = 1;
`;
