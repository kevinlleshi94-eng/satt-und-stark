// Kalorien- und Makroziele aus Profil, Alltag und Ziel. Ohne Oberfläche, damit alles testbar bleibt.
import { shiftKey, parseKey, weekAverage } from './logic.js';

export const KCAL_PER_KG = 7700; // Energie in einem Kilo Körpergewicht
export const JOBS = [
  [1.4, 'Fast nur sitzend', 'Büro, Homeoffice, wenig Wege'],
  [1.6, 'Sitzen, Gehen und Stehen', 'z. B. Labor, Studium, Fahrdienst'],
  [1.8, 'Viel gehen und stehen', 'z. B. Verkauf, Gastronomie, Handwerk'],
  [2.0, 'Körperlich schwer', 'z. B. Bau, Landwirtschaft'],
];
// MET = Vielfaches des Ruheverbrauchs während der Belastung
export const SPORTS = [[3.5, 'Leicht', 'lockeres Training, Yoga'], [5, 'Mittel', 'Krafttraining, zügiges Radfahren'], [7.5, 'Hart', 'Laufen, Fußball, HIIT']];

export const daysBetween = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 86400000);

export const ageAt = (birth, key) => {
  const [y, m, d] = birth.split('-').map(Number), [Y, M, D] = key.split('-').map(Number);
  return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
};

export const bmi = (kg, height) => kg / (height / 100) ** 2;

// Letzte Messung bis einschließlich `key`.
export const lastWeight = (weights, key) => {
  const k = Object.keys(weights).filter((x) => x <= key).sort().at(-1);
  return k ? { key: k, kg: weights[k] } : null;
};

// Rechengewicht: Schnitt der 7 Tage bis zur letzten Messung, damit Tagesschwankungen das Ziel nicht verschieben.
export const calcWeight = (state, key) => {
  const last = lastWeight(state.weights, key);
  return last ? weekAverage(state.weights, last.key) : state.plan?.startKg ?? null;
};

// Ruhe- und Gesamtverbrauch oder der Grund, warum nicht gerechnet wird.
export const energy = (state, key, kg = calcWeight(state, key)) => {
  const { profile: p, activity: a } = state;
  if (!p || !a || !kg) return { ok: false, reason: '' };
  const age = ageAt(p.birth, key);
  if (age < 18) return { ok: false, reason: 'Die Formeln gelten nur für Erwachsene. Unter 18 berechnet die App deshalb keine Ziele. Kinder- und Jugendärzte helfen dir weiter.' };
  if (a.pregnant) return { ok: false, reason: 'In Schwangerschaft und Stillzeit brauchst du mehr Energie, und Diäten sind nicht geeignet. Die App berechnet deshalb keine Ziele. Besprich das bitte ärztlich.' };
  const bmr = a.bodyFat
    ? 370 + 21.6 * kg * (1 - a.bodyFat / 100) // Katch-McArdle
    : 10 * kg + 6.25 * p.height - 5 * age + { m: 5, w: -161, d: -78 }[p.sex]; // Mifflin-St. Jeor
  const sport = (a.sessions * (a.minutes / 60) * (a.met - 1) * kg) / 7;
  const tdee = bmr * a.pal + sport;
  // Nie unter den Ruheverbrauch und nie unter eine übliche Untergrenze planen.
  const floor = Math.min(tdee, Math.max(bmr, { m: 1500, w: 1200, d: 1350 }[p.sex]));
  return { ok: true, kg, age, bmr, sport, tdee, floor };
};

const redLimit = (kg) => Math.min(1, kg * 0.01); // kg pro Woche, ab hier ungesund
const greenLimit = (kg, type) => Math.min(0.95, kg * (type === 'gain' ? 0.005 : 0.007));
const perDay = (rate) => (rate * KCAL_PER_KG) / 7;

// Bewertet ein Ziel. level: green | yellow | red | error
export const checkPlan = (state, plan, key) => {
  if (plan.type === 'hold') return { level: 'green', rate: 0, text: 'Du hältst dein Gewicht und isst so viel, wie du verbrauchst.' };
  const draft = { ...state, plan, weights: { ...state.weights, [plan.startDate]: plan.startKg } };
  const e = energy(draft, key);
  if (!e.ok) return { level: 'error', text: e.reason || 'Bitte fülle zuerst Profil und Alltag aus.' };
  const lose = plan.type === 'lose', { targetKg } = plan, h = state.profile.height;
  const left = lose ? e.kg - targetKg : targetKg - e.kg;
  if (!(left > 0)) return { level: 'error', text: lose ? 'Zum Abnehmen muss dein Zielgewicht unter deinem aktuellen Gewicht liegen.' : 'Zum Zunehmen muss dein Zielgewicht über deinem aktuellen Gewicht liegen.' };
  if (lose && bmi(targetKg, h) < 18.5) {
    return { level: 'red', text: `Dieses Zielgewicht wäre Untergewicht. Bei deiner Größe sind mindestens ${(Math.ceil(18.5 * (h / 100) ** 2 * 10) / 10).toLocaleString('de-DE')} kg gesund.` };
  }
  const room = lose ? (e.tdee - e.floor) * 7 / KCAL_PER_KG : Infinity;
  const good = Math.min(greenLimit(e.kg, plan.type), room);
  const suggest = good > 0.02 ? shiftKey(key, Math.ceil((left / good) * 7)) : null;
  if (!plan.targetDate) return { level: 'none', suggest, text: '' };
  const days = daysBetween(key, plan.targetDate);
  if (days < 1) return { level: 'error', suggest, text: 'Das Zieldatum muss in der Zukunft liegen.' };
  const rate = (left / days) * 7;
  const r = { rate, suggest, kcal: e.tdee + (lose ? -1 : 1) * perDay(rate) };
  if (rate >= redLimit(e.kg)) return { ...r, level: 'red', text: lose ? 'Das ist zu schnell und ungesund. Du würdest viel Muskelmasse verlieren und das Gewicht schwer halten.' : 'Das ist zu schnell. Du würdest fast nur Fett zunehmen.' };
  if (rate > room + 1e-9) return { ...r, level: 'red', text: 'Dafür müsstest du weniger essen, als dein Körper in Ruhe braucht. Das ist ungesund.' };
  if (rate > good + 1e-9) return { ...r, level: 'yellow', text: lose ? 'Machbar, aber anspruchsvoll. Etwas mehr Zeit schont deine Muskeln und ist leichter durchzuhalten.' : 'Machbar, aber du wirst dabei auch mehr Fett aufbauen.' };
  if (!lose && bmi(targetKg, h) >= 30) return { ...r, level: 'yellow', text: 'Das Tempo passt, aber dein Zielgewicht läge im Bereich von starkem Übergewicht (BMI ab 30).' };
  return { ...r, level: 'green', text: 'Realistisch und gesund.' };
};

// 2 g Eiweiß und 1 g Fett je kg, Rest Kohlenhydrate. Ab BMI 30 zählt das Gewicht, das BMI 30 entspricht.
export const macrosFor = (kcal, kg, height) => {
  const cap = 30 * (height / 100) ** 2, ref = Math.min(kg, cap), MIN_CARBS = 50;
  let p = 2 * ref, f = ref;
  const carbs = () => (kcal - p * 4 - f * 9) / 4;
  if (carbs() < MIN_CARBS) f = Math.max(0.7 * ref, f - ((MIN_CARBS - carbs()) * 4) / 9);
  if (carbs() < MIN_CARBS) p = Math.max(1.6 * ref, p - (MIN_CARBS - carbs()));
  const adjusted = p < 2 * ref - 1e-9 || f < ref - 1e-9;
  p = Math.round(p); f = Math.round(f);
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
  return { p, f, c, kcal: p * 4 + c * 4 + f * 9, ref, capped: kg > cap, adjusted }; // Kalorien = exakt die Summe der Makros
};

export const planReady = (state) => !!(state.profile && state.activity && state.plan);

// Tagesziel für einen Tag, oder null, solange nichts eingerichtet ist.
export const targetsFor = (state, key) => {
  if (!planReady(state)) return null;
  const e = energy(state, key);
  if (!e.ok) return null;
  const { plan } = state;
  const left = plan.type === 'lose' ? e.kg - plan.targetKg : plan.type === 'gain' ? plan.targetKg - e.kg : 0;
  const reached = plan.type !== 'hold' && left <= 0.1;
  const want = plan.type === 'hold' || reached ? 0 : Math.min(plan.rate, redLimit(e.kg));
  const kcal = plan.type === 'lose' ? Math.max(e.floor, e.tdee - perDay(want)) : e.tdee + perDay(want);
  const rate = (Math.abs(e.tdee - kcal) * 7) / KCAL_PER_KG;
  const from = lastWeight(state.weights, key)?.key ?? key;
  const eta = rate > 0.02 ? shiftKey(from, Math.ceil((left / rate) * 7)) : null;
  return { ...macrosFor(kcal, e.kg, state.profile.height), energy: e, rate, reached, eta, late: eta && plan.targetDate ? daysBetween(plan.targetDate, eta) : 0 };
};

// Fortschritt vom Start zum Ziel, mit der letzten echten Messung.
export const progress = (state, key) => {
  const { plan } = state;
  // Wo keine Ziele berechnet werden dürfen (unter 18, schwanger), auch keinen Abnehm-Fortschritt zeigen.
  if (!plan || !energy(state, key, 70).ok) return null;
  const now = lastWeight(state.weights, key)?.kg ?? plan.startKg;
  const diff = Math.round((now - plan.startKg) * 10) / 10;
  if (plan.type === 'hold') return { now, diff, hold: true, inRange: Math.abs(diff) <= 1.5 };
  const total = Math.abs(plan.targetKg - plan.startKg);
  const done = Math.round((plan.type === 'lose' ? -diff : diff) * 10) / 10;
  return { now, diff, total, done, pct: total ? Math.min(100, Math.max(0, (done / total) * 100)) : 100, steps: Math.max(0, Math.floor(done + 1e-9)) };
};

// Passen die angegebenen Kalorien zu den Makros? Ballaststoffe und Alkohol erklären kleine Abweichungen.
export const macroKcal = (f) => f.p * 4 + f.c * 4 + f.f * 9;
export const macrosFit = (f) => Math.abs(macroKcal(f) - f.kcal) <= Math.max(25, f.kcal * 0.2);
