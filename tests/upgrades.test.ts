import { openAt, motion } from '../src/engine/eligibility';
import { parsePlaces } from '../src/engine/overpassClient';
import { productFields } from '../src/components/product';
import { testStore } from './storeHarness';
import { cachedPlaces, saveLookup } from '../src/db/reminders';

const monday = (hour: number) => new Date(2026, 11, 14, hour);
test('weekly hours include opening, exclude closing and handle breaks', () => {
  const hours = 'Mo-Fr 09:00-12:00,13:00-17:00; Sa,Su off';
  expect([8,9,12,13,17].map(h => openAt(hours, monday(h)))).toEqual([false,true,false,true,false]);
});
test('overnight ranges wrap the week and respect exceptions', () => {
  expect(openAt('Fr-Su 18:00-02:00', monday(1))).toBe(true);
  expect(openAt('Fr-Su 18:00-02:00', monday(2))).toBe(false);
  expect(openAt('24/7; Mo off', monday(10))).toBe(false);
  expect(openAt('24/7', monday(10))).toBe(true);
});
test('unknown rules are not treated as closures', () => {
  for (const hours of [undefined, 'PH off', 'Mo 25:00-27:00', 'sunrise-sunset']) expect(openAt(hours, monday(10))).toBeNull();
});
test('speed is measured in metres per second', () => {
  expect([null,-1,1,20/3.6,6].map(motion)).toEqual(['unknown','unknown','walking','other','fast']);
});
test('tag details and shared links remain editable', () => {
  expect(productFields('Brand: Acme\nFleece ₹599\nSKU: A5\nhttps://example.org/a')).toEqual({
    title:'Fleece', notes:'₹599\nBrand: Acme\nSKU: A5', url:'https://example.org/a',
  });
  expect(productFields('file:///secret').url).toBe('');
});
test('R-tree follows POI movement, changed hours and expiry across the date line', () => {
  const {db,sqlite} = testStore();
  try {
    const place = parsePlaces({ elements:[{type:'node',id:1,lat:0,lon:179.99,tags:{shop:'books',opening_hours:'24/7'}}] })[0]!;
    saveLookup(db,'one',[place],0,100);
    expect(cachedPlaces(db,1,[[-1,179,1,180]])[0]?.openingHours).toBe('24/7');
    saveLookup(db,'two',[{...place,longitude:-179.99,openingHours:null}],2,100);
    expect(cachedPlaces(db,3,[[-1,179,1,180]])).toHaveLength(0);
    expect(cachedPlaces(db,3,[[-1,179,1,180],[-1,-180,1,-179]])[0]?.openingHours).toBeNull();
    saveLookup(db,'three',[],101,200);
    expect(sqlite.prepare('SELECT * FROM poi_bounds').all()).toHaveLength(0);
  } finally { sqlite.close(); }
});
