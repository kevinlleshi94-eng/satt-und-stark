import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../plan.js';
import { emptyState, normalize, shiftKey } from '../logic.js';

const T = '2027-01-01';
const make = (o = {}) => ({ ...emptyState(),
  profile: { first: '', last: '', sex: 'm', birth: '1996-06-15', height: 180, ...o.profile },
  activity: { pal: 1.4, sessions: 0, minutes: 0, met: 5, bodyFat: null, pregnant: false, ...o.activity },
  plan: { type: 'lose', startKg: 85, startDate: T, targetKg: 80, targetDate: '2027-03-26', rate: 5 / 12, ...o.plan },
  weights: o.weights || { [T]: 85 } });
const near = (a, b, t = 1) => assert.ok(Math.abs(a - b) <= t, `${a} statt ${b}`);

test('Alter wechselt genau am Geburtstag', () => {
  assert.equal(P.ageAt('1996-06-15', '2027-06-14'), 30);
  assert.equal(P.ageAt('1996-06-15', '2027-06-15'), 31);
});
test('Ruhe- und Gesamtverbrauch von Hand nachgerechnet', () => {
  near(P.energy(make(), T).bmr, 850 + 1125 - 150 + 5, 0.01);
  near(P.energy(make(), T).tdee, 1830 * 1.4, 0.01);
  near(P.energy(make({ activity: { sessions: 3, minutes: 60 } }), T).sport, (3 * 4 * 85) / 7, 0.01);
  near(P.energy(make({ activity: { bodyFat: 20 } }), T).bmr, 370 + 21.6 * 68, 0.01);
});
test('Unter 18 und Schwangerschaft: keine Ziele', () => {
  assert.equal(P.targetsFor(make({ profile: { birth: '2010-01-01' } }), T), null);
  assert.equal(P.targetsFor(make({ activity: { pregnant: true } }), T), null);
});
test('Tempo wird richtig bewertet', () => {
  const lvl = (o, s = {}) => P.checkPlan(make(s), make({ plan: o }).plan, T).level;
  assert.equal(lvl({ targetDate: shiftKey(T, 84) }), 'green');
  assert.equal(lvl({ targetDate: shiftKey(T, 50) }, { activity: { pal: 1.8 } }), 'yellow'); // 0,7 kg
  assert.equal(lvl({ targetDate: shiftKey(T, 35) }, { activity: { pal: 2 } }), 'red'); // 1 kg
  assert.equal(lvl({ targetKg: 55 }), 'red'); // Untergewicht
  assert.equal(lvl({ targetKg: 90 }), 'error');
  assert.equal(lvl({ targetDate: '2026-12-01' }), 'error');
  const heavy = { weights: { [T]: 150 }, activity: { pal: 1.8 } };
  assert.equal(lvl({ startKg: 150, targetKg: 140, targetDate: shiftKey(T, 70) }, heavy), 'red'); // 1 kg auch bei 150 kg
});
test('Vorgeschlagenes Datum ist selbst immer grün', () => {
  for (const sex of ['m', 'w', 'd']) for (const kg of [60, 75, 95, 130]) for (const pal of [1.4, 1.8]) for (const type of ['lose', 'gain']) {
    const s = make({ profile: { sex }, activity: { pal }, weights: { [T]: kg } });
    const plan = { type, startKg: kg, startDate: T, targetKg: type === 'lose' ? Math.max(60, kg - 7) : Math.min(kg + 5, 96), targetDate: shiftKey(T, 3) };
    if (plan.targetKg === kg || (type === 'gain' && plan.targetKg < kg)) continue;
    const a = P.checkPlan(s, plan, T);
    assert.equal(P.checkPlan(s, { ...plan, targetDate: a.suggest }, T).level, 'green', JSON.stringify([sex, kg, pal, type, a]));
  }
});
test('Makros ergeben immer genau die Kalorien und sind nie negativ', () => {
  for (const sex of ['m', 'w', 'd']) for (let kg = 45; kg <= 200; kg += 5) for (const height of [150, 165, 180, 200]) for (const pal of [1.4, 1.6, 2]) {
    const s = make({ profile: { sex, height }, activity: { pal }, weights: { [T]: kg }, plan: { startKg: kg, targetKg: kg - 5, rate: 0.9 } });
    const t = P.targetsFor(s, T);
    assert.equal(t.p * 4 + t.c * 4 + t.f * 9, t.kcal);
    assert.ok(t.c >= 30 && t.f >= 30 && t.p >= 70, `${sex} ${kg} ${height}: ${JSON.stringify(t)}`);
    assert.ok(t.kcal >= t.energy.floor - 3);
  }
});
test('Standard 2 g Eiweiß und 1 g Fett je kg', () => {
  const t = P.targetsFor(make({ activity: { pal: 1.5 } }), T);
  assert.deepEqual([t.p, t.f, t.capped, t.adjusted], [170, 85, false, false]);
  near(t.kcal, 2745 - 458, 4); near(t.c, 210);
});
test('Neues Gewicht senkt Kalorien und Makros, alte Tage bleiben gleich', () => {
  const a = make({ activity: { pal: 1.6 } }), b = { ...a, weights: { ...a.weights, '2027-01-08': 84 } };
  const x = P.targetsFor(a, '2027-01-08'), y = P.targetsFor(b, '2027-01-08');
  assert.ok(y.kcal < x.kcal && y.p < x.p);
  assert.equal(P.targetsFor(b, '2027-01-07').kcal, P.targetsFor(a, '2027-01-07').kcal);
});
test('Hinter dem Plan: Datum rückt nach hinten, nicht die Kalorien nach unten', () => {
  const s = make({ activity: { pal: 1.6 }, weights: { [T]: 85, '2027-02-01': 85 } });
  const t = P.targetsFor(s, '2027-02-01');
  assert.ok(t.late >= 30); near(t.rate, 5 / 12, 0.01);
});
test('Ziel erreicht: Verbrauch halten', () => {
  const t = P.targetsFor(make({ weights: { '2027-03-01': 80 } }), '2027-03-01');
  assert.ok(t.reached); near(t.kcal, t.energy.tdee, 3);
});
test('Fortschritt', () => {
  const p = P.progress(make({ weights: { [T]: 85, '2027-01-20': 82.9 } }), '2027-01-20');
  assert.deepEqual([p.done, p.steps, Math.round(p.pct)], [2.1, 2, 42]);
  assert.equal(P.progress(make({ weights: { [T]: 85, '2027-01-08': 86 } }), '2027-01-08').pct, 0);
});
test('Profil und Ziel überleben Speichern, Ungültiges fliegt raus', () => {
  const s = make(); assert.deepEqual(normalize(JSON.parse(JSON.stringify(s))), s);
  assert.equal(normalize({ ...s, profile: { sex: 'x' } }).profile, null);
  assert.equal(normalize({ ...s, profile: { ...s.profile, birth: '1996-02-31' } }).profile, null);
});
test('Makros passen zu Kalorien', () => {
  assert.ok(P.macrosFit({ kcal: 370, p: 13.5, c: 58.7, f: 7 }));
  assert.ok(!P.macrosFit({ kcal: 100, p: 30, c: 35, f: 12 }));
});
test('Kein Abnehm-Fortschritt unter 18 oder in der Schwangerschaft', () => {
  assert.equal(P.progress(make({ profile: { birth: '2012-01-01' } }), T), null);
  assert.equal(P.progress(make({ activity: { pregnant: true } }), T), null);
});
