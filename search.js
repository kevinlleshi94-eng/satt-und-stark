import { cleanCode } from './products.js';

// Suche in der großen Datenbank (BLS) und online nach Markenprodukten.
export const fold = (s) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Alltagswörter, die in der Datenbank anders heißen
const SYNONYMS = { eis: 'speiseeis', eiscreme: 'speiseeis', nutella: 'nuss-nougat-creme', nougatcreme: 'nuss-nougat-creme', brezel: 'laugenbrezel', breze: 'laugenbrezel', semmel: 'brotchen', semmeln: 'brotchen', eier: 'ei', cola: 'colagetrank',
  chips: 'kartoffelchips', frikadelle: 'frikadelle', bulette: 'frikadelle', bouletten: 'frikadelle', lahmacun: 'turkische pizza', pommes: 'pommes frites', mohre: 'karotte', mohren: 'karotte', marmelade: 'konfiture', sekt: 'schaumwein', schorle: 'saftschorle', krapfen: 'berliner', thunfisch: 'thunfisch', spaghetti: 'eierteigwaren', nudeln: 'eierteigwaren', pasta: 'eierteigwaren', wurstchen: 'wiener', sprudel: 'mineralwasser', wasser: 'mineralwasser' };

const index = new WeakMap();
const parts = (food) => {
  let p = index.get(food);
  if (!p) { const n = fold(food.name); index.set(food, p = { n, w: n.split(/[\s,/()]+/).filter(Boolean) }); }
  return p;
};
// 0 = bester Treffer, 9 = keiner. Im Deutschen steht das Wichtige hinten: „brot“ meint eher Weizenbrot als Brotaufstrich.
export const rankFood = (food, words) => {
  const { n, w } = parts(food);
  if (!words.every((x) => n.includes(x))) return 9;
  const q = words[0];
  if (w[0] === q) return 0;
  if (w.slice(0, 2).includes(q)) return 1;
  if (q.length >= 4 && w[0].endsWith(q) && !w[0].includes('-')) return 2;
  if (w[0].startsWith(q)) return 3;
  return w.some((x) => x === q || x.startsWith(q)) ? 4 : q.length >= 3 ? 5 : 8;
};

// Innereien und Abschnitte stehen sonst wegen ihrer kurzen Namen ganz oben
const RARE = /herz|leber|magen|innereien|niere|zunge|hirn|lunge|milz|schwarte|fettabschnitt|russisch/;
// Treffer aus der handverlesenen Liste und den eigenen Lebensmitteln gehen vor.
const score = (food, words, curated) => {
  const r = rankFood(food, words), n = parts(food).n;
  return r === 9 ? 9 : r - (curated && r <= 3 ? 3.5 : 0) + (RARE.test(n) && !words.some((x) => RARE.test(x)) ? 3 : 0);
};

// lists: nach Wichtigkeit sortierte Gruppen von Treffern { food, … }
export const searchFoods = (lists, query, max = 60) => {
  const run = (words) => lists.flatMap((list, prio) => list.map((h) => ({ h, prio, rank: score(h.food, words, prio < lists.length - 1), ok: rankFood(h.food, words) < 9 })))
    .filter((x) => x.ok);
  const words = fold(query).split(/[\s,]+/).filter(Boolean);
  if (!words.length) return [];
  let hits = run(words);
  const alt = SYNONYMS[words.join(' ')] ?? (SYNONYMS[words[0]] && [SYNONYMS[words[0]], ...words.slice(1)].join(' '));
  if (alt) hits = [...run(alt.split(' ')).map((x) => ({ ...x, rank: x.rank - 0.5 })), ...hits];
  // Mehrzahl: croissants -> croissant, tomaten -> tomate
  if (!hits.length) for (const end of [/s$/, /n$/, /en$/, /er?$/]) { hits = run(words.map((x) => (x.length > 4 ? x.replace(end, '') : x))); if (hits.length) break; }
  const seen = new Set();
  return hits.sort((a, b) => a.rank - b.rank || a.prio - b.prio || a.h.food.name.length - b.h.food.name.length)
    .filter(({ h }) => !seen.has(h.food.name) && seen.add(h.food.name)).slice(0, max).map((x) => x.h);
};

let bls = null, loading;
export const blsFoods = () => bls || [];
export const loadBls = () => (loading ??= fetch('bls.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then((rows) => (bls = rows.map(([name, kcal, p, c, f, ml]) => ({ name, kcal, p, c, f, portion: 100, unit: ml ? 'ml' : 'g' }))))
  .catch((e) => { loading = undefined; throw e; }));

// Übliche Stückgewichte nach Name. Die erste passende Regel zählt. Durchschnittswerte.
const S = (one, many, g, size) => ({ one, many, g, size: size || '' });
const trio = (one, many, a, b, c) => [S(one, many, b, 'mittel'), S(one, many, a, 'klein'), S(one, many, c, 'groß')];
const slice = (g) => [S('Scheibe', 'Scheiben', g)], spoons = (tl, el) => [S('EL', 'EL', el), S('TL', 'TL', tl)];
const RULES = [
  [/mehl( |$)|starke( |$)|griess( |$)|paniermehl/, spoons(4, 10)],
  [/chips/, [S('Handvoll', 'Handvoll', 25), S('Tüte', 'Tüten', 175)]], [/popcorn/, [S('Portion', 'Portionen', 50)]], [/teig( |$|\/)/, [S('Portion', 'Portionen', 100)]],
  [/^(ol|.*ol)( |$)|margarine|butterschmalz|schmalz|^butter( |$)/, spoons(4, 12)],
  [/croissant/, [S('Croissant', 'Croissants', 60)]], [/franzbrotchen/, [S('Stück', 'Stück', 90)]],
  [/burger/, [S('Burger', 'Burger', 200)]], [/doner|durum/, [S('Döner', 'Döner', 400)]], [/pizzabaguette/, [S('Baguette', 'Baguettes', 125)]], [/pizza/, [S('Pizza', 'Pizzen', 350), S('Stück', 'Stücke', 90)]],
  [/suppe|eintopf|bruhe/, [S('Teller', 'Teller', 300)]],
  [/toastbrot/, slice(30)], [/knackebrot|knusperbrot/, slice(10)], [/zwieback/, slice(10)], [/brezel/, [S('Brezel', 'Brezeln', 85)]], [/brotchen/, [S('Brötchen', 'Brötchen', 60)]], [/baguette/, [S('Baguette', 'Baguettes', 250), S('Scheibe', 'Scheiben', 20)]],
  [/brot( |$|\/|,)/, slice(50)],
  [/muffin/, [S('Muffin', 'Muffins', 80)]], [/donut|berliner/, [S('Stück', 'Stück', 65)]], [/waffel(n)?( |$)/, [S('Waffel', 'Waffeln', 50)]], [/eierkuchen|pfannkuchen|crepe/, [S('Pfannkuchen', 'Pfannkuchen', 100)]],
  [/kuchen|torte|strudel/, [S('Stück', 'Stücke', 120)]], [/keks|platzchen|platzen|geback|makrone/, [S('Stück', 'Stück', 10)]], [/praline|bonbon/, [S('Stück', 'Stück', 8)]], [/riegel/, [S('Riegel', 'Riegel', 40)]], [/schokolade/, [S('Rippe', 'Rippen', 20), S('Tafel', 'Tafeln', 100)]],
  [/speiseeis/, [S('Kugel', 'Kugeln', 50)]], [/pudding|joghurt|quarkspeise/, [S('Becher', 'Becher', 150), S('EL', 'EL', 25)]], [/quark|frischkase/, [S('EL', 'EL', 30), S('Becher', 'Becher', 250)]],
  [/konfiture|marmelade|gelee|honig|creme( |$)|mus( |$)|brotaufstrich/, spoons(8, 20)], [/ketchup|mayonnaise|senf|sosse|sauce|dressing/, spoons(5, 15)], [/zucker( |$)/, spoons(5, 12)],
  [/mozzarella/, [S('Kugel', 'Kugeln', 125)]], [/kase|gouda|emmentaler|edamer|tilsiter|butterkase/, slice(30)], [/salami|schinken|mortadella|lyoner|aufschnitt/, slice(18)], [/bratwurst|currywurst/, [S('Wurst', 'Würste', 120)]], [/wiener|frankfurter|wurstchen/, [S('Würstchen', 'Würstchen', 50)]],
  [/frikadelle/, [S('Frikadelle', 'Frikadellen', 120)]], [/schnitzel/, [S('Schnitzel', 'Schnitzel', 150)]], [/steak/, [S('Steak', 'Steaks', 200)]], [/filet|brust/, [S('Filet', 'Filets', 150)]], [/knodel|kloss|klosse/, [S('Kloß', 'Klöße', 80)]],
  [/pommes/, [S('Portion', 'Portionen', 150)]], [/^(lachs|forelle|kabeljau|seelachs|scholle|zander|rotbarsch|thunfisch|heilbutt)/, [S('Filet', 'Filets', 125)]], [/auflauf|lasagne|gratin|gulasch|curry|ragout/, [S('Portion', 'Portionen', 350)]], [/teigwaren|reis( |$)|nudel|kartoffelpuree/, [S('Portion', 'Portionen', 200)]], [/salat/, [S('Portion', 'Portionen', 150)]],
  [/^apfel( |$)/, trio('Apfel', 'Äpfel', 110, 150, 200)], [/^birne( |$)/, trio('Birne', 'Birnen', 120, 160, 210)], [/^banane( |$)/, trio('Banane', 'Bananen', 90, 120, 150)], [/^orange( |$)/, trio('Orange', 'Orangen', 110, 150, 200)], [/^pfirsich|^nektarine/, trio('Frucht', 'Früchte', 90, 125, 160)], [/^kiwi( |$)/, trio('Kiwi', 'Kiwis', 55, 75, 95)], [/^mandarine|^clementine/, trio('Frucht', 'Früchte', 40, 60, 80)], [/^pflaume|^aprikose|^feige/, trio('Frucht', 'Früchte', 25, 40, 55)], [/^mango( |$)/, trio('Mango', 'Mangos', 180, 250, 350)], [/^tomate( |$)/, trio('Tomate', 'Tomaten', 70, 100, 150)], [/^kartoffel( |$)/, trio('Kartoffel', 'Kartoffeln', 60, 90, 150)],
  [/nusse?( |$)|mandel|kerne|samen/, [S('Handvoll', 'Handvoll', 25), S('EL', 'EL', 10)]],
];
const DRINKS = [[/eistee/, [S('Glas', 'Gläser', 200), S('Flasche', 'Flaschen', 500)]], [/likor|brand|rum|whisk|wodka|korn|geist|spirituose/, [S('Schnapsglas', 'Schnapsgläser', 20)]], [/schaumwein|perlwein|sekt/, [S('Glas', 'Gläser', 100)]], [/bier|pils|kolsch|export|radler|weizen|bock/, [S('Flasche', 'Flaschen', 500), S('kleine Flasche', 'kleine Flaschen', 330)]], [/wein(?!traube)/, [S('Glas', 'Gläser', 150)]], [/kaffee|tee( |$)|espresso|cappuccino|kakao/, [S('Tasse', 'Tassen', 200)]], [/cocktail/, [S('Glas', 'Gläser', 200)]], [/./, [S('Glas', 'Gläser', 200), S('Flasche', 'Flaschen', 500)]]];
export const guessMeasures = (food) => {
  const full = fold(food.name), n = full.split(/,| \(| mit | in | aus | fur | auf | gefullt| uberzogen| umhullt/)[0];
  if (food.unit === 'ml') return DRINKS.find(([r]) => r.test(n))[1];
  if (/pulver/.test(full)) return spoons(3, 10);
  if (/getrocknet/.test(full) && !/wurst|schinken|salami/.test(n)) return null;
  return RULES.find(([r]) => r.test(n))?.[1] ?? null;
};

// Markenprodukte bei Open Food Facts. Erst auf Deutschland begrenzt, sonst weltweit.
export const searchOnline = async (text) => {
  const q = text.replace(/[^\p{L}\p{N}\s%]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60);
  for (const where of [' countries:"en:germany"', '']) {
    const u = `https://search.openfoodfacts.org/search?${new URLSearchParams({ q: q + where, langs: 'de', page_size: '50', fields: 'code,product_name,product_name_de,brands,nutriments' })}`;
    const r = await fetch(u, { signal: AbortSignal.timeout(12000), credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const hits = onlineHits((await r.json()).hits || []);
    if (hits.length) return hits;
  }
  return [];
};
export const onlineHits = (raw) => {
  const seen = new Set();
  return raw.map((h) => {
    const k = h.nutriments?.['energy-kcal_100g'], brand = String([].concat(h.brands || [])[0] || '').replace(/^\w\w:/, '').replace(/-/g, ' ').split(',')[0].trim();
    return { code: String(h.code || ''), name: String(h.product_name_de || h.product_name || '').trim(), brand: brand.replace(/^\p{Ll}/u, (c) => c.toUpperCase()), kcal: k >= 0 && k !== null ? Number(k) : null };
  }).filter((h) => cleanCode(h.code) && h.name).sort((a, b) => (a.kcal === null) - (b.kcal === null)) // ohne Kalorien nach hinten
    .filter((h) => { const key = fold(h.name + h.brand); return !seen.has(key) && seen.add(key); }).slice(0, 30);
};
