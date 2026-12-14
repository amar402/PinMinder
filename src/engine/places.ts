import taxonomy from '../config/osm-taxonomy.json';

export type Point = { latitude: number; longitude: number };
export type TargetType = 'EXACT_PIN' | 'BRAND' | 'CATEGORY';
export type Target = { itemId: string; targetType: TargetType; targetValue: string };
export type Place = Point & {
  osmId: string;
  openingHours?: string | null;
  name: string;
  brand: string | null;
  category: string;
};
export type Site = Point & { id: string; name: string; itemIds: Set<string> };
export const categories: Record<string, string[]> = taxonomy.categories;
export const brands: Record<string, { osm_brand: string; fallback_category: string }> = taxonomy.brands;
export const ANCHOR_RADIUS = 5_000;
export const PASS_BY_RADIUS = 500;
export const MAX_SITES = 15;
const EARTH_RADIUS = 6_371_000;
const radians = (degrees: number) => degrees * Math.PI / 180;

export function validPoint(point: Point): boolean {
  return Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 90
    && Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180;
}

export function parsePin(value: string): Point | null {
  const parts = value.split(',').map(part => part.trim());
  if (parts.length !== 2 || !parts.every(part => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(part))) return null;
  const point = { latitude: Number(parts[0]), longitude: Number(parts[1]) };
  return validPoint(point) ? point : null;
}

export function distance(a: Point, b: Point): number {
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}

export function categoryTags(value: string): string[] {
  return Object.hasOwn(categories, value) ? categories[value]! : [];
}

export function brandName(value: string): string {
  return Object.hasOwn(brands, value) ? brands[value]!.osm_brand : value.trim();
}

export function placeMatches(target: Target, place: Place): boolean {
  if (target.targetType === 'CATEGORY') return categoryTags(target.targetValue).includes(place.category);
  if (target.targetType !== 'BRAND') return false;
  const expected = brandName(target.targetValue).toLowerCase();
  return (place.brand || place.name).trim().toLowerCase() === expected;
}

export function sitesFor(targets: Target[], places: Place[]): Map<string, Site> {
  const sites = new Map<string, Site>();
  const add = (id: string, name: string, point: Point, itemId: string) => {
    const existing = sites.get(id);
    if (existing) existing.itemIds.add(itemId);
    else sites.set(id, { latitude: point.latitude, longitude: point.longitude, id, name, itemIds: new Set([itemId]) });
  };
  for (const target of targets) {
    if (target.targetType === 'EXACT_PIN') {
      const pin = parsePin(target.targetValue);
      if (pin) add('pin/' + pin.latitude + ',' + pin.longitude, 'Saved pin', pin, target.itemId);
    } else {
      for (const place of places) {
        if (placeMatches(target, place)) add(place.osmId, place.name, place, target.itemId);
      }
    }
  }
  return sites;
}

export function nearestSites(center: Point, sites: Iterable<Site>): Site[] {
  return Array.from(sites, site => ({ site, metres: distance(center, site) }))
    .sort((a, b) => a.metres - b.metres || a.site.id.localeCompare(b.site.id))
    .slice(0, MAX_SITES).map(row => row.site);
}
