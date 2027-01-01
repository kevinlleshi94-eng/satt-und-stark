import test from 'node:test';
import assert from 'node:assert/strict';
import { searchFoods } from '../search.js';
import * as L from '../logic.js';
import { FOODS, PIECE_NAMES, measuresOf, defaultMeasure } from '../foods.js';

const apple = FOODS[0], [small, mid, big] = measuresOf(apple);
test('Brüche lesen sich natürlich', () => {
  assert.equal(L.fracText(1 + 1 / 8), '1⅛');
  assert.deepEqual([1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1, 1.5, 2 + 1 / 3, 12].map(L.fracText), ['¼', '⅓', '½', '⅔', '¾', '1', '1½', '2⅓', '12']);
  assert.equal(L.fracText(1 / 3 + 1 - 1), '⅓');
});
test('½ Apfel wiegt die Hälfte', () => {
  const e = { food: apple, piece: { ...mid, n: 0.5 } };
  e.amount = L.pieceGrams(e.piece);
  assert.equal(e.amount, 75);
  assert.equal(L.amountText(e), '½ Apfel · 75 g');
  assert.equal(L.pieceText({ ...big, n: 2 }), '2 Äpfel (groß)');
  assert.equal(L.pieceText({ ...small, n: 1.5 }), '1½ Äpfel (klein)');
  assert.equal(L.amountText({ food: apple, amount: 130 }), '130 g');
});
test('Jedes Stückmaß gehört zu einem Lebensmittel und jedes Lebensmittel hat eins', () => {
  const names = new Set(FOODS.map((f) => f.name));
  for (const n of PIECE_NAMES) assert.ok(names.has(n), n);
  for (const f of FOODS) { const m = measuresOf(f); assert.ok(m.every((x) => x.g > 0 && x.one && x.many) && defaultMeasure(m), f.name); }
  assert.equal(defaultMeasure(measuresOf(apple)).size, 'mittel');
});
const e = (name, meal, amount = 100) => ({ food: { name, unit: 'g' }, meal, amount });
test('Häufig gilt je Mahlzeit, ab zwei Tagen, und Zuletzt wiederholt nichts', () => {
  const log = {
    '2027-01-01': [e('Skyr', 0, 200), e('Reis', 1)], '2027-01-02': [e('Skyr', 0, 250), e('Apfel', 0), e('Apfel', 0)],
    '2027-01-03': [e('Reis', 1), e('Brot', 2)], '2027-01-09': [e('Zukunft', 0)],
  };
  const a = L.suggestions(log, 0, '2027-01-04'), names = (x) => x.map((y) => y.food.name);
  assert.deepEqual(names(a.often), ['Skyr']); // Apfel nur an einem Tag
  assert.equal(a.often[0].amount, 250); // letzte Menge
  assert.deepEqual(names(a.recent), ['Brot', 'Reis', 'Apfel']);
  assert.deepEqual(names(L.suggestions(log, 1, '2027-01-04').often), ['Reis']);
  assert.deepEqual(L.suggestions({}, 0, '2027-01-04'), { often: [], recent: [], used: [] });
});
test('Alte Gewohnheiten verschwinden nach 60 Tagen aus Häufig', () => {
  const log = { '2026-10-01': [e('Alt', 0)], '2026-10-02': [e('Alt', 0)] };
  assert.equal(L.suggestions(log, 0, '2027-01-04').often.length, 0);
});
test('Stückangabe überlebt Speichern, Ungültiges fällt weg', () => {
  const s = { ...L.emptyState(), log: { '2027-01-01': [{ id: 'a', meal: 0, food: apple, amount: 75, piece: { ...mid, n: 0.5 } }] } };
  assert.deepEqual(L.normalize(JSON.parse(JSON.stringify(s))), s);
  s.log['2027-01-01'][0].piece = { n: 'x' };
  assert.equal('piece' in L.normalize(s).log['2027-01-01'][0], false);
});
test('Suche nach „ei“ zeigt Ei vor Reis', () => {
  const top = (q) => searchFoods([FOODS.map((food) => ({ food })), []], q)[0]?.food.name;
  assert.equal(top('ei'), 'Ei'); assert.match(top('brot'), /brot$/); assert.equal(top('reis gek'), 'Reis, gekocht'); assert.equal(top('xyz'), undefined);
});
