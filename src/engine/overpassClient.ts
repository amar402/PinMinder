import { brandName, categoryTags, validPoint, type Place, type Point, type Target } from './places';

export const CACHE_TTL = 30 * 24 * 60 * 60 * 1000;
export const REQUEST_INTERVAL = 60_000;
const endpoint = process.env.EXPO_PUBLIC_OVERPASS_URL || 'https://overpass-api.de/api/interpreter';

// Round before drawing the box so a request never includes the device's GPS fix.
export type Bounds = [south: number, west: number, north: number, east: number];
export function searchBoxes(point: Point): Bounds[] {
  const lat = Math.round(point.latitude * 100) / 100;
  const lon = Math.round(point.longitude * 100) / 100;
  const halfHeight = 5 / 111.195;
  const halfWidth = Math.min(180, halfHeight / Math.max(0.0001, Math.cos(lat * Math.PI / 180)));
  const south = Math.max(-90, lat - halfHeight);
  const north = Math.min(90, lat + halfHeight);
  const box = (west: number, east: number): Bounds => [south, west, north, east];
  if (halfWidth === 180) return [box(-180, 180)];
  const west = lon - halfWidth;
  const east = lon + halfWidth;
  if (west < -180) return [box(west + 360, 180), box(-180, east)];
  if (east > 180) return [box(west, 180), box(-180, east - 360)];
  return [box(west, east)];
}

export function buildQuery(point: Point, targets: Target[]): string | null {
  const filters = new Set<string>();
  for (const { targetType, targetValue } of targets) {
    if (targetType === 'BRAND') {
      const brand = brandName(targetValue);
      if (!brand || brand.length > 80 || /[\u0000-\u001f\u007f]/u.test(brand)) continue;
      const literal = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = JSON.stringify('^' + literal + '$');
      filters.add('["shop"]["brand"~' + pattern + ',i]');
      filters.add('["shop"][!"brand"]["name"~' + pattern + ',i]');
    }
    if (targetType === 'CATEGORY') {
      for (const tag of categoryTags(targetValue)) {
        if (/^shop=[a-z0-9_]+$/.test(tag)) filters.add('["shop"=' + JSON.stringify(tag.slice(5)) + ']');
      }
    }
  }
  if (!filters.size) return null;
  const clauses = searchBoxes(point).flatMap(box => {
    const bounds = box.map(value => value.toFixed(5)).join(',');
    return [...filters].sort().map(filter => 'nwr' + filter + '(' + bounds + ');');
  });
  return '[out:json][timeout:12];(' + clauses.join('') + ');out center;';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parsePlaces(payload: unknown): Place[] {
  if (!isRecord(payload) || payload.remark || !Array.isArray(payload.elements)) throw new Error('Incomplete store lookup.');
  const places = new Map<string, Place>();
  for (const row of payload.elements) {
    if (!isRecord(row) || !isRecord(row.tags)) continue;
    if (!['node', 'way', 'relation'].includes(String(row.type)) || !Number.isSafeInteger(row.id) || Number(row.id) <= 0) continue;
    const coords = row.type === 'node' ? row : row.center;
    if (!isRecord(coords) || typeof coords.lat !== 'number' || typeof coords.lon !== 'number') continue;
    const point = { latitude: coords.lat, longitude: coords.lon };
    const { name, brand, shop } = row.tags;
    if (!validPoint(point) || typeof shop !== 'string' || !shop) continue;
    const osmId = row.type + '/' + row.id;
    places.set(osmId, {
      ...point, osmId, category: 'shop=' + shop, brand: typeof brand === 'string' ? brand : null,
      ...(typeof row.tags.opening_hours === "string" ? { openingHours: row.tags.opening_hours } : {}),
      name: typeof name === 'string' && name ? name : typeof brand === 'string' && brand ? brand : shop.replaceAll('_', ' '),
    });
  }
  return [...places.values()];
}

export async function fetchPlaces(query: string): Promise<Place[]> {
  if (new URL(endpoint).protocol !== 'https:') throw new Error('Use an HTTPS Overpass endpoint.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16_000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: 'data=' + encodeURIComponent(query),
    });
    if (!response.ok) throw new Error('Store lookup unavailable.');
    return parsePlaces(await response.json());
  } finally {
    clearTimeout(timeout);
  }
}
