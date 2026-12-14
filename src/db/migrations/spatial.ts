// Rebuild only the disposable POI cache. A stable integer key survives VACUUM.
export const spatialMigration = `
  DELETE FROM lookups;
  ALTER TABLE cached_pois RENAME TO old_pois;
  CREATE TABLE cached_pois (
    id INTEGER PRIMARY KEY, osm_id TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
    brand TEXT, category TEXT NOT NULL, opening_hours TEXT,
    lat REAL NOT NULL CHECK(lat BETWEEN -90 AND 90),
    lon REAL NOT NULL CHECK(lon BETWEEN -180 AND 180),
    mall_group_id TEXT, expires_at INTEGER NOT NULL
  );
  INSERT INTO cached_pois(osm_id,name,brand,category,lat,lon,mall_group_id,expires_at)
    SELECT osm_id,name,brand,category,lat,lon,mall_group_id,expires_at FROM old_pois;
  DROP TABLE old_pois;
  CREATE INDEX poi_expiry ON cached_pois(expires_at);
  CREATE VIRTUAL TABLE poi_bounds USING rtree(id, south, north, west, east);
  INSERT INTO poi_bounds SELECT id,lat,lat,lon,lon FROM cached_pois;
  CREATE TRIGGER poi_add AFTER INSERT ON cached_pois BEGIN
    INSERT INTO poi_bounds VALUES(new.id,new.lat,new.lat,new.lon,new.lon);
  END;
  CREATE TRIGGER poi_move AFTER UPDATE OF lat,lon ON cached_pois BEGIN
    UPDATE poi_bounds SET south=new.lat,north=new.lat,west=new.lon,east=new.lon WHERE id=new.id;
  END;
  CREATE TRIGGER poi_remove AFTER DELETE ON cached_pois BEGIN
    DELETE FROM poi_bounds WHERE id=old.id;
  END;
  PRAGMA user_version = 2;
`;
