import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCode, isStoreCode, productToFood } from '../products.js';
import { measuresOf } from '../foods.js';
import { emptyState, normalize } from '../logic.js';

const n = (kcal, p, c, f, kj) => ({ 'energy-kcal_100g': kcal, proteins_100g: p, carbohydrates_100g: c, fat_100g: f, energy_100g: kj });
test('Prüfziffer', () => {
  assert.equal(cleanCode('3017620422003'), '3017620422003');
  assert.equal(cleanCode('3 017620 422003'), '3017620422003');
  assert.equal(cleanCode('96385074'), '96385074');
  assert.equal(cleanCode('036000291452'), '0036000291452');
  for (const bad of ['3017620422004', '123', '', '96385075']) assert.equal(cleanCode(bad), null);
  assert.ok(isStoreCode('2012345678900') && !isStoreCode('4099200179193'));
});
test('Vollständiges Produkt mit Portion und Packung', () => {
  const r = productToFood({ product_name_de: 'Marzipan', brands: 'Ritter Sport', product_quantity: 100, serving_quantity: 6.52, nutriments: n(496, 7, 52, 27, 2069) }, '4000417025005');
  assert.deepEqual([r.complete, r.doubt, r.food.name, r.food.unit], [true, null, 'Marzipan (Ritter Sport)', 'g']);
  assert.deepEqual(measuresOf(r.food).map((m) => [m.one, m.g]), [['Portion', 6.5], ['Packung', 100]]);
});
test('Falsche kcal werden aus Kilojoule korrigiert (echter Fall: Tofu mit 36 kcal)', () => {
  const r = productToFood({ product_name: 'Tofu natur', brands: 'Bio', product_quantity: 350, nutriments: n(36, 13, 0.5, 7.9, 521.8) }, '4099200179193');
  assert.equal(r.food.kcal, 124.7); assert.equal(r.doubt, null);
  assert.deepEqual(measuresOf(r.food)[0].g, 100); // große Packung ist nicht die Voreinstellung
});
test('Widerspruch ohne Ausweg wird gemeldet, Lücken gelten als unvollständig', () => {
  assert.equal(productToFood({ product_name: 'X', nutriments: n(36, 13, 0.5, 7.9) }, '96385074').doubt, 125);
  assert.equal(productToFood({ product_name: 'X', nutriments: n(100, undefined, 5, 1) }, '96385074').complete, false);
  assert.equal(productToFood({ nutriments: n(100, 5, 5, 6) }, '96385074').complete, false);
  assert.equal(productToFood({ product_name: 'X', nutriments: n(100, 500, 5, 6) }, '96385074').complete, false);
  assert.equal(productToFood({}, '96385074').complete, false);
  assert.equal(productToFood({ product_name: 'Wasser', nutriments: n(0, 0, 0, 0) }, '96385074').complete, true);
});
test('Getränke in ml, Marke nicht doppelt', () => {
  const r = productToFood({ product_name_de: 'Coca-Cola', brands: 'COCA-COLA SERVICES SA/NV', quantity: '330 ml', product_quantity: 330, serving_quantity: 330, nutriments: n(42, 0, 10.6, 0) }, '5449000000996');
  assert.deepEqual([r.food.name, r.food.unit, measuresOf(r.food).length], ['Coca-Cola', 'ml', 1]);
});
test('Gescannte Produkte überleben Speichern', () => {
  const { food } = productToFood({ product_name: 'Test', product_quantity: 200, nutriments: n(100, 5, 5, 6.5) }, '96385074');
  const s = { ...emptyState(), customFoods: [food] };
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(s))), s);
});
