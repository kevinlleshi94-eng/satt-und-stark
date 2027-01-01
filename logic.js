// Reine Rechenlogik ohne Oberfläche – wird von app.js und den Tests benutzt.
export const NUTRIENTS = ['kcal', 'p', 'c', 'f'];

export const dateKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const parseKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

export const shiftKey = (key, days) => {
  const d = parseKey(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
};

// Deutsche Eingaben: "82,5" und "82.5" bedeuten beide 82.5
export const num = (v) => {
  const n = parseFloat(String(v ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

// Nährwerte sind je 100 g bzw. 100 ml gespeichert.
export const nutritionFor = (food, amount) =>
  Object.fromEntries(NUTRIENTS.map((k) => [k, (food[k] * amount) / 100]));

export const sumEntries = (entries) =>
  entries.reduce((sum, e) => {
    const n = nutritionFor(e.food, e.amount);
    NUTRIENTS.forEach((k) => (sum[k] += n[k]));
    return sum;
  }, { kcal: 0, p: 0, c: 0, f: 0 });

const UNITS = { kg: ['g', 1000], g: ['g', 1], l: ['ml', 1000], ml: ['ml', 1] };
const WORD_UNITS = {
  stück: 'Stück', stk: 'Stück', packung: 'Packung', packungen: 'Packung', pck: 'Packung',
  dose: 'Dose', dosen: 'Dose', flasche: 'Flasche', flaschen: 'Flasche',
  glas: 'Glas', gläser: 'Glas', bund: 'Bund', becher: 'Becher',
};

// "1,5 kg Kartoffeln" -> { name: 'Kartoffeln', qty: 1500, unit: 'g' }
export const parseShopping = (text) => {
  const clean = text.trim().replace(/\s+/g, ' ')
    // "Hähnchen 1 kg" genauso lesen wie "1 kg Hähnchen"
    .replace(/^(\D.*?) (\d+(?:[.,]\d+)?) ?(kg|g|l|ml)$/i, '$2 $3 $1');
  const m = clean.match(/^(\d+(?:[.,]\d+)?)\s*(?:x\s+)?(.+)$/i);
  if (!m) return { name: clean, qty: null, unit: '' };
  const qty = num(m[1]);
  const rest = m[2];
  const u = rest.match(/^([a-zäöüß]+)\.?\s+(.+)$/i);
  if (u) {
    const key = u[1].toLowerCase();
    if (Object.hasOwn(UNITS, key)) return { name: u[2], qty: qty * UNITS[key][1], unit: UNITS[key][0] };
    if (Object.hasOwn(WORD_UNITS, key)) return { name: u[2], qty, unit: WORD_UNITS[key] };
  }
  return { name: rest, qty, unit: '' };
};

// Gleicher Artikel mit gleicher Einheit wird zusammengezählt statt doppelt gelistet.
export const addShopping = (list, item) => {
  const same = list.find((x) => !x.done && x.unit === item.unit &&
    (x.qty === null) === (item.qty === null) &&
    x.name.toLowerCase() === item.name.toLowerCase());
  if (!same) return [...list, item];
  if (item.qty === null) return list;
  return list.map((x) => (x === same ? { ...x, qty: x.qty + item.qty } : x));
};

export const fmt = (n, digits = 0) =>
  n.toLocaleString('de-DE', { maximumFractionDigits: digits });

const PLURALS = { Packung: 'Packungen', Dose: 'Dosen', Flasche: 'Flaschen', Glas: 'Gläser' };

export const formatQty = ({ qty, unit }) => {
  if (qty === null) return '';
  if (unit === 'g' && qty >= 1000) return `${fmt(qty / 1000, 2)} kg`;
  if (unit === 'ml' && qty >= 1000) return `${fmt(qty / 1000, 2)} l`;
  return `${fmt(qty, 1)} ${(qty !== 1 && PLURALS[unit]) || unit || '×'}`;
};

export const AISLES = ['Obst & Gemüse', 'Fleisch & Fisch', 'Kühlregal', 'Brot', 'Vorrat', 'Getränke', 'Sonstiges'];

const AISLE_WORDS = [
  ['Getränke', ['wasser', 'saft', 'cola', 'bier', 'wein', 'kaffee', 'tee', 'limo']],
  ['Vorrat', ['erdnuss', 'tomatenmark', 'passiert', 'dose', 'reis', 'nudel', 'spaghetti', 'hafer', 'mehl', 'zucker', 'öl', 'linsen', 'kichererbsen', 'bohnen', 'mandel', 'nüsse', 'nuss', 'honig', 'salz', 'pfeffer', 'whey', 'protein', 'müsli', 'schokolade', 'couscous', 'quinoa']],
  ['Fleisch & Fisch', ['hähnchen', 'huhn', 'pute', 'rind', 'hack', 'schwein', 'lachs', 'thunfisch', 'fisch', 'garnele', 'wurst', 'schinken', 'steak']],
  ['Kühlregal', ['milch', 'quark', 'joghurt', 'skyr', 'käse', 'butter', 'sahne', 'eier', 'mozzarella', 'feta', 'tofu', 'gouda']],
  ['Brot', ['brot', 'brötchen', 'toast', 'wrap', 'tortilla']],
  ['Obst & Gemüse', ['apfel', 'äpfel', 'banane', 'beere', 'orange', 'zitrone', 'traube', 'birne', 'mango', 'avocado', 'tomate', 'gurke', 'paprika', 'brokkoli', 'spinat', 'salat', 'karotte', 'möhre', 'zwiebel', 'knoblauch', 'kartoffel', 'zucchini', 'pilz', 'champignon', 'lauch', 'kohl', 'aubergine', 'obst', 'gemüse']],
];

export const aisleFor = (name) => {
  const n = name.toLowerCase();
  if (/^eis?er?$/.test(n) || n === 'ei') return 'Kühlregal';
  const hit = AISLE_WORDS.find(([, words]) => words.some((w) => n.includes(w)));
  return hit ? hit[0] : 'Sonstiges';
};

export const volume = (workout) =>
  workout.exercises.reduce((s, ex) => s + ex.sets.reduce((t, x) => t + (x.done ? (x.kg || 0) * (x.reps || 0) : 0), 0), 0);

// Letztes abgeschlossenes Training, in dem die Übung vorkam.
export const lastSets = (workouts, name) => {
  const sorted = [...workouts].sort((a, b) => b.start - a.start);
  for (const w of sorted) {
    const ex = w.exercises.find((e) => e.name === name);
    if (ex) return ex.sets;
  }
  return null;
};

// Durchschnitt der Einträge in den 7 Tagen bis einschließlich `key`.
export const weekAverage = (weights, key) => {
  const from = shiftKey(key, -6);
  const vals = Object.entries(weights).filter(([k]) => k >= from && k <= key).map(([, v]) => v);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
};

export const emptyState = () => ({
  profile: null, activity: null, plan: null, goals: null, log: {}, customFoods: [], shopping: [], workouts: [], active: null, customExercises: [], weights: {},
});

// Prüft geladene oder importierte Daten und verwirft, was nicht passt.
export const normalize = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Keine gültige Sicherung');
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const n = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
  const opt = (v) => (v === null || v === undefined || v === '' ? null : n(v));
  const s = (v) => String(v ?? '');
  const isDay = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k);
  const food = (x) => ({ name: s(x.name), kcal: n(x.kcal), p: n(x.p), c: n(x.c), f: n(x.f), portion: n(x.portion) || 100, unit: x.unit === 'ml' ? 'ml' : 'g',
    ...(/^\d{8}(\d{5})?$/.test(x.code) && { code: s(x.code) }), ...(x.off === true && { off: true }), ...(Number(x.pack) > 0 && { pack: Number(x.pack) }) });
  const piece = (x) => (x && typeof x === 'object' && Number(x.g) > 0 && Number(x.n) > 0
    ? { piece: { one: s(x.one), many: s(x.many), size: s(x.size), g: Number(x.g), n: Number(x.n) } } : {});
  const workout = (w) => ({
    id: s(w.id), start: n(w.start), end: opt(w.end),
    exercises: arr(w.exercises).map((e) => ({ name: s(e.name), sets: arr(e.sets).map((x) => ({ kg: opt(x.kg), reps: opt(x.reps), done: !!x.done })) })),
  });
  const real = (k) => isDay(s(k)) && dateKey(parseKey(k)) === k;
  const P = obj(raw.profile), A = obj(raw.activity), G = obj(raw.plan);
  const between = (v, a, b) => Number(v) >= a && Number(v) <= b;
  return {
    profile: ['m', 'w', 'd'].includes(P.sex) && real(P.birth) && between(P.height, 120, 230)
      ? { first: s(P.first), last: s(P.last), sex: P.sex, birth: P.birth, height: Number(P.height) } : null,
    activity: between(A.pal, 1.2, 2.5)
      ? { pal: Number(A.pal), sessions: n(A.sessions), minutes: n(A.minutes), met: Math.max(1, n(A.met)), bodyFat: between(A.bodyFat, 3, 70) ? Number(A.bodyFat) : null, pregnant: !!A.pregnant } : null,
    plan: ['lose', 'gain', 'hold'].includes(G.type) && between(G.startKg, 30, 350) && real(G.startDate) && (G.type === 'hold' || (between(G.targetKg, 30, 350) && real(G.targetDate)))
      ? { type: G.type, startKg: Number(G.startKg), startDate: G.startDate, targetKg: G.type === 'hold' ? null : Number(G.targetKg), targetDate: G.type === 'hold' ? null : G.targetDate, rate: n(G.rate) } : null,
    goals: raw.goals && typeof raw.goals === 'object' ? Object.fromEntries(NUTRIENTS.map((k) => [k, n(raw.goals[k])])) : null,
    log: Object.fromEntries(Object.entries(obj(raw.log)).filter(([k]) => isDay(k)).map(([k, v]) =>
      [k, arr(v).filter((e) => e.food).map((e) => ({ id: s(e.id), meal: n(e.meal) % 4, food: food(e.food), amount: n(e.amount), ...piece(e.piece) }))])),
    customFoods: arr(raw.customFoods).map(food),
    shopping: arr(raw.shopping).map((x) => ({ id: s(x.id), name: s(x.name), qty: opt(x.qty), unit: s(x.unit), aisle: AISLES.includes(x.aisle) ? x.aisle : 'Sonstiges', done: !!x.done })),
    workouts: arr(raw.workouts).map(workout),
    active: raw.active ? workout(raw.active) : null,
    customExercises: (Array.isArray(raw.customExercises) ? raw.customExercises : []).map(s),
    weights: Object.fromEntries(Object.entries(obj(raw.weights)).filter(([k, v]) => isDay(k) && Number(v) > 0).map(([k, v]) => [k, Number(v)])),
  };
};

/* ---------- Portionen ---------- */
export const FRACTIONS = [[1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾']];

// 1.5 -> "1½", 0.3333 -> "⅓"
export const fracText = (n) => {
  const whole = Math.floor(n + 0.005), part = n - whole;
  if (Math.abs(part) < 0.005) return fmt(whole);
  const f = FRACTIONS.find(([v]) => Math.abs(v - part) < 0.005);
  return f ? `${whole || ''}${f[1]}` : fmt(n, 2);
};

export const pieceGrams = (p) => Math.round(p.g * p.n * 10) / 10;

export const pieceText = (p) =>
  `${fracText(p.n)} ${p.n > 1.005 ? p.many : p.one}${p.size && p.size !== 'mittel' ? ` (${p.size})` : ''}`;

export const amountText = (e) => {
  const grams = `${fmt(e.amount, 1)} ${e.food.unit}`;
  return e.piece ? `${pieceText(e.piece)} · ${grams}` : grams;
};

/* ---------- Vorschläge ---------- */
// Häufig: an mindestens 2 Tagen in dieser Mahlzeit gegessen (letzte 60 Tage), Neueres zählt mehr.
// Zuletzt: die neuesten übrigen Lebensmittel aus allen Mahlzeiten. Jeweils mit der letzten Menge.
export const suggestions = (log, meal, key, maxOften = 5, maxRecent = 8) => {
  const often = new Map(), recent = new Map(), from = shiftKey(key, -60);
  for (const k of Object.keys(log).filter((x) => x <= key).sort().reverse()) {
    const age = (parseKey(key) - parseKey(k)) / 86400000, seen = new Set();
    for (const e of [...log[k]].reverse()) {
      const { name } = e.food;
      if (!recent.has(name)) recent.set(name, e);
      if (e.meal !== meal || k < from || seen.has(name)) continue;
      seen.add(name);
      const o = often.get(name) || { entry: e, days: 0, score: 0 };
      o.days += 1; o.score += 0.5 ** (age / 21);
      often.set(name, o);
    }
  }
  const top = [...often.values()].filter((o) => o.days >= 2).sort((a, b) => b.score - a.score).slice(0, maxOften).map((o) => o.entry);
  const names = new Set(top.map((e) => e.food.name));
  const used = [...recent.values()];
  return { often: top, recent: used.filter((e) => !names.has(e.food.name)).slice(0, maxRecent), used };
};

// Treffergüte: 0 = ganzes Wort am Anfang, 1 = Namensanfang, 2 = Wortanfang, 3 = irgendwo, 9 = kein Treffer
export const searchRank = (name, words) => {
  const n = name.toLowerCase(), parts = n.split(/[\s,-]+/);
  if (!words.every((w) => n.includes(w))) return 9;
  if (parts[0] === words[0]) return 0;
  if (n.startsWith(words[0])) return 1;
  return parts.some((p) => p.startsWith(words[0])) ? 2 : 3;
};
