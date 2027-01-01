import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import { FOODS } from '../foods.js';

test('Deutsche Zahlen', () => { assert.equal(L.num('82,5'), 82.5); assert.ok(Number.isNaN(L.num(''))); });
test('Tage über Monats-, Jahres- und Zeitumstellungsgrenzen', () => {
  assert.equal(L.shiftKey('2027-01-01', -1), '2026-12-31');
  assert.equal(L.shiftKey('2027-03-28', 1), '2027-03-29');
});
test('Nährwerte summieren', () => {
  const food = { kcal: 100, p: 10, c: 20, f: 5 };
  assert.deepEqual(L.sumEntries([{ food, amount: 50 }, { food, amount: 150 }]), { kcal: 200, p: 20, c: 40, f: 10 });
});
test('Einkauf lesen', () => {
  assert.deepEqual(L.parseShopping('1,5 kg Kartoffeln'), { name: 'Kartoffeln', qty: 1500, unit: 'g' });
  assert.deepEqual(L.parseShopping('500g Hähnchen'), { name: 'Hähnchen', qty: 500, unit: 'g' });
  assert.deepEqual(L.parseShopping('2 x Gurke'), { name: 'Gurke', qty: 2, unit: '' });
  assert.deepEqual(L.parseShopping('3 Dosen Tomaten'), { name: 'Tomaten', qty: 3, unit: 'Dose' });
  assert.deepEqual(L.parseShopping('6 Eier'), { name: 'Eier', qty: 6, unit: '' });
  assert.deepEqual(L.parseShopping('Olivenöl'), { name: 'Olivenöl', qty: null, unit: '' });
});
test('Einkauf zusammenzählen, Abgehaktes bleibt getrennt', () => {
  const a = { name: 'Reis', qty: 500, unit: 'g', done: false };
  assert.equal(L.addShopping([a], { ...a, name: 'reis' })[0].qty, 1000);
  assert.equal(L.addShopping([{ ...a, done: true }], a).length, 2);
});
test('Regale', () => {
  const want = { 'Eier': 'Kühlregal', 'Ei': 'Kühlregal', 'Reis': 'Vorrat', 'Hähnchenbrust': 'Fleisch & Fisch', 'Kartoffeln': 'Obst & Gemüse', 'Vollkornbrot': 'Brot', 'Erdnussbutter': 'Vorrat', 'Spülmittel': 'Sonstiges', 'Eistee': 'Getränke' };
  for (const [k, v] of Object.entries(want)) assert.equal(L.aisleFor(k), v, k);
});
test('Trainingsvolumen zählt nur erledigte Sätze', () => {
  assert.equal(L.volume({ exercises: [{ sets: [{ kg: 50, reps: 10, done: true }, { kg: 60, reps: 5, done: false }] }] }), 500);
});
test('7-Tage-Schnitt', () => assert.equal(L.weekAverage({ '2027-01-01': 80, '2027-01-07': 82, '2026-12-31': 99 }, '2027-01-07'), 81));
test('Lebensmittel: Kalorien passen zu den Makros', () => {
  for (const f of FOODS) {
    if (/Bier/.test(f.name)) continue; // Ballaststoffe erklären kleine Abweichungen, Alkohol liefert eigene Kalorien
    const calc = f.p * 4 + f.c * 4 + f.f * 9;
    assert.ok(Math.abs(calc - f.kcal) <= Math.max(12, f.kcal * 0.15), `${f.name}: ${f.kcal} vs ${calc}`);
  }
});
test('Import verwirft Ungültiges und behält Gültiges', () => {
  assert.throws(() => L.normalize([1]));
  const r = L.normalize({ weights: { '2027-01-01': '80.5', x: 3 }, log: { '2027-01-01': [{ id: 'a', meal: 1, amount: '<b>', food: { name: 'Reis', kcal: 130 } }] } });
  assert.deepEqual(r.weights, { '2027-01-01': 80.5 });
  assert.equal(r.log['2027-01-01'][0].amount, 0);
  assert.deepEqual(L.normalize(L.emptyState()), L.emptyState());
});
test('Menge hinter dem Namen und Mehrzahl', () => {
  assert.deepEqual(L.parseShopping('Hähnchen 1 kg'), { name: 'Hähnchen', qty: 1000, unit: 'g' });
  assert.equal(L.formatQty({ qty: 2, unit: 'Dose' }), '2 Dosen');
  assert.equal(L.formatQty({ qty: 1, unit: 'Dose' }), '1 Dose');
});
