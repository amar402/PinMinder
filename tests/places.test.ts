import { distance, nearestSites, parsePin, placeMatches, sitesFor, type Place, type Target } from '../src/engine/places';
import { buildQuery, fetchPlaces, parsePlaces, searchBoxes } from '../src/engine/overpassClient';

const here = { latitude: 0, longitude: 0 };
const store: Place = { ...here, osmId: 'way/42', name: 'Walmart Supercenter', brand: 'Walmart', category: 'shop=supermarket' };
const target = (targetType: Target['targetType'], targetValue: string, itemId = 'A'): Target => ({ itemId, targetType, targetValue });

test('coordinates accept zero and reject empty, non-finite and out-of-range input', () => {
  expect(parsePin(' 0 , -0.25 ')).toEqual({ latitude: 0, longitude: -0.25 });
  for (const value of [',', '2,', '1,2,3', 'NaN,0', '91,0', '0,-181', 'a,1', '0x20,0']) expect(parsePin(value)).toBeNull();
});

test('Haversine distance wraps across the antimeridian', () => {
  expect(distance(here, here)).toBe(0);
  expect(distance({ latitude: 0, longitude: 179.99 }, { latitude: 0, longitude: -179.99 })).toBeCloseTo(2223.9, 0);
});

test('retailers match a brand tag, or the exact store name when that tag is missing', () => {
  const walmart = target('BRAND', 'WALMART');
  expect(placeMatches(walmart, store)).toBe(true);
  expect(placeMatches(walmart, { ...store, brand: null, name: 'walmart' })).toBe(true);
  expect(placeMatches(walmart, { ...store, brand: null, name: 'Walmart Road' })).toBe(false);
  expect(placeMatches(walmart, { ...store, brand: 'Other', name: 'Walmart' })).toBe(false);
});

test('targets sharing an OSM place or a pin consume one slot and keep all item IDs', () => {
  const sites = sitesFor([
    target('BRAND', 'Walmart'), target('CATEGORY', 'Groceries & Supermarkets', 'B'),
    target('EXACT_PIN', '0,0', 'C'), target('EXACT_PIN', '0.0, 0.00', 'D'),
  ], [store]);
  expect(sites.size).toBe(2);
  expect(sites.get('way/42')?.itemIds).toEqual(new Set(['A', 'B']));
  expect(sites.get('pin/0,0')?.itemIds).toEqual(new Set(['C', 'D']));
});

test('nearest sites have a deterministic order and respect the 15-site budget', () => {
  const targets = Array.from({ length: 21 }, (_, n) => target('EXACT_PIN', '0,' + (20 - n)));
  const sites = nearestSites(here, sitesFor(targets, []).values());
  expect(sites.map(s => s.longitude)).toEqual(Array.from({ length: 15 }, (_, n) => n));
});

test('pin-only reminders never build a network request', () => {
  expect(buildQuery(here, [target('EXACT_PIN', '0,0')])).toBeNull();
});

test('query boxes are rounded first and valid on either side of the antimeridian', () => {
  expect(searchBoxes({ latitude: 1.001, longitude: 2.001 })).toEqual(searchBoxes({ latitude: 1.003, longitude: 2.003 }));
  const split = searchBoxes({ latitude: 14, longitude: 180 });
  expect(split).toHaveLength(2);
  for (const [s, w, n, e] of [...split, ...searchBoxes({ latitude: 90, longitude: -180 })]) {
    expect(s).toBeGreaterThanOrEqual(-90); expect(n).toBeLessThanOrEqual(90);
    expect(w).toBeGreaterThanOrEqual(-180); expect(e).toBeLessThanOrEqual(180); expect(w).toBeLessThan(e);
  }
});

test('batches stable, deduplicated filters and quotes retailer names as literals', () => {
  const a = target('BRAND', 'A+B "Market"'); const b = target('CATEGORY', 'Electronics');
  const query = buildQuery(here, [a, b, a])!;
  expect(query).toBe(buildQuery(here, [b, a]));
  expect(query).toContain(JSON.stringify('^A\\+B "Market"$'));
  expect(query).toContain('["shop"="electronics"]');
  expect(query.match(/"shop"="electronics"/g)).toHaveLength(1);
});

test('normalizes nodes and way/relation centers, even when IDs overlap', () => {
  const tags = { brand: 'Walmart', shop: 'supermarket' };
  const parsed = parsePlaces({ elements: [
    { type: 'node', id: 14, tags, lat: 0, lon: 0 },
    { type: 'way', id: 14, tags, center: { lat: 0, lon: 0 } },
    { type: 'relation', id: 14, tags, center: { lat: 0, lon: 0 } },
    { type: 'node', id: 15, tags, lat: null, lon: 0 },
    { type: 'node', id: 16, tags, lat: 90, lon: 200 },
  ] });
  expect(parsed.map(p => p.osmId)).toEqual(['node/14', 'way/14', 'relation/14']);
});

test('partial Overpass responses cannot become cached empty results', () => {
  expect(() => parsePlaces({ elements: [], remark: 'runtime timeout' })).toThrow();
  expect(() => parsePlaces({})).toThrow();
  expect(parsePlaces({ elements: [] })).toEqual([]);
});

test('a stalled Overpass request is aborted after eight seconds', async () => {
  jest.useFakeTimers();
  const request = jest.spyOn(globalThis, 'fetch').mockImplementationOnce((_, options) =>
    new Promise((_, reject) => {
      options?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
  try {
    const controller = new AbortController();
    const result = expect(fetchPlaces('query', controller)).rejects.toThrow('aborted');
    await jest.advanceTimersByTimeAsync(7999);
    expect(controller.signal.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await result;
    expect(controller.signal.aborted).toBe(true);
  } finally {
    request.mockRestore();
    jest.useRealTimers();
  }
});
