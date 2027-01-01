import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOODS, measuresOf } from '../foods.js';
import { searchFoods, respell, guessMeasures, onlineHits } from '../search.js';
import { macroKcal } from '../plan.js';

const BLS = JSON.parse(readFileSync(new URL('../bls.json', import.meta.url))).map(([name, kcal, p, c, f, ml]) => ({ name, kcal, p, c, f, portion: 100, unit: ml ? 'ml' : 'g' }));
const find = (q) => searchFoods([FOODS.map((food) => ({ food })), BLS.map((food) => ({ food }))], q).map((h) => h.food.name);
test('Große Datenbank ist vollständig und plausibel', () => {
  assert.ok(BLS.length > 7000);
  for (const f of BLS) assert.ok(f.name && [f.kcal, f.p, f.c, f.f].every((v) => v >= 0 && v <= 910), f.name);
  assert.ok(BLS.filter((f) => macroKcal(f) > f.kcal * 1.15 + 15).length < 15);
});
test('Alltagssuchen finden oben das Richtige', () => {
  const want = { croissant: /^Croissant/, croissants: /^Croissant/, ei: /^Ei$/, eier: /^Ei$/, apfel: /^Apfel$/, äpfel: /^Apfel/, brot: /brot/i, chips: /^Kartoffelchips/, hähnchen: /^Hähnchenbrust/, käse: /käse|^Gouda/i, eis: /^Speiseeis/, 'döner': /^Döner/, doner: /^Döner/, pizza: /^Pizza/, brezel: /^Laugenbrezel/, pommes: /^Pommes/, nutella: /^Nuss-Nougat/, lasagne: /^Lasagne/, käsekuchen: /^Käsekuchen|^Käse-/, tomaten: /^Tomate/, cola: /^Cola/ };
  for (const [q, re] of Object.entries(want)) assert.match(find(q)[0] ?? '(nichts)', re, q);
  assert.ok(!find('ei').slice(0, 3).some((n) => /reis/i.test(n)));
  assert.deepEqual(find('xyzxyz'), []);
});
test('Stückmaße passen zum Lebensmittel', () => {
  const m = (q) => { const f = BLS.find((x) => x.name.startsWith(q)); assert.ok(f, q); const r = measuresOf(f)[0]; return `${r.one} ${r.g}`; };
  assert.equal(m('Croissant'), 'Croissant 60'); assert.equal(m('Döner Kebab'), 'Döner 400'); assert.equal(m('Pizza Margherita'), 'Pizza 350'); assert.equal(m('Roggenmischbrot'), 'Scheibe 50'); assert.equal(m('Kölsch'), 'Flasche 500'); assert.equal(m('Apfelsaft'), 'Glas 200'); assert.equal(m('Apfel roh'), 'Apfel 150'); assert.equal(m('Kartoffelchips'), 'Handvoll 25'); assert.equal(m('Kaffeelikör'), 'Schnapsglas 20'); assert.equal(m('Pfannkuchen/Eierkuchen'), 'Pfannkuchen 100');
  for (const f of BLS) for (const x of guessMeasures(f) || []) assert.ok(x.g > 0);
});
test('Online-Treffer: doppelte und lückenhafte fliegen raus', () => {
  const h = { code: '4061459707205', brands: ['xx:goldahren'], product_name: 'Croissant', nutriments: { 'energy-kcal_100g': 378 } };
  assert.deepEqual(onlineHits([{ ...h, code: '4000417025005', brands: [], nutriments: undefined }, h, { ...h, code: '5449000000996' }, { ...h, code: 'x"y' }]),
    [{ code: h.code, name: 'Croissant', brand: 'Goldahren', kcal: 378 }, { code: '4000417025005', name: 'Croissant', brand: '', kcal: null }]);
});
const near = (q) => searchFoods([FOODS.map((food) => ({ food })), BLS.map((food) => ({ food }))], q).near;
test('Andere Namen und Schreibweisen führen zum selben Lebensmittel', () => {
  const same = { Hafermilch: /^Haferdrink/, 'hafer drink': /^Haferdrink/, 'Hafer-Drink': /^Haferdrink/, 'hafer milch': /^Haferdrink/, mandelmilch: /^Mandeldrink/, hühnchen: /^Hähnchen/, blaubeeren: /^Heidelbeere/, gummibärchen: /^Fruchtgummi/, tee: /tee \(Getränk\)/, 'cola light': /^Cola.*Süßungsmitteln/,
    himbeeren: /^Himbeere/, tomate: /^Tomate/, milchkaffee: /^Kaffee.*Milch/, schokocroissant: /^Croissant.*Nougat/, 'energy drink': /^Energydrink/, shrimps: /^Garnele/ };
  for (const [q, re] of Object.entries(same)) assert.match(find(q)[0] ?? '(nichts)', re, q);
});
test('Tippfehler werden erkannt und als ähnlich gekennzeichnet', () => {
  const typo = { hafermlich: /^Haferdrink/, crossaint: /^Croissant/, mozarella: /^Mozzarella/, jogurt: /oghurt/, yoghurt: /oghurt/, brokoli: /^Bro/, zuchini: /^Zucchini/, avokado: /^Avocado/, erdberen: /^Erdbeer/, hänchen: /^Hähnchen/, cappucino: /^Cappuccino/, 'hänchen brust': /^Hähnchenbrust/, schnizel: /chnitzel/ };
  for (const [q, re] of Object.entries(typo)) { assert.match(find(q)[0] ?? '(nichts)', re, q); assert.equal(near(q), true, q); }
  for (const q of ['croissant', 'hafermilch', 'apfel']) assert.equal(near(q), false, q);
  for (const q of ['xyzxyz', 'big mac', 'snickers']) assert.deepEqual(find(q), [], q); // lieber nichts als Unsinn
  assert.equal(respell('hafermilch', BLS), 'haferdrink'); assert.equal(respell('mozarella', BLS), 'mozzarella'); assert.equal(respell('skyr', BLS), '');
});
