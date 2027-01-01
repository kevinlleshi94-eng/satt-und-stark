import { cleanCode } from './products.js';

// Suche in der großen Datenbank (BLS) und online nach Markenprodukten.
export const fold = (s) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Alltagswörter, die in der Datenbank anders heißen: [gesucht, steht dort als]. Ohne Umlaute, klein.
const SAME = [
  ['hafermilch|hafergetrank|oatmilk|oat milk|oatly|hafer milch', 'haferdrink'], ['mandelmilch|mandel milch', 'mandeldrink'], ['sojamilch|soja milch|soyamilch', 'sojadrink'], ['reismilch|reis milch', 'reisdrink'],
  ['pflanzenmilch|pflanzendrink|vegane milch|milchersatz|milchalternative', 'haferdrink|sojadrink|mandeldrink|reisdrink'], ['sojajoghurt|soja joghurt|veganer joghurt', 'soja-joghurtalternative'],
  ['eis|eiscreme', 'speiseeis vanille|speiseeis'], ['tee', 'schwarztee|gruntee|krautertee|fruchtetee'], ['ol|speiseol', 'olivenol|rapsol|sonnenblumenol'], ['nusse|nuss', 'walnuss|haselnuss|mandeln|cashewkern|erdnuss'], ['ei', 'ei|eier|ruhrei|spiegelei'], ['nutella|nougatcreme|nusscreme|schokocreme|schokoaufstrich|nuss nougat creme', 'nuss-nougat-creme'], ['brezel|breze|brezn|laugengeback', 'laugenbrezel'], ['semmel|semmeln|schrippe|schrippen|weckle|rundstuck', 'brotchen'],
  ['eier', 'ei'], ['gekochtes ei|hartgekochtes ei|fruhstucksei', 'huhnerei gekocht|ei'], ['cola|coca cola|cocacola|pepsi', 'colagetrank'], ['cola light|cola zero|coke zero|zero cola|pepsi max|cola ohne zucker', 'colagetrank sussungsmitteln'], ['fanta|orangenlimo', 'orangenlimonade'], ['sprite|7up|zitronenlimo', 'zitronenlimonade'], ['limo', 'limonade'], ['spezi|mezzo mix', 'cola-misch-getrank'], ['energy|energy drink|red bull|redbull|monster energy', 'energydrink'],
  ['chips', 'kartoffelchips'], ['nachos', 'tortillachips'], ['bulette|buletten|boulette|bouletten|fleischpflanzerl|fleischkuchle|hackballchen|fleischballchen', 'frikadelle'], ['lahmacun', 'turkische pizza'], ['pommes|fritten|pommes frites', 'pommes frites'], ['mohre|mohren|mohrrube|ruebli|rubli', 'karotte'],
  ['marmelade', 'konfiture'], ['sekt|prosecco|champagner', 'schaumwein|perlwein'], ['schorle', 'saftschorle'], ['krapfen|kreppel', 'berliner'], ['spaghetti|nudeln|nudel|pasta|penne|fusilli|makkaroni|tagliatelle|farfalle|rigatoni', 'nudeln|eierteigwaren'], ['ramen|nudelsuppe', 'suppe eierteigwaren'],
  ['wurstchen|wiener wurstchen|saitenwurst', 'wiener'], ['sprudel|wasser|selters', 'mineralwasser'], ['huhnchen|huhn|huhnerfleisch|chicken|poulet|broiler|hendl', 'hahnchen'], ['huhnerbrust|huhnchenbrust|chicken breast|hahnchenfilet|hahnchenbrustfilet|huhnerfilet', 'hahnchenbrust|hahnchen brustfilet'], ['nuggets|hahnchennuggets|chickennuggets', 'chicken nuggets'], ['pute|truthahn', 'pute'], ['putenfleisch|putensteak|putenfilet', 'putenbrust|pute fleisch'],
  ['hack|gehacktes|hackfleisch|gemischtes hack|hack gemischt', 'hackfleisch'], ['rinderhack|rinder hack', 'rinderhackfleisch|rind hackfleisch'], ['schweinehack|schweinehackfleisch|mett', 'schwein hackfleisch|hackepeter'], ['rindersteak|rumpsteak|huftsteak', 'rind steak|rind rumpsteak'], ['rindfleisch', 'rind fleisch'], ['schweinefleisch', 'schwein fleisch'],
  ['blaubeere|blaubeeren', 'heidelbeere'], ['apfelsine|apfelsinen', 'orange'], ['clementine|clementinen', 'mandarine'], ['sharon|sharonfrucht|persimone', 'kaki'], ['melone', 'wassermelone|honigmelone'], ['shrimp|shrimps|krabben|scampi|prawns', 'garnele'], ['kartoffelbrei|stampfkartoffeln|kartoffelstampf|kartoffelmus', 'kartoffelpuree|kartoffelbrei'], ['pellkartoffel|pellkartoffeln|salzkartoffeln|salzkartoffel', 'kartoffeln gekocht'],
  ['gummibarchen|gummibaren|weingummi|haribo|gummitiere', 'fruchtgummi'], ['milchkaffee|cafe au lait', 'kaffee milch|latte macchiato'], ['latte', 'latte macchiato'], ['o-saft|osaft|o saft', 'orangensaft'], ['eiweisspulver|proteinpulver|whey|eiweissshake|proteinshake|eiweiss shake|protein shake', 'whey-proteinpulver'], ['schokocroissant|schoko croissant|schokoladencroissant', 'croissant nuss-nougat-creme'], ['schoki|schoko', 'schokolade'], ['erdnussmus|peanut butter|peanutbutter', 'erdnussbutter|erdnussmus'], ['porridge|oatmeal|haferbrei', 'porridge|haferflocken'],
  ['lauch', 'porree'], ['blumenkohlroschen|karfiol', 'blumenkohl'], ['rote bete|rote beete|rote ruben', 'rote rube|rote bete'], ['mais', 'zuckermais|mais'], ['feta|schafskase|hirtenkase', 'feta|schafskase'], ['schlagsahne|sahne|schlagobers', 'schlagsahne|sahne'], ['huttenkase|cottage cheese', 'huttenkase|korniger frischkase'], ['topfen', 'quark'], ['paradeiser', 'tomate'], ['erdapfel', 'kartoffel'], ['pfannenkuchen|palatschinken|crepes|crepe', 'pfannkuchen'], ['leberkas', 'leberkase'], ['hotdog', 'hot dog'],
  ['philadelphia|streichkase|exquisa', 'frischkasezubereitung natur'], ['nudelsalat|pastasalat', 'salat eierteigwaren'], ['tzatziki|tsatsiki|zaziki|zatziki', 'zaziki|tsatsiki|joghurt-dip'], ['bbq|bbq sauce|barbecue sauce', 'grillsauce|barbecue'], ['obst|fruchte|obstsalat', 'fruchtmischung|obstsalat'],
  ['filterkaffee', 'kaffee'], ['griechischer joghurt|greek yogurt|griechischer jogurt', 'griechischer joghurt'], ['bolognese|spaghetti bolognese|spagetti bolognese|nudeln bolognese|pasta bolognese', 'eierteigwaren bologneser|bolognese|bologneser'], ['spaghetti carbonara|nudeln carbonara|pasta carbonara', 'eierteigwaren carbonara'], ['studentenfutter|nussmix|nussmischung', 'studentenfutter'],
];
const SYNONYMS = new Map(SAME.flatMap(([from, to]) => from.split('|').map((k) => [k, to.split('|')])));

const index = new WeakMap();
const parts = (food) => {
  let p = index.get(food);
  if (!p) { const n = fold(food.name); index.set(food, p = { n, w: n.split(/[\s,/()]+/).filter(Boolean) }); }
  return p;
};
const tokens = (query) => fold(query).split(/[\s,/()-]+/).filter(Boolean);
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

// Einzahl und Mehrzahl: himbeeren <-> himbeere, tomaten <-> tomate, nudeln <-> nudel
const endings = (w) => (w.length < 4 ? [] : [...new Set([/en$/, /n$/, /s$/, /e$/].map((r) => w.replace(r, '')))].filter((x) => x !== w && x.length >= 4)
  .flatMap((stem) => ['', 'e', 'n', 'en', 's'].map((x) => stem + x))).filter((x) => x !== w);
// Andere Schreibweisen derselben Anfrage: ganze Anfrage, sonst die längste passende Wortgruppe ersetzen
const rewrite = (words) => {
  const whole = words.join(' ');
  if (SYNONYMS.has(whole)) return SYNONYMS.get(whole).map((t) => t.split(' '));
  for (let len = words.length; len > 0; len--) for (let i = 0; i + len <= words.length; i++) {
    const to = SYNONYMS.get(words.slice(i, i + len).join(' '));
    if (to) return to.map((t) => [...words.slice(0, i), ...t.split(' '), ...words.slice(i + len)]);
  }
  return [];
};

// Klingt gleich: yoghurt/joghurt, brokoli/broccoli, mozarella/mozzarella, bretzel/brezel
const sound = (s) => s.replace(/ph/g, 'f').replace(/([gtkr])h/g, '$1').replace(/tz/g, 'z').replace(/c[kh]?/g, 'k').replace(/[yj]/g, 'i').replace(/v/g, 'w').replace(/(.)\1+/g, '$1');
// Zahl der Tippfehler (falsch, fehlt, zu viel, vertauscht); bricht ab, sobald es mehr als max sind
const typos = (a, b, max) => {
  if (Math.abs(a.length - b.length) > max) return 99;
  let before = [], prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > max) return 99;
    before = prev; prev = row;
  }
  return prev[b.length];
};
// Alle bekannten Wörter mit Häufigkeit; Synonyme zählen mit, damit auch „hafermlich“ erkannt wird.
let vocab = { key: '' };
const vocabulary = (lists) => {
  const key = lists.map((l, i) => (i < lists.length - 1 ? l.map((h) => h.food.name).join() : l.length)).join('|');
  if (vocab.key !== key) {
    const count = new Map();
    for (const list of lists) for (const h of list) for (const w of parts(h.food).w.flatMap((x) => (x.includes('-') ? [x, ...x.split('-')] : [x]))) if (w.length > 3 && /^[a-z]/.test(w)) count.set(w, (count.get(w) || 0) + 1);
    for (const k of SYNONYMS.keys()) for (const w of k.split(' ')) if (w.length > 3) count.set(w, (count.get(w) || 0) + 5);
    vocab = { key, list: [...count].map(([w, n]) => ({ w, n, s: sound(w) })) };
  }
  return vocab.list;
};
const similar = (word, words) => {
  const s = sound(word), max = s.length < 4 ? 0 : s.length < 8 ? 1 : s.length < 12 ? 2 : 3;
  const near = [];
  for (const v of words) {
    let d = v.s === s ? 0 : s.length >= 4 && v.s.startsWith(s) ? 0.5 : max ? typos(s, v.s, max) : 99;
    if (d > 0.5 && v.s[0] !== s[0]) d += 1; // der erste Buchstabe stimmt fast immer
    if (d <= max) near.push({ ...v, d });
  }
  near.sort((a, b) => a.d - b.d || b.n - a.n);
  return near.filter((x) => x.d <= near[0].d + 0.5).slice(0, 3).map((x) => x.w);
};

const best = (hits) => Math.min(...hits.map((x) => x.rank));
// lists: nach Wichtigkeit sortierte Gruppen von Treffern { food, … }.
// Das Ergebnis trägt near: true, wenn nur ähnliche Wörter gefunden wurden.
export const searchFoods = (lists, query, max = 60) => {
  const words = tokens(query);
  if (!words.length) return [];
  const all = lists.flatMap((list, prio) => list.map((h) => ({ h, prio, curated: prio < lists.length - 1 })));
  const run = (ws, plus = 0, whole = false) => all.flatMap(({ h, prio, curated }) => {
    if (rankFood(h.food, ws) === 9) return [];
    if (whole && !ws.every((x) => parts(h.food).w.some((w) => w === x || w.split('-').includes(x)))) return [];
    return [{ h, prio, rank: score(h.food, ws, curated) + plus }];
  });
  // Wörtlich, mit anderer Bezeichnung und in Ein-/Mehrzahl
  const exact = (ws) => {
    const other = rewrite(ws);
    const hits = [...run(ws), ...other.flatMap((x, i) => run(x, i * 0.1 - 0.5))];
    for (const [i, w] of ws.entries()) for (const e of endings(w)) {
      const alt = ws.map((x, j) => (j === i ? e : x));
      hits.push(...run(alt, 0.2, true));
      if (!hits.length) hits.push(...rewrite(alt).flatMap((x) => run(x)));
    }
    return hits;
  };
  // „haferdrink“ <-> „hafer drink“, „milchkaffee“ -> „milch kaffee“
  const split = (ws) => ws.flatMap((w, i) => (w.length < 7 ? [] : Array.from({ length: w.length - 5 }, (_, k) => [...ws.slice(0, i), w.slice(k + 3), w.slice(0, k + 3), ...ws.slice(i + 1)])));
  let hits = exact(words), near = false;
  if (words.length > 1) hits.push(...exact([words.join('')]));
  if (!hits.length) {
    near = true;
    const known = vocabulary(lists), n = (w) => all.some(({ h }) => parts(h.food).n.includes(w));
    // Nur unbekannte Wörter ersetzen, die anderen bleiben stehen
    let tries = [[]];
    for (const w of words) { const alt = n(w) || SYNONYMS.has(w) ? [w] : similar(w, known); tries = tries.flatMap((t) => (alt.length ? alt : [w]).map((a) => [...t, a])).slice(0, 9); }
    if (words.length > 1) tries.push(...similar(words.join(''), known).map((w) => [w]));
    hits = tries.filter((t) => t.join() !== words.join()).flatMap((t) => exact(t));
    if (!hits.length) hits = split(words).flatMap((ws) => run(ws, 0, true).concat(ws.every((w) => w.length > 3) ? run(ws, 1) : []));
    // Zuletzt: wenigstens das Wort, das am besten passt
    if (!hits.length && words.length > 1) hits = words.filter((w) => w.length > 3).map((w) => exact([w])).filter((x) => x.length).sort((a, b) => best(a) - best(b))[0] || [];
  }
  const seen = new Set();
  const out = hits.sort((a, b) => a.rank - b.rank || a.prio - b.prio || a.h.food.name.length - b.h.food.name.length)
    .filter(({ h }) => !seen.has(h.food.name) && seen.add(h.food.name)).slice(0, max).map((x) => x.h);
  out.near = near && out.length > 0;
  return out;
};
// Zweite Schreibweise für die Online-Suche, z. B. hafermilch -> haferdrink, mozarella -> mozzarella
export const respell = (query, foods) => {
  const words = tokens(query), known = vocabulary([[], foods.map((food) => ({ food }))]), have = new Set(known.map((v) => v.w));
  const fixed = words.map((w) => (have.has(w) || w.length < 4 ? w : similar(w, known)[0] || w));
  const alt = (rewrite(fixed)[0] || fixed).join(' ');
  return alt === words.join(' ') ? '' : alt;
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
// alt: zweite Schreibweise, falls zur ersten nichts kommt.
export const searchOnline = async (text, alt = '') => {
  const clean = (t) => t.replace(/[^\p{L}\p{N}\s%]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60);
  const de = ' countries:"en:germany"', found = [];
  for (const q of [clean(text) + de, ...(alt ? [clean(alt) + de] : []), clean(text)]) {
    const u = `https://search.openfoodfacts.org/search?${new URLSearchParams({ q, langs: 'de', page_size: '50', fields: 'code,product_name,product_name_de,brands,nutriments' })}`;
    const r = await fetch(u, { signal: AbortSignal.timeout(12000), credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    found.push(...((await r.json()).hits || []));
    const hits = onlineHits(found);
    if (hits.length >= 5) return hits;
  }
  return onlineHits(found);
};
export const onlineHits = (raw) => {
  const seen = new Set();
  return raw.map((h) => {
    const k = h.nutriments?.['energy-kcal_100g'], brand = String([].concat(h.brands || [])[0] || '').replace(/^\w\w:/, '').replace(/-/g, ' ').split(',')[0].trim();
    return { code: String(h.code || ''), name: String(h.product_name_de || h.product_name || '').trim(), brand: brand.replace(/^\p{Ll}/u, (c) => c.toUpperCase()), kcal: k >= 0 && k !== null ? Number(k) : null };
  }).filter((h) => cleanCode(h.code) && h.name).sort((a, b) => (a.kcal === null) - (b.kcal === null)) // ohne Kalorien nach hinten
    .filter((h) => { const key = fold(h.name + h.brand); return !seen.has(key) && seen.add(key); }).slice(0, 30);
};
