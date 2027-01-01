import * as L from './logic.js';
import { FOODS, EXERCISES, measuresOf, defaultMeasure } from './foods.js';
import * as P from './plan.js';
import { cleanCode, isStoreCode, lookup } from './products.js';
import { searchFoods, loadBls, blsFoods, searchOnline, respell } from './search.js';
import { startCamera, scanPhoto, cameraError } from './scan.js';

const { fmt } = L;
const KEY = 'satt-und-stark';
const MEALS = ['Frühstück', 'Mittagessen', 'Abendessen', 'Snacks'];
const MACROS = [['p', 'Eiweiß'], ['c', 'Kohlenhydrate'], ['f', 'Fett']];
const $ = (s, root = document) => root.querySelector(s);
const view = $('#view'), sheet = $('#sheet'), toastEl = $('#toast');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const PATHS = {
  down: 'M6 9l6 6 6-6',
  essen: 'M5 3v6a3 3 0 0 0 6 0V3M8 3v18M19 21V3c-3 1-4 4-4 7v3h4',
  einkauf: 'M3 4h2l2.5 11h10L20 7H6M9 20h.01M17 20h.01',
  training: 'M7 7v10M17 7v10M4 9.5v5M20 9.5v5M7 12h10',
  gewicht: 'M4 4h16v16H4zM8 11a4 4 0 0 1 8 0zM12 11l1.5-2',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 8.5v7M11 8.5v7M13.5 8.5v7M16 8.5v7',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6 6l12 12M18 6L6 18',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
  warn: 'M12 5v9M12 18.5h.01',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
};
const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[n]}"/></svg>`;
const iconBtn = (act, icon, label, data = '') => `<button class="iconbtn" data-act="${act}" ${data} aria-label="${esc(label)}">${ic(icon)}</button>`;

/* ---------- Zustand ---------- */
function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return L.emptyState();
  try { return L.normalize(JSON.parse(raw)); } catch {
    localStorage.setItem(KEY + '-defekt', raw); // nichts verlieren, falls die Daten beschädigt sind
    return L.emptyState();
  }
}
let state = load();
let tab = ['essen', 'einkauf', 'training', 'gewicht'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'essen';
let today = L.dateKey(), day = today, range = 30;
let pick = null; // offenes Lebensmittel-Blatt

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { toast('Speichern fehlgeschlagen. Ist der Speicher voll?'); }
}
const commit = () => { save(); render(); };

let toastTimer;
function toast(msg, undo) {
  toastEl.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Rückgängig</button>' : ''}`;
  (sheet.open ? sheet : document.body).append(toastEl); // über einem offenen Blatt sichtbar und bedienbar
  toastEl.hidden = false;
  if (undo) $('button', toastEl).onclick = () => { toastEl.hidden = true; undo(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.hidden = true), 5000);
}
// Löschen ohne Rückfrage, dafür mit Rückgängig.
function removable(part, msg, fn) {
  const before = structuredClone(state[part]);
  fn();
  commit();
  toast(msg, () => { state[part] = before; commit(); });
}

/* ---------- Ansichten ---------- */
const head = (title, extra = '') => `<header><h1>${title}</h1><div style="display:flex">${extra}${iconBtn('settings', 'gear', 'Profil, Ziel und Daten')}</div></header>`;
const longDate = (k) => L.parseKey(k).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' });
const dayName = (k) => (k === today ? 'Heute' : k === L.shiftKey(today, -1) ? 'Gestern' : longDate(k));
const bar = (v, goal, col = '') => `<div class="bar" ${col && `style="--col:var(--${col})"`}><i style="width:${goal ? Math.min(100, (v / goal) * 100) : 0}%"></i></div>`;

// Ring: voller Kreis = Tagesziel. Text steht daneben, die Farbe trägt nie allein die Bedeutung.
function ring(v, goal, col, size, stroke, inner) {
  const r = (size - stroke) / 2, pct = goal ? Math.min(100, (v / goal) * 100) : 0;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><g fill="none" stroke-width="${stroke}" transform="rotate(-90 ${size / 2} ${size / 2})">
    <circle class="track" cx="${size / 2}" cy="${size / 2}" r="${r}"/>${pct > 0 ? `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--${col})" pathLength="100" stroke-dasharray="${pct} 100"/>` : ''}</g></svg><div>${inner}</div></div>`;
}
const rest = (v, goal, unit) => {
  const d = Math.round(goal) - Math.round(v);
  return d >= 0 ? `noch ${fmt(d)} ${unit}` : `${fmt(-d)} ${unit} drüber`;
};

// Fortschritt zum Zielgewicht: ein Feld je Kilo.
function track(p) {
  const n = Math.ceil(p.total - 1e-9);
  if (n > 20 || n < 2) return `<div class="bar">${`<i style="width:${p.pct}%"></i>`}</div>`;
  return `<div class="kilos" aria-hidden="true">${Array.from({ length: n }, (_, i) => {
    const size = Math.min(1, p.total - i), fill = Math.min(1, Math.max(0, (p.done - i) / size));
    return `<span style="flex:${size}"><i style="width:${fill * 100}%"></i></span>`;
  }).join('')}</div>`;
}
const goalWord = () => (state.plan.type === 'lose' ? 'abgenommen' : 'zugenommen');
function weightCard() {
  const p = P.progress(state, today), last = P.lastWeight(state.weights, today);
  if (!p) return '';
  const due = !last || P.daysBetween(last.key, today) >= 7;
  return `<section class="panel stack" style="gap:10px"><div class="between"><div><h2 class="num">${kg(p.now)} kg</h2>
    <p class="small muted num">${p.hold ? (p.inRange ? 'Du hältst dein Gewicht' : `${signed(p.diff)} kg seit dem Start`) : p.done > 0 ? `${kg(p.done)} von ${kg(p.total)} kg ${goalWord()}` : `Ziel: ${kg(state.plan.targetKg)} kg`}</p></div>
    <button class="btn quiet" data-act="weigh">Wiegen</button></div>${p.hold ? '' : track(p)}
    ${due ? '<p class="small"><strong>Zeit zum Wiegen.</strong> <span class="muted">Dein letzter Eintrag ist eine Woche oder länger her.</span></p>' : ''}</section>`;
}

function viewEssen() {
  const entries = state.log[day] || [], yest = state.log[L.shiftKey(day, -1)] || [];
  const sum = L.sumEntries(entries), g = P.targetsFor(state, day) || state.goals;
  const first = state.profile?.first;
  return head(first ? `Hallo, ${esc(first)}` : 'Essen') + `
  <div class="daynav">${iconBtn('day', 'left', 'Vorheriger Tag', 'data-d="-1"')}
    <button class="day" data-act="today" title="Zu heute springen">${dayName(day)}</button>
    ${iconBtn('day', 'right', 'Nächster Tag', 'data-d="1"')}</div>
  <section class="panel hero">
    ${ring(sum.kcal, g?.kcal, 'brand', 208, 18, `<b class="num">${fmt(sum.kcal)}</b><span class="muted small">${g?.kcal ? `von ${fmt(g.kcal)} kcal` : 'kcal gegessen'}</span>${g?.kcal ? `<strong class="num">${rest(sum.kcal, g.kcal, 'kcal')}</strong>` : ''}`)}
    <div class="macros">${MACROS.map(([k, n]) => `<div>${ring(sum[k], g?.[k], k, 76, 8, `<strong class="num">${fmt(sum[k])}<small> g</small></strong>`)}
      <span class="small">${n}</span>${g?.[k] ? `<span class="small muted num">von ${fmt(g[k])} g</span><span class="small muted num">${rest(sum[k], g[k], 'g')}</span>` : ''}</div>`).join('')}</div>
    ${P.planReady(state) ? '' : '<button class="btn wide" data-act="setup">Profil und Ziel einrichten</button>'}
  </section>` + (day === today ? weightCard() : '') + MEALS.map((name, i) => {
    const list = entries.filter((e) => e.meal === i);
    const canCopy = !list.length && yest.some((e) => e.meal === i);
    return `<section class="panel meal"><div class="head"><h2>${name}</h2>
      ${list.length ? `<span class="muted num">${fmt(L.sumEntries(list).kcal)} kcal</span>` : ''}
      ${iconBtn('addFood', 'plus', `Zu ${name} hinzufügen`, `data-meal="${i}"`)}</div>
      ${canCopy ? `<button class="btn text" data-act="copyMeal" data-meal="${i}">Vom Vortag übernehmen</button>` : ''}
      <ul class="list">${list.map((e) => `<li><button class="entry" data-act="editEntry" data-id="${esc(e.id)}">
        <span>${esc(e.food.name)}<small class="num">${esc(L.amountText(e))}</small></span>
        <span class="num">${fmt(L.nutritionFor(e.food, e.amount).kcal)} kcal</span></button></li>`).join('')}</ul></section>`;
  }).join('');
}

function shopRow(x) {
  const q = L.formatQty(x);
  return `<li><button class="check ${x.done ? 'on' : ''}" role="checkbox" aria-checked="${x.done}" data-act="toggleShop" data-id="${esc(x.id)}">
    <span class="box" style="flex:none">${ic('check')}</span><span>${esc(x.name)}</span>${q ? `<span class="muted num" style="flex:none">${esc(q)}</span>` : ''}</button>
    ${iconBtn('delShop', 'x', `${x.name} löschen`, `data-id="${esc(x.id)}"`)}</li>`;
}
function viewEinkauf() {
  const open = state.shopping.filter((x) => !x.done), done = state.shopping.filter((x) => x.done);
  return head('Einkauf') + `
  <form class="addbar" data-form="shop"><input name="text" aria-label="Artikel" placeholder="z. B. 500 g Hähnchen" autocomplete="off" enterkeyhint="done">
    <button class="btn" aria-label="Hinzufügen">${ic('plus')}</button></form>` +
  (state.shopping.length ? '' : '<div class="empty"><h2>Deine Liste ist leer</h2><p>Gib oben ein, was du brauchst. Mengen wie „1,5 kg“ oder „2 Dosen“ werden erkannt und gleiche Artikel zusammengezählt.</p></div>') +
  L.AISLES.map((a) => {
    const items = open.filter((x) => x.aisle === a);
    return items.length ? `<h2 class="aisle">${a}</h2><ul class="list shop">${items.map(shopRow).join('')}</ul>` : '';
  }).join('') +
  (done.length ? `<div class="between" style="margin-top:22px"><h2 class="aisle" style="margin:0 4px">Im Korb (${done.length})</h2><button class="btn text" data-act="clearDone">Entfernen</button></div><ul class="list shop">${done.map(shopRow).join('')}</ul>` : '');
}

const setText = (s) => (s.kg ? `${fmt(s.kg, 2)} kg × ${s.reps}` : `${s.reps} Wdh.`);
function viewTraining() {
  const a = state.active;
  if (a) {
    return head('Training') + `<p class="muted" style="margin:-8px 0 16px">Gestartet um ${new Date(a.start).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr</p>` +
    a.exercises.map((ex, i) => {
      const last = L.lastSets(state.workouts, ex.name);
      return `<section class="panel ex"><div class="between"><h2>${esc(ex.name)}</h2>${iconBtn('delEx', 'x', `${ex.name} entfernen`, `data-i="${i}"`)}</div>
      ${last ? `<p class="small muted num" style="margin-bottom:10px">Letztes Mal: ${last.map(setText).join(', ')}</p>` : ''}
      <div class="sets"><span class="lab">Satz</span><span class="lab">kg</span><span class="lab">Wdh.</span><span></span><span></span>
      ${ex.sets.map((s, j) => {
        const ref = last?.[Math.min(j, last.length - 1)];
        const d = `data-i="${i}" data-j="${j}"`;
        return `<span class="lab num">${j + 1}</span>
        <input inputmode="decimal" data-set="kg" ${d} aria-label="Gewicht Satz ${j + 1}" value="${s.kg === null ? '' : fmt(s.kg, 2).replace('.', '')}" placeholder="${ref?.kg ? fmt(ref.kg, 2) : '–'}">
        <input inputmode="numeric" data-set="reps" ${d} aria-label="Wiederholungen Satz ${j + 1}" value="${s.reps ?? ''}" placeholder="${ref?.reps ?? '–'}">
        <button class="tick ${s.done ? 'on' : ''}" aria-pressed="${s.done}" data-act="tick" ${d} aria-label="Satz ${j + 1} erledigt">${ic('check')}</button>
        ${iconBtn('delSet', 'x', `Satz ${j + 1} löschen`, d)}`;
      }).join('')}</div><button class="btn text" data-act="addSet" data-i="${i}">Satz hinzufügen</button></section>`;
    }).join('') + `<div class="stack"><button class="btn quiet wide" data-act="pickEx">${ic('plus')}Übung hinzufügen</button>
      <button class="btn wide" data-act="finish">Training beenden</button><button class="btn danger wide" data-act="discard">Verwerfen</button></div>`;
  }
  const hist = [...state.workouts].sort((x, y) => y.start - x.start);
  return head('Training') + '<button class="btn wide" data-act="start" style="margin-bottom:20px">Training starten</button>' +
  (hist.length ? hist.map((w) => `<section class="panel"><div class="between" style="margin:-8px -10px 4px 0"><div><h2>${dayName(L.dateKey(new Date(w.start)))}</h2></div>
    ${iconBtn('delWorkout', 'x', 'Training löschen', `data-id="${esc(w.id)}"`)}</div>
    <p class="small muted num" style="margin-bottom:10px">${w.end ? `${Math.max(1, Math.round((w.end - w.start) / 60000))} Min. · ` : ''}${fmt(L.volume(w))} kg bewegt</p>
    ${w.exercises.map((e) => `<p><strong>${esc(e.name)}</strong> <span class="muted num">${e.sets.map(setText).join(', ')}</span></p>`).join('')}
    <button class="btn text" data-act="repeat" data-id="${esc(w.id)}" style="margin:4px 0 -10px -8px" ${state.active ? 'disabled' : ''}>Nochmal trainieren</button></section>`).join('')
  : '<div class="empty"><h2>Noch kein Training</h2><p>Trage Übungen, Gewicht und Wiederholungen ein. Beim nächsten Mal siehst du, was du zuletzt geschafft hast.</p></div>');
}

const signed = (v) => `${v > 0.04 ? '+' : v < -0.04 ? '−' : '±'}${kg(Math.abs(v))}`;
const dateText = (k) => L.parseKey(k).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
const kg = (v) => v.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function weightPoints() {
  const from = range ? L.shiftKey(today, -range) : '';
  return Object.entries(state.weights).filter(([k]) => k >= from && k <= today).sort(([a], [b]) => (a < b ? -1 : 1));
}
let chart = null;
function weightChart() {
  const pts = weightPoints();
  chart = null;
  if (pts.length < 2) return '<p class="muted" style="padding:24px 0;text-align:center">Ab zwei Einträgen in diesem Zeitraum siehst du hier deinen Verlauf.</p>';
  const W = 340, H = 190, l = 36, r = 12, t = 34, b = 24;
  const ys = pts.map(([, v]) => v), lo = Math.min(...ys), hi = Math.max(...ys);
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100].find((s) => Math.ceil(hi / s) - Math.floor(lo / s) <= 4) || 200;
  let y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
  if (y0 === y1) { y0 -= step; y1 += step; }
  const x0 = +L.parseKey(pts[0][0]), x1 = +L.parseKey(pts.at(-1)[0]);
  const X = (k) => l + ((L.parseKey(k) - x0) / (x1 - x0)) * (W - l - r), Y = (v) => t + ((y1 - v) / (y1 - y0)) * (H - t - b);
  chart = { W, pts: pts.map(([k, v]) => ({ k, v, x: X(k), y: Y(v) })) };
  const ticks = [];
  for (let v = y0; v <= y1 + 1e-9; v += step) ticks.push(v);
  const short = (k) => L.parseKey(k).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  const end = chart.pts.at(-1);
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gewichtsverlauf von ${kg(pts[0][1])} auf ${kg(end.v)} Kilogramm">
    ${ticks.map((v) => `<line class="grid" x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${fmt(v, 1)}</text>`).join('')}
    <text x="${l}" y="${H - 4}">${short(pts[0][0])}</text><text x="${W - r}" y="${H - 4}" text-anchor="end">${short(end.k)}</text>
    <line class="cross" y1="${t}" y2="${H - b}" visibility="hidden"/>
    <polyline class="ln" points="${chart.pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}"/>
    <circle class="pt" r="5" cx="${end.x}" cy="${end.y}"/></svg><div class="tip num" hidden></div></div>`;
}
function viewGewicht() {
  const all = Object.entries(state.weights).sort(([a], [b]) => (a < b ? 1 : -1));
  const avg = L.weekAverage(state.weights, today), pts = weightPoints();
  const diff = pts.length > 1 ? pts.at(-1)[1] - pts[0][1] : null;
  const pr = P.progress(state, today), t = P.targetsFor(state, today);
  return head('Gewicht') + '<button class="btn wide" data-act="weigh" style="margin-bottom:16px">Gewicht eintragen</button>' +
  (pr && !pr.hold ? `<section class="panel stack" style="gap:12px"><div><strong class="big num">${pr.done > 0 ? `${kg(pr.done)} kg` : `${kg(pr.total)} kg`}</strong>
      <span class="muted">${pr.done > 0 ? goalWord() : 'liegen vor dir'}</span></div>${track(pr)}
    <div class="between small num" style="margin:0"><span><span class="muted">Start</span> ${kg(state.plan.startKg)} kg</span><span><span class="muted">Ziel</span> ${kg(state.plan.targetKg)} kg</span></div>
    ${t ? `<p class="small muted">${t.reached ? 'Ziel erreicht! Dein Tagesziel hält jetzt dein Gewicht.' : t.eta ? `Voraussichtlich am ${dateText(t.eta)}${t.late > 7 ? `, ${t.late} Tage später als geplant. Deine Kalorien bleiben trotzdem im gesunden Bereich.` : ''}` : ''}</p>` : ''}</section>`
  : P.planReady(state) ? '' : '<button class="btn quiet wide" data-act="setup" style="margin-bottom:16px">Zielgewicht festlegen</button>') +
  (all.length ? `<section class="panel"><div class="seg">${[[30, '30 Tage'], [90, '90 Tage'], [0, 'Alles']].map(([v, n]) => `<button data-act="range" data-v="${v}" aria-pressed="${range === v}">${n}</button>`).join('')}</div>
    <div class="stats num" style="margin-bottom:12px"><div><span class="small muted">Zuletzt</span><strong>${kg(all[0][1])} kg</strong></div>
      <div><span class="small muted">Ø 7 Tage</span><strong>${avg === null ? '–' : `${kg(avg)} kg`}</strong></div>
      <div><span class="small muted">Veränderung</span><strong>${diff === null ? '–' : `${signed(diff)} kg`}</strong></div></div>
    ${weightChart()}</section>
    <h2 class="aisle">Einträge</h2><ul class="list shop">${all.map(([k, v]) => `<li><span class="check"><span>${dayName(k)}</span><span class="num" style="flex:none">${kg(v)} kg</span></span>${iconBtn('delWeight', 'x', 'Eintrag löschen', `data-k="${k}"`)}</li>`).join('')}</ul>`
  : '<div class="empty"><h2>Noch kein Gewicht</h2><p>Am besten vergleichbar ist es morgens vor dem Frühstück. Schwankungen von Tag zu Tag sind normal, der Schnitt über 7 Tage sagt mehr.</p></div>');
}

const VIEWS = { essen: viewEssen, einkauf: viewEinkauf, training: viewTraining, gewicht: viewGewicht };
function render() {
  view.innerHTML = VIEWS[tab]();
  $('#tabs').innerHTML = Object.keys(VIEWS).map((t) => `<button data-act="tab" data-t="${t}" ${t === tab ? 'aria-current="page"' : ''}>${ic(t)}${t[0].toUpperCase() + t.slice(1)}</button>`).join('');
}

/* ---------- Blätter ---------- */
function openSheet(title, body, tall) {
  stopScan();
  sheet.innerHTML = `<div class="sheet ${tall ? 'tall' : ''}"><div class="between"><h2>${esc(title)}</h2>${iconBtn('close', 'x', 'Schließen')}</div>${body}</div>`;
  sheet.scrollTop = 0;
  if (!sheet.open) sheet.showModal();
}
const closeSheet = () => sheet.close();
sheet.addEventListener('close', () => { stopScan(); document.body.append(toastEl); });

// Treffer: { food } oder, wenn schon einmal gegessen, zusätzlich { amount, piece } vom letzten Mal.
const brandsButton = (q) => `<button class="btn quiet wide" data-act="source" data-brands="1" style="margin-bottom:12px">„${esc(q)}“ bei Markenprodukten suchen</button>`;
function foodResults(q) {
  const all = new Map([...FOODS, ...state.customFoods].map((f) => [f.name, f])); // eigene überschreiben gleichnamige
  const { often, recent, used } = L.suggestions(state.log, pick.meal, day);
  const again = (e) => ({ food: all.get(e.food.name) || e.food, amount: e.amount, piece: e.piece });
  const plain = (list) => list.map((food) => ({ food }));
  const own = plain(state.customFoods), basic = plain(FOODS.filter((f) => all.get(f.name) === f));
  const found = q && searchFoods([used.map(again), own, basic, plain(blsFoods())], q);
  const groups = q
    ? [[found.near ? `Nichts zu „${esc(q)}“, aber Ähnliches` : '', found]]
    : [[`Häufig: ${MEALS[pick.meal]}`, often.map(again)], ['Zuletzt verwendet', recent.map(again)], [used.length ? 'Grundnahrungsmittel' : '', [...own, ...basic]]];
  pick.hits = groups.flatMap(([, h]) => h);
  if (!pick.hits.length) {
    const wait = !blsFoods().length && (blsFailed ? 'Die große Datenbank lässt sich gerade nicht laden. Prüfe dein Internet.' : 'Die große Datenbank wird geladen …');
    return `<p class="muted" style="padding:16px 4px" role="status">${wait || `Nichts gefunden für „${esc(q)}“. Vielleicht ist es ein Markenprodukt?`}</p>${wait ? '' : brandsButton(q)}`;
  }
  let i = -1;
  return groups.filter(([, h]) => h.length).map(([title, hits]) => `${title ? `<h3 class="aisle">${title}</h3>` : ''}<ul class="list results">${hits.map((h) => {
    i++;
    const { food } = h;
    return h.amount ? `<li><button class="entry" data-act="chooseFood" data-i="${i}"><span>${esc(food.name)}<small class="num">${esc(L.amountText(h))}</small></span>
      <span class="num muted small">${fmt(L.nutritionFor(food, h.amount).kcal)} kcal</span></button>${iconBtn('quickAdd', 'plus', `${food.name}, ${L.amountText(h)}, direkt hinzufügen`, `data-i="${i}"`)}</li>`
      : `<li><button class="entry" data-act="chooseFood" data-i="${i}"><span>${esc(food.name)}<small class="num">${fmt(food.p, 1)} g Eiweiß</small></span>
      <span class="num muted small">${fmt(food.kcal)} kcal / 100 ${food.unit}</span></button></li>`;
  }).join('')}</ul>`).join('') + (found?.near ? brandsButton(q) : '');
}
const SOURCE = `<details class="small muted source"><summary>Woher stammen die Nährwerte?</summary><p>Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 – Deutsche Nährstoffdatenbank. Karlsruhe. <a href="https://doi.org/10.25826/Data20251217-134202-0" target="_blank" rel="noopener noreferrer">DOI: 10.25826/Data20251217-134202-0</a>, Lizenz <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. Gekürzt und gerundet. Stückgewichte und die Grundnahrungsmittel sind Durchschnittswerte.</p></details>`;
let blsFailed = false;
function searchSheet(q = '') {
  pick.brands = false;
  openSheet(MEALS[pick.meal], `<div class="searchbar"><input type="search" id="q" aria-label="Lebensmittel suchen" placeholder="Lebensmittel suchen" autocomplete="off" value="${esc(q)}">
      <button class="btn" data-act="scan">${ic('scan')}Scannen</button></div>
    <div class="tabs"><button data-act="source" aria-pressed="true">Lebensmittel</button><button data-act="source" data-brands="1" aria-pressed="false">Markenprodukte</button></div>
    <div id="res">${foodResults(q)}</div><button class="btn quiet wide" data-act="newFood">${ic('plus')}Eigenes Lebensmittel</button>${SOURCE}`, true);
  // Gibt es Vorschläge, soll die Tastatur sie nicht verdecken.
  if (!pick.hits[0]?.amount) $('#q').focus();
  if (!blsFoods().length) loadBls().then(() => { blsFailed = false; }, () => { blsFailed = true; }).then(() => { if ($('#q') && !pick.brands) showResults(); });
}
function showResults() {
  const q = $('#q').value.trim();
  clearTimeout(brandTimer);
  if (!pick.brands) { $('#res').innerHTML = foodResults(q); return; }
  brandSearch++;
  if (q.length < 2) { $('#res').innerHTML = '<p class="muted" style="padding:16px 4px">Gib einen Namen oder eine Marke ein, zum Beispiel „Skyr“. Dein Suchwort wird dafür an Open Food Facts geschickt, sonst nichts.</p>'; return; }
  const known = brandCache.get(q.toLowerCase());
  if (known) { $('#res').innerHTML = brandResults(known, q); return; }
  $('#res').innerHTML = '<p class="muted" style="padding:16px 4px" role="status">Markenprodukte werden gesucht …</p>';
  brandTimer = setTimeout(() => findBrands(q), 700); // erst suchen, wenn das Tippen pausiert
}
let brandTimer, brandSearch = 0;
const brandCache = new Map();
async function findBrands(q) {
  const mine = ++brandSearch;
  let html;
  try {
    const hits = await searchOnline(q, respell(q, [...FOODS, ...blsFoods()]));
    brandCache.set(q.toLowerCase(), hits);
    html = brandResults(hits, q);
  } catch { html = `<p class="muted" style="padding:16px 4px" role="status">Open Food Facts ist gerade nicht erreichbar. Warte kurz oder prüfe dein Internet.</p><button class="btn quiet wide" data-act="source" data-brands="1" style="margin-bottom:12px">Nochmal versuchen</button>`; }
  if (mine === brandSearch && pick?.brands && $('#res')) $('#res').innerHTML = html;
}
const brandResults = (hits, q) => (hits.length ? `<ul class="list results">${hits.map((h) => `<li><button class="entry" data-act="brandFood" data-code="${esc(h.code)}"><span>${esc(h.name)}${h.brand ? `<small>${esc(h.brand)}</small>` : ''}</span>
      <span class="num muted small">${h.kcal === null ? '' : `${fmt(h.kcal)} kcal / 100`}</span></button></li>`).join('')}</ul><p class="small muted" style="margin:0 4px 12px">Quelle: Open Food Facts, ohne Gewähr</p>`
  : `<p class="muted" style="padding:16px 4px" role="status">Keine Markenprodukte gefunden für „${esc(q)}“. Versuche ein einzelnes Wort oder scanne den Barcode.</p>`);
function facts(food, amount) {
  const n = L.nutritionFor(food, amount > 0 ? amount : 0);
  return `<div><span class="small muted">kcal</span><strong>${fmt(n.kcal)}</strong></div>` + [['p', 'Eiweiß'], ['c', 'Kohlenh.'], ['f', 'Fett']].map(([k, t]) => `<div><span class="small muted"><i class="dot" style="--col:var(--${k})"></i>${t}</span><strong>${fmt(n[k], 1)} g</strong></div>`).join('');
}
// Menge als Gramm oder Stück; beides bleibt gekoppelt. pick.piece ist leer, sobald Gramm getippt werden.
/* Drehrad: ganze Zahl, Bruchteil, Maß. Bei „Gramm“ nur die Zahl in 5er-Schritten. */
const ROW = 40, WHOLE = ['–', ...Array.from({ length: 30 }, (_, i) => i + 1)], GRAMS = ['–', ...Array.from({ length: 200 }, (_, i) => (i + 1) * 5)];
const PARTS = [[0, '-'], ...L.FRACTIONS];
const measureText = (m, unit) => `${m.one[0].toUpperCase()}${m.one.slice(1)}${m.size ? `, ${m.size === 'mittel' ? 'mittelgroß' : m.size}` : ''} (${fmt(m.g, 1)} ${unit})`;
const unitName = () => (pick.food.unit === 'ml' ? 'Milliliter' : 'Gramm');
const unitTexts = () => [...pick.measures.map((m) => measureText(m, pick.food.unit)), unitName()];
const unitIndex = () => { const p = pick.piece, i = p ? pick.measures.findIndex((m) => m.one === p.one && m.size === p.size) : -1; return i < 0 ? pick.measures.length : i; };
const wheel = (col, label, items) => `<div class="wheel" data-col="${col}" tabindex="0" role="spinbutton" aria-label="${label}">${items.map((t, i) => `<div data-act="wheelTo" data-i="${i}"><span>${esc(t)}</span></div>`).join('')}</div>`;
const wheels = () => `${wheel('whole', 'Anzahl', pick.piece ? WHOLE : GRAMS)}${pick.piece ? wheel('part', 'Bruchteil', PARTS.map(([, t]) => t)) : ''}${wheel('unit', 'Maß', unitTexts())}`;
const wheelEl = (col) => $(`.wheel[data-col=${col}]`, sheet);
const countText = () => (pick.piece ? fracText0(pick.piece.n) : inputNum(pick.amount));
const fracText0 = (n) => (n > 0 ? L.fracText(n) : '0');
// Rundung wie auf einer Trommel: weiter entfernte Zeilen kippen nach hinten
function bend(el) {
  const at = el.scrollTop / ROW, mid = Math.round(at);
  for (let i = Math.max(0, mid - 4); i <= Math.min(el.children.length - 1, mid + 4); i++) {
    const d = i - at, a = Math.min(Math.abs(d), 3);
    el.children[i].firstChild.style.cssText = `transform:perspective(320px) translateY(${(-d * a * 3).toFixed(1)}px) rotateX(${(-d * 24).toFixed(1)}deg);opacity:${Math.max(0, 1 - a * 0.34).toFixed(2)}`;
  }
}
function turn(col, i, smooth) {
  const el = wheelEl(col);
  if (!el) return;
  if (!smooth) el.dataset.at = i; // selbst gesetzt: kein Dreh des Nutzers
  el.scrollTo({ top: i * ROW, behavior: smooth && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'instant' });
  label(el, i); bend(el);
}
const label = (el, i) => { el.setAttribute('aria-valuenow', i); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', el.children.length - 1); el.setAttribute('aria-valuetext', el.children[i].textContent.replace(/^[–-]$/, 'keine')); };
// Stellt die Räder auf den gewählten Wert; krumme Werte (118 g) bleiben erhalten, das Rad zeigt den nächsten.
function alignWheels() {
  const n = pick.piece ? pick.piece.n : pick.amount;
  if (pick.piece) {
    const whole = Math.floor(n + 0.005), part = PARTS.findIndex(([v]) => Math.abs(v - (n - whole)) < 0.005);
    turn('whole', Math.min(WHOLE.length - 1, whole)); turn('part', Math.max(0, part));
  } else turn('whole', Math.min(GRAMS.length - 1, Math.round(n / 5)));
  turn('unit', unitIndex());
}
function showAmount(keepField) {
  if (!keepField) $('[name=amount]', sheet).value = countText();
  $('#unit').textContent = unitTexts()[unitIndex()];
  $('#facts').innerHTML = facts(pick.food, pick.amount);
  $('#addBtn').disabled = !(pick.amount > 0);
}
function setCount(n) {
  if (pick.piece) { pick.piece = { ...pick.piece, n }; pick.amount = L.pieceGrams(pick.piece); } else pick.amount = n;
}
function setUnit(i) {
  const m = pick.measures[i], grams = pick.amount;
  const was = !!pick.piece;
  if (m) {
    // Von Gramm auf Stück: passt die Menge genau, übernehmen, sonst mit 1 anfangen.
    const n = was ? pick.piece.n : grams / m.g, exact = PARTS.some(([v]) => Math.abs(n - Math.floor(n + 0.005) - v) < 0.005);
    pick.piece = { ...m, n: 0 }; setCount(was || (n > 0 && n <= 30 && exact) ? n : 1);
  } else { pick.piece = undefined; pick.amount = Math.round(grams); }
  if (was !== !!m) { $('#wheels').innerHTML = wheels(); alignWheels(); }
  showAmount();
}
function wheelMoved(el) {
  const i = Math.max(0, Math.min(el.children.length - 1, Math.round(el.scrollTop / ROW)));
  if (+el.dataset.at === i) return;
  el.dataset.at = i; label(el, i);
  if (el.dataset.col === 'unit') return setUnit(i);
  const at = (c) => +(wheelEl(c)?.dataset.at || 0);
  setCount(pick.piece ? at('whole') + PARTS[at('part')][0] : at('whole') * 5);
  showAmount();
}
const settle = {};
sheet.addEventListener('scroll', (e) => {
  const el = e.target;
  if (!el.classList?.contains('wheel')) return;
  bend(el);
  const { col } = el.dataset;
  clearTimeout(settle[col]);
  if (col !== 'unit') wheelMoved(el);
  else settle[col] = setTimeout(() => el.isConnected && wheelMoved(el), 120); // Maß erst übernehmen, wenn das Rad steht
}, true);
sheet.addEventListener('keydown', (e) => {
  const el = e.target;
  if (!el.classList?.contains('wheel') || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  const last = el.children.length - 1, i = { ArrowUp: +el.dataset.at - 1, ArrowDown: +el.dataset.at + 1, Home: 0, End: last }[e.key];
  const { col } = el.dataset;
  el.scrollTo({ top: Math.max(0, Math.min(last, i)) * ROW, behavior: 'instant' });
  wheelMoved(el); wheelEl(col).focus();
});
// „1½“, „½“ oder „1,5“; 0,33 meint ein Drittel
const parseCount = (t) => {
  const m = t.trim().match(/^(\d*)\s*([⅛¼⅓½⅔¾])$/);
  if (m) return +m[1] + L.FRACTIONS.find(([, x]) => x === m[2])[0];
  const v = L.num(t), whole = Math.floor(v), near = pick.piece && L.FRACTIONS.find(([x]) => Math.abs(v - whole - x) < 0.006);
  return near ? whole + near[0] : v;
};
const inputNum = (v) => fmt(v, 1).replace('.', '');
function amountSheet() {
  const { food, id } = pick;
  pick.measures = measuresOf(food);
  const own = pick.piece; // früher gespeichertes Maß, das es so nicht mehr gibt, weiter anbieten
  if (own && !pick.measures.some((m) => m.one === own.one && m.size === own.size && m.g === own.g)) {
    pick.measures = [own, ...pick.measures.filter((m) => m.one !== own.one || m.size !== own.size)].map(({ n, ...m }) => m);
  }
  if (!pick.amount) { pick.piece = { ...defaultMeasure(pick.measures), n: 1 }; pick.amount = L.pieceGrams(pick.piece); }
  const mine = state.customFoods.some((x) => x.name === food.name);
  openSheet(food.name, `<form class="stack" data-form="amount"><div class="panel facts num" id="facts" style="margin:0"></div>
    ${pick.note ? `<p class="note">${esc(pick.note)}</p>` : ''}
    <div class="pill"><input name="amount" inputmode="decimal" aria-label="Anzahl oder Menge" autocomplete="off"><button type="button" data-act="toUnit"><span id="unit"></span>${ic('down')}</button></div>
    <button class="btn wide" id="addBtn">${id ? 'Speichern' : 'Hinzufügen'}</button>
    <div class="wheels" id="wheels">${wheels()}</div>
    ${food.code || mine ? `<div class="between small" style="margin:0"><span class="muted">${food.off ? '<a href="https://de.openfoodfacts.org/produkt/' + esc(food.code) + '" target="_blank" rel="noopener noreferrer">Open Food Facts</a>, ohne Gewähr' : 'Dein eigenes Lebensmittel'}</span><button type="button" class="btn text" data-act="editFood">Werte ändern</button></div>` : ''}
    <button type="button" class="btn quiet wide" data-act="foodToShop">Auf die Einkaufsliste</button>
    ${id ? '<button type="button" class="btn danger wide" data-act="delEntry">Eintrag löschen</button>' : ''}</form>`);
  showAmount(); alignWheels();
}
// draft: vorausgefüllte Werte, z. B. aus einem Scan. note: Hinweis, warum das Formular erscheint.
function newFoodSheet(draft = {}, note = '') {
  pick.draft = draft;
  const val = (v) => (v === undefined || v === null ? '' : fmt(v, 1).replace('.', ''));
  const f = (n, l, req) => `<label>${l}<input name="${n}" inputmode="decimal" autocomplete="off" value="${val(draft[n])}" ${req ? 'required' : 'placeholder="0"'}></label>`;
  openSheet(draft.edit ? 'Werte ändern' : 'Eigenes Lebensmittel', `<form class="stack" data-form="newFood">${note ? `<p class="note">${esc(note)}</p>` : ''}
    <label>Name<input name="name" required maxlength="80" autocomplete="off" value="${esc(draft.name || '')}"></label>
    <div class="row2"><label>Angaben je<select name="unit"><option value="g">100 g</option><option value="ml" ${draft.unit === 'ml' ? 'selected' : ''}>100 ml</option></select></label>${f('kcal', 'Kalorien (kcal)', true)}</div>
    <div class="row2">${f('p', 'Eiweiß (g)')}${f('c', 'Kohlenh. (g)')}${f('f', 'Fett (g)')}</div>
    <label>Ein Stück oder eine Portion wiegt (g oder ml)<input name="portion" inputmode="decimal" placeholder="100" autocomplete="off" value="${val(draft.portion)}"></label>
    ${draft.code ? `<p class="small muted num">Barcode ${esc(draft.code)} wird gespeichert. Beim nächsten Scan erkennt die App das Produkt sofort.</p>` : ''}
    <p class="err" hidden></p><button class="btn wide">${draft.edit ? 'Speichern' : 'Anlegen'}</button></form>`);
  if (!note) $('input', sheet).focus();
}

/* Scanner */
let camera = null;
function stopScan() { camera?.stop(); camera = null; }
function scanSheet() {
  openSheet('Barcode scannen', `<div class="stack"><div class="cam" id="cam"><video playsinline muted autoplay aria-label="Kamerabild"></video><i></i></div>
    <p id="camMsg" role="status" class="center">Kamera wird gestartet …</p>
    <button class="btn quiet wide" data-act="torch" id="torch" aria-pressed="false" hidden>Licht einschalten</button>
    <form data-form="code"><label>Oder Nummer unter dem Barcode eintippen<span class="searchbar" style="margin:6px 0 0"><input name="code" inputmode="numeric" autocomplete="off" maxlength="20" style="margin:0"><button class="btn">Suchen</button></span></label><p class="err" hidden></p></form>
    <button class="btn text" data-act="photo">Foto vom Barcode auswählen</button><input type="file" id="photo" accept="image/*" hidden>
    <p class="small muted">Zum Nachschlagen wird nur die Nummer an Open Food Facts geschickt, nichts über dich.</p></div>`);
  beginScan();
}
function beginScan() {
  const box = $('#cam'), msg = $('#camMsg');
  stopScan();
  box.hidden = false;
  msg.textContent = 'Kamera wird gestartet …';
  camera = startCamera($('video', box), {
    onReady: (torch) => { msg.textContent = 'Halte den Barcode in den Rahmen.'; $('#torch').hidden = !torch; },
    onCode: (code) => { navigator.vibrate?.(60); findProduct(code); },
    onError: (e) => { box.hidden = true; $('#torch').hidden = true; msg.textContent = cameraError(e); },
  });
}
let search = 0; // nur die neueste Suche darf noch etwas anzeigen
async function findProduct(code) {
  const show = (found) => { Object.assign(pick, { amount: undefined, piece: undefined, note: '' }, found); amountSheet(); };
  const known = state.customFoods.find((f) => f.code === code);
  if (known) { // wie beim letzten Mal
    const last = L.suggestions(state.log, pick.meal, day).used.find((e) => e.food.name === known.name);
    return show({ food: known, ...(last && { amount: last.amount, piece: last.piece }) });
  }
  const mine = ++search;
  openSheet('Produkt wird gesucht', `<p class="center num muted" role="status" style="padding:24px 0">${esc(code)}</p>`);
  const live = () => mine === search && sheet.open && !!$('[data-search]', sheet); // Blatt noch offen und nichts anderes geöffnet
  $('p', sheet).dataset.search = '1';
  let r;
  try { r = await lookup(code); } catch {
    if (!live()) return;
    pick.code = code;
    return openSheet('Keine Verbindung', `<p style="margin-bottom:20px">Open Food Facts ist gerade nicht erreichbar. Prüfe dein Internet und versuche es noch einmal.</p>
      <div class="stack"><button class="btn wide" data-act="retryCode">Nochmal versuchen</button><button class="btn quiet wide" data-act="ownCode">Selbst anlegen</button></div>`);
  }
  if (!live()) return;
  if (!r) return newFoodSheet({ code }, isStoreCode(code) ? 'Diese Nummer vergibt der Laden selbst, zum Beispiel für abgewogene Ware. Lege das Produkt einmal selbst an.' : 'Dieses Produkt steht nicht in der Datenbank. Übertrage die Werte einmal von der Packung.');
  const { food } = r;
  if (!r.complete) {
    const n = (k) => food[k] || undefined; // fehlende Werte leer lassen statt 0 zu behaupten
    return newFoodSheet({ ...food, off: undefined, kcal: n('kcal'), p: n('p'), c: n('c'), f: n('f') }, 'In der Datenbank fehlen Angaben zu diesem Produkt. Ergänze sie von der Packung.');
  }
  // Gleicher Name, anderes Produkt: unterscheidbar machen, sonst würde eins das andere ersetzen.
  if ([...FOODS, ...state.customFoods].some((f) => f.name === food.name)) food.name = `${food.name.slice(0, 66)} ${food.pack ? `${fmt(food.pack, 1)} ${food.unit}` : code.slice(-4)}`;
  show({ food, note: r.doubt === null ? '' : `Bitte prüfen: Die Makros ergeben rund ${fmt(r.doubt)} kcal je 100 ${food.unit}, angegeben sind ${fmt(food.kcal)}.` });
}

function exResults(q) {
  const all = [...new Set([...state.customExercises, ...EXERCISES])];
  const ql = q.trim().toLowerCase(), hits = all.filter((n) => n.toLowerCase().includes(ql));
  const exact = all.some((n) => n.toLowerCase() === ql);
  return (ql && !exact ? `<li><button class="entry" data-act="chooseEx" data-new="1" data-n="${esc(q.trim())}"><span><strong>„${esc(q.trim())}“ neu anlegen</strong></span></button></li>` : '') +
    hits.map((n) => `<li><button class="entry" data-act="chooseEx" data-n="${esc(n)}"><span>${esc(n)}</span></button></li>`).join('');
}
const row = (act, title, text) => `<li><button class="entry" data-act="${act}"><span>${title}<small>${text}</small></span><span class="muted">${ic('right')}</span></button></li>`;
const TYPES = { lose: 'Abnehmen', hold: 'Gewicht halten', gain: 'Zunehmen' };
function settingsSheet() {
  const { profile: p, activity: a, plan: g } = state, t = P.targetsFor(state, today);
  openSheet('Profil, Ziel und Daten', `<ul class="list results">
    ${row('profile', 'Profil', p ? `${esc([p.first, p.last].filter(Boolean).join(' ') || 'Ohne Namen')}, ${P.ageAt(p.birth, today)} Jahre, ${fmt(p.height)} cm` : 'Noch nicht ausgefüllt')}
    ${row('activity', 'Alltag und Sport', a ? `${P.JOBS.find(([v]) => v === a.pal)?.[1] ?? 'Eigene Angabe'}, ${a.sessions ? `${fmt(a.sessions)}× Sport pro Woche` : 'kein Sport'}` : 'Noch nicht ausgefüllt')}
    ${row('plan', 'Ziel', g ? (g.type === 'hold' ? TYPES.hold : `${TYPES[g.type]} auf ${kg(g.targetKg)} kg bis ${dateText(g.targetDate)}`) : 'Noch nicht ausgefüllt')}
    ${t ? row('explain', 'So wird gerechnet', `${fmt(t.kcal)} kcal am Tag`) : ''}</ul>
    <h2 style="margin:28px 0 6px">Deine Daten</h2><p class="small muted" style="margin-bottom:12px">Alles liegt nur auf diesem Gerät, auch dein Profil. Wenn du die Browserdaten löschst, ist es weg. Sichere deshalb ab und zu eine Datei.</p>
    <div class="row2"><button class="btn quiet" data-act="export">Sichern</button><button class="btn quiet" data-act="import">Wiederherstellen</button></div>
    <input type="file" id="file" accept="application/json,.json" hidden>`);
}
// Führt durch alles, was noch fehlt, und endet beim Ergebnis.
function setupNext() {
  if (!state.profile) return profileSheet();
  if (!state.activity) return activitySheet();
  const e = P.energy(state, today, 70); // 70 kg nur, um Ausschlussgründe zu prüfen
  if (!e.ok) return openSheet('Keine Berechnung möglich', `<p style="margin-bottom:16px">${e.reason}</p><p class="muted" style="margin-bottom:20px">Essen, Einkauf, Training und Gewicht kannst du trotzdem eintragen.</p><button class="btn wide" data-act="close">Verstanden</button>`);
  if (!state.plan) return planSheet();
  explainSheet();
}
const field = (name, label, value = '', attrs = 'inputmode="decimal"') => `<label>${label}<input name="${name}" value="${esc(value ?? '')}" autocomplete="off" ${attrs}></label>`;
const radios = (name, opts, value, cls) => `<div class="${cls}" role="radiogroup">${opts.map(([v, t, sub]) => `<label><input type="radio" name="${name}" value="${v}" ${String(v) === String(value) ? 'checked' : ''}><span>${t}${sub ? `<small>${sub}</small>` : ''}</span></label>`).join('')}</div>`;
const de = (v) => (v ? fmt(v, 1).replace('.', '') : '');

function profileSheet() {
  const p = state.profile || {};
  openSheet('Profil', `<form class="stack" data-form="profile"><div class="row2">${field('first', 'Vorname (optional)', p.first, 'maxlength="40"')}${field('last', 'Nachname (optional)', p.last, 'maxlength="40"')}</div>
    <fieldset><legend>Geschlecht</legend>${radios('sex', [['w', 'Weiblich'], ['m', 'Männlich'], ['d', 'Divers']], p.sex, 'pills')}</fieldset>
    <p class="small muted">Die Formel für den Ruheverbrauch unterscheidet nur Frauen und Männer. Bei „Divers“ nimmt die App den Mittelwert.</p>
    <div class="row2">${field('birth', 'Geburtsdatum', p.birth, `type="date" max="${today}" min="1920-01-01"`)}${field('height', 'Größe (cm)', de(p.height))}</div>
    <p class="err" hidden></p><button class="btn wide">${P.planReady(state) ? 'Speichern' : 'Weiter'}</button></form>`);
}
function activitySheet() {
  const a = state.activity || {};
  openSheet('Alltag und Sport', `<form class="stack" data-form="activity"><fieldset><legend>Wie sieht dein Alltag ohne Sport aus?</legend>${radios('pal', P.JOBS, a.pal, 'cards')}</fieldset>
    <div class="row2">${field('sessions', 'Sport pro Woche (Anzahl)', a.sessions ?? '', 'inputmode="numeric" placeholder="0"')}${field('minutes', 'Minuten pro Einheit', a.minutes || '', 'inputmode="numeric" placeholder="0"')}</div>
    <fieldset><legend>Wie anstrengend ist dein Sport meistens?</legend>${radios('met', P.SPORTS, a.met ?? 5, 'cards')}</fieldset>
    ${field('bodyFat', 'Körperfett in % (optional, nur wenn gemessen)', de(a.bodyFat))}
    ${state.profile.sex === 'm' ? '' : `<label class="tickbox"><input type="checkbox" name="pregnant" ${a.pregnant ? 'checked' : ''}> Ich bin schwanger oder stille</label>`}
    <p class="small muted">Dein Sport ist damit im Tagesziel schon enthalten. Du musst ihn nicht extra dazurechnen.</p>
    <p class="err" hidden></p><button class="btn wide">${P.planReady(state) ? 'Speichern' : 'Weiter'}</button></form>`);
}
function planSheet() {
  const g = state.plan || {}, last = P.lastWeight(state.weights, today);
  openSheet('Dein Ziel', `<form class="stack" data-form="plan">${radios('type', Object.entries(TYPES), g.type || 'lose', 'pills')}
    <div class="row2">${field('startKg', 'Startgewicht (kg)', de(g.startKg ?? last?.kg))}${field('startDate', 'Gewogen am', g.startDate ?? last?.key ?? today, `type="date" max="${today}"`)}</div>
    <div class="row2" id="target">${field('targetKg', 'Zielgewicht (kg)', de(g.targetKg))}${field('targetDate', 'Erreichen bis', g.targetDate ?? '', `type="date" min="${L.shiftKey(today, 1)}"`)}</div>
    <div id="verdict" aria-live="polite"></div><p class="err" hidden></p><button class="btn wide">Ziel speichern</button></form>`);
  planVerdict();
}
function readPlan(f) {
  const type = f.elements.type.value, hold = type === 'hold';
  return { type, startKg: L.num(f.startKg.value), startDate: f.startDate.value, targetKg: hold ? null : L.num(f.targetKg.value), targetDate: hold ? null : f.targetDate.value };
}
const okKg = (v) => v >= 30 && v <= 350;
const LEVEL = { green: ['check', 'Gutes Ziel'], yellow: ['warn', 'Anspruchsvoll'], red: ['x', 'Nicht empfohlen'], error: ['x', 'Passt noch nicht'] };
function planVerdict() {
  const f = $('[data-form=plan]'), box = $('#verdict'), g = readPlan(f);
  $('#target').hidden = g.type === 'hold';
  $('.err', f).hidden = true;
  box.innerHTML = '';
  if (!okKg(g.startKg) || !g.startDate || g.startDate > today || (g.type !== 'hold' && !okKg(g.targetKg))) return;
  const c = P.checkPlan(state, g, today);
  const offer = c.suggest && c.level !== 'green' ? `<button type="button" class="btn quiet wide" data-act="useDate" data-k="${c.suggest}">${c.level === 'none' ? 'Gesundes Datum einsetzen' : 'Stattdessen'}: ${dateText(c.suggest)}</button>` : '';
  if (c.level === 'none') { box.innerHTML = offer; return; }
  const [icon, title] = LEVEL[c.level];
  box.innerHTML = `<div class="verdict ${c.level}"><span class="badge">${ic(icon)}</span><div><strong>${title}</strong><p>${c.text}</p>
    ${c.rate ? `<p class="num muted small">${fmt(c.rate, 2)} kg pro Woche</p>` : ''}</div></div>${offer}`;
}
function explainSheet() {
  const t = P.targetsFor(state, today), e = t.energy, r = (v) => fmt(Math.round(v)), diff = t.kcal - Math.round(e.tdee);
  const line = (a, b, sub = '') => `<li><div class="entry"><span>${a}${sub ? `<small>${sub}</small>` : ''}</span><strong class="num">${b}</strong></div></li>`;
  const share = (k, f) => `${Math.round((t[k] * f * 100) / t.kcal)} %`;
  openSheet('Dein Tagesziel', `<div><strong class="big num">${fmt(t.kcal)} kcal</strong></div>
    <div class="split" aria-hidden="true">${[['p', 4], ['c', 4], ['f', 9]].map(([k, f]) => `<i style="flex:${t[k] * f};background:var(--${k})"></i>`).join('')}</div>
    <div class="macros num">${MACROS.map(([k, n]) => `<div><span class="small muted"><i class="dot" style="--col:var(--${k})"></i>${n}</span><strong>${fmt(t[k])} g</strong><span class="small muted">${share(k, k === 'f' ? 9 : 4)}</span></div>`).join('')}</div>
    <ul class="list results">
    ${line('Ruheverbrauch', `${r(e.bmr)} kcal`, state.activity.bodyFat ? 'nach Katch-McArdle, mit Körperfett' : 'nach Mifflin-St. Jeor')}
    ${line('Alltag', `+ ${r(e.bmr * (state.activity.pal - 1))} kcal`)}${e.sport ? line('Sport', `+ ${r(e.sport)} kcal`, 'auf die Woche verteilt') : ''}
    ${line('Gesamtverbrauch', `${r(e.tdee)} kcal`)}
    ${Math.abs(diff) > 5 ? line(diff < 0 ? 'Zum Abnehmen' : 'Zum Zunehmen', `${diff < 0 ? '−' : '+'} ${fmt(Math.abs(diff))} kcal`, `${fmt(t.rate, 2)} kg pro Woche`) : ''}</ul>
    <p class="small muted">Gerechnet mit ${kg(e.kg)} kg, dem Schnitt der 7 Tage bis zu deiner letzten Messung. ${t.capped ? `Für Eiweiß und Fett zählen ${kg(t.ref)} kg (BMI 30), weil sonst kaum Kohlenhydrate übrig blieben.` : ''} ${t.adjusted ? 'Fett oder Eiweiß sind etwas gesenkt, damit mindestens rund 50 g Kohlenhydrate bleiben.' : t.capped ? '' : 'Eiweiß 2 g und Fett 1 g je kg, der Rest sind Kohlenhydrate.'}</p>
    <p class="small muted" style="margin:8px 0 18px">Das ist eine Schätzung und ersetzt keine ärztliche Beratung, zum Beispiel bei Diabetes, Nierenerkrankungen oder einer Essstörung.</p>
    <button class="btn wide" data-act="close">Fertig</button>`);
}

/* Wiegen und Ergebnis */
function weighSheet() {
  openSheet('Gewicht eintragen', `<form class="stack" data-form="weight"><div class="amount"><input name="kg" inputmode="decimal" aria-label="Gewicht in kg" placeholder="${kg(P.lastWeight(state.weights, today)?.kg ?? 75)}" autocomplete="off"><span>kg</span></div>
    ${field('date', 'Gewogen am', today, `type="date" max="${today}"`)}
    <p class="err" hidden></p><button class="btn wide">Speichern</button></form>`);
  $('input', sheet).focus();
}
function saveWeight(value, key) {
  const before = { t: P.targetsFor(state, today), p: P.progress(state, today) };
  const prev = P.lastWeight(state.weights, L.shiftKey(key, -1));
  const best = state.plan && state.plan.type !== 'hold' // schon gefeierte Kilos nicht noch einmal feiern
    ? Math.max(0, ...Object.entries(state.weights).filter(([k]) => k >= state.plan.startDate).map(([, v]) => Math.floor((state.plan.type === 'lose' ? state.plan.startKg - v : v - state.plan.startKg) + 1e-9))) : 0;
  state.weights[key] = value;
  commit();
  const t = P.targetsFor(state, today), p = P.progress(state, today), latest = P.lastWeight(state.weights, today).key === key;
  if (!latest || (!prev && !t)) { closeSheet(); return toast('Gewicht gespeichert'); }
  const d = prev ? Math.round((value - prev.kg) * 10) / 10 : 0, want = p ? { lose: -1, gain: 1 }[state.plan.type] ?? 0 : 0;
  const good = want && d * want > 0, goal = p && !p.hold && p.done >= p.total, party = good && p && !p.hold && p.steps > best;
  const name = state.profile?.first ? `, ${esc(state.profile.first)}` : '';
  const title = goal && good ? `Ziel erreicht${name}!` : party ? `${p.steps}. Kilo geschafft${name}!` : good ? `Weiter so${name}!` : 'Gespeichert';
  const text = good ? (p && !p.hold && p.done > 0 ? `Insgesamt ${kg(p.done)} kg ${goalWord()}.` : 'Die Richtung stimmt.')
    : d === 0 ? 'Dein Gewicht ist gleich geblieben.' : 'Schwankungen von 1 bis 2 kg sind normal, zum Beispiel durch Wasser, Salz oder Verdauung. Der Verlauf über Wochen zählt.';
  const change = (a, b, u) => (a === b ? `${fmt(b)} ${u}` : `<span class="muted">${fmt(a)} →</span> ${fmt(b)} ${u}`);
  openSheet(title, `${party || (goal && good) ? `<div class="confetti" aria-hidden="true">${Array.from({ length: 36 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:var(--${['p', 'c', 'f', 'brand'][i % 4]});animation-delay:${(i % 9) * 70}ms;--x:${((i * 53) % 80) - 40}px;--r:${(i * 97) % 540}deg"></i>`).join('')}</div>` : ''}
    <div class="result ${good ? 'good' : ''}"><strong class="num">${prev ? `${signed(d)} kg` : `${kg(value)} kg`}</strong><p>${text}</p></div>
    ${p && !p.hold ? `<div class="panel stack" style="gap:10px">${track(p)}<div class="between small num" style="margin:0"><span>${kg(p.now)} kg</span><span><span class="muted">Ziel</span> ${kg(state.plan.targetKg)} kg</span></div></div>` : ''}
    ${t && before.t ? `<div class="panel"><div class="between"><h2>Dein Tagesziel</h2></div><ul class="list num">${[['Kalorien', 'kcal', 'kcal'], ['Eiweiß', 'p', 'g'], ['Kohlenhydrate', 'c', 'g'], ['Fett', 'f', 'g']].map(([n, k, u]) => `<li><div class="entry" style="min-height:44px"><span>${n}</span><strong>${change(before.t[k], t[k], u)}</strong></div></li>`).join('')}</ul></div>` : ''}
    <button class="btn wide" data-act="close">Fertig</button>`);
}

/* ---------- Aktionen ---------- */
const newShop = (p) => ({ id: uid(), ...p, aisle: L.aisleFor(p.name), done: false });
const startWorkout = (names) => {
  state.active = { id: uid(), start: Date.now(), end: null, exercises: names.map((name) => ({ name, sets: freshSets(name) })) };
  commit(); scrollTo(0, 0);
};
const freshSets = (name) => Array.from({ length: L.lastSets(state.workouts, name)?.length || 3 }, () => ({ kg: null, reps: null, done: false }));

const ACT = {
  tab: (d) => { tab = d.t; history.replaceState(null, '', '#' + tab); render(); scrollTo(0, 0); },
  settings: settingsSheet, close: closeSheet, setup: setupNext,
  profile: profileSheet, explain: explainSheet, weigh: weighSheet,
  activity: () => (state.profile ? activitySheet() : profileSheet()),
  plan: () => (P.energy(state, today, 70).ok ? planSheet() : setupNext()),
  useDate: (d) => { $('[data-form=plan]').targetDate.value = d.k; planVerdict(); },
  day: (d) => { day = L.shiftKey(day, +d.d); render(); },
  today: () => { day = today; render(); },
  addFood: (d) => { pick = { meal: +d.meal }; searchSheet(); },
  copyMeal: (d) => {
    const add = state.log[L.shiftKey(day, -1)].filter((e) => e.meal === +d.meal).map((e) => ({ ...e, id: uid() }));
    removable('log', `${MEALS[+d.meal]} übernommen`, () => { state.log[day] = [...(state.log[day] || []), ...add]; });
  },
  editEntry: (d) => { const e = state.log[day].find((x) => x.id === d.id); pick = { ...e }; amountSheet(); },
  scan: scanSheet,
  torch: (d, b) => { const on = b.getAttribute('aria-pressed') !== 'true'; camera?.torch(on); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Licht ausschalten' : 'Licht einschalten'; },
  photo: () => $('#photo').click(),
  retryCode: () => findProduct(pick.code), ownCode: () => newFoodSheet({ code: pick.code }),
  editFood: () => newFoodSheet({ ...pick.food, edit: pick.food.name }),
  chooseFood: (d) => { Object.assign(pick, { piece: undefined, amount: undefined, note: '' }, pick.hits[+d.i]); amountSheet(); },
  quickAdd: (d, b) => {
    const { food, amount, piece } = pick.hits[+d.i];
    removable('log', `${food.name} hinzugefügt`, () => { (state.log[day] ||= []).push({ id: uid(), meal: pick.meal, food, amount, ...(piece && { piece }) }); });
    b.innerHTML = ic('check'); b.classList.add('added');
    setTimeout(() => { b.innerHTML = ic('plus'); b.classList.remove('added'); }, 1200);
  },
  wheelTo: (d, b) => turn(b.parentNode.dataset.col, +d.i, true),
  toUnit: () => wheelEl('unit').focus(),
  source: (d, b) => {
    pick.brands = !!d.brands;
    sheet.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-pressed', !!x.dataset.brands === pick.brands));
    showResults(); sheet.scrollTop = 0;
  },
  brandFood: (d) => findProduct(d.code),
  newFood: () => newFoodSheet({ name: $('#q').value.trim() }),
  delEntry: () => { closeSheet(); removable('log', `${pick.food.name} gelöscht`, () => { state.log[day] = state.log[day].filter((e) => e.id !== pick.id); }); },
  foodToShop: () => {
    const { food } = pick, bls = blsFoods().some((x) => x.name === food.name);
    const name = bls ? food.name.replace(/ \(.*?\)/g, '').split(',')[0].split('/')[0].replace(/ (roh|gekocht|gebraten|gegrillt|gebacken|gedünstet|frittiert)\b.*$/, '') : food.name.replace(/, (roh|gekocht|gebraten)$/, '');
    // Gekochtes wiegt anders als das, was man kauft – dann ohne Menge.
    const cooked = /[, ](gekocht|gebraten|gegrillt|gebacken|gedünstet|frittiert)\b/.test(food.name), { amount } = pick;
    const item = newShop({ name, qty: cooked || !(amount > 0) ? null : amount, unit: cooked || !(amount > 0) ? '' : food.unit });
    removable('shopping', `${name} steht auf der Einkaufsliste`, () => { state.shopping = L.addShopping(state.shopping, item); });
    closeSheet();
  },
  toggleShop: (d) => { const x = state.shopping.find((s) => s.id === d.id); x.done = !x.done; commit(); },
  delShop: (d) => removable('shopping', 'Artikel gelöscht', () => { state.shopping = state.shopping.filter((x) => x.id !== d.id); }),
  clearDone: () => removable('shopping', 'Korb geleert', () => { state.shopping = state.shopping.filter((x) => !x.done); }),
  start: () => { startWorkout([]); ACT.pickEx(); },
  repeat: (d) => startWorkout(state.workouts.find((w) => w.id === d.id).exercises.map((e) => e.name)),
  pickEx: () => { openSheet('Übung wählen', `<input type="search" id="exq" aria-label="Übung suchen" placeholder="Suchen oder neu anlegen" autocomplete="off"><ul class="list results" id="exres">${exResults('')}</ul>`, true); },
  chooseEx: (d) => {
    if (d.new) state.customExercises.push(d.n);
    state.active.exercises.push({ name: d.n, sets: freshSets(d.n) });
    closeSheet(); commit();
    view.querySelectorAll('.ex')[state.active.exercises.length - 1].scrollIntoView({ block: 'center' });
  },
  delEx: (d) => removable('active', 'Übung entfernt', () => state.active.exercises.splice(+d.i, 1)),
  addSet: (d) => {
    const sets = state.active.exercises[+d.i].sets, prev = sets.at(-1);
    sets.push({ kg: prev?.kg ?? null, reps: prev?.reps ?? null, done: false }); commit();
  },
  delSet: (d) => removable('active', 'Satz gelöscht', () => state.active.exercises[+d.i].sets.splice(+d.j, 1)),
  tick: (d) => {
    const ex = state.active.exercises[+d.i], s = ex.sets[+d.j];
    if (!s.done) { // leere Felder übernehmen die Werte vom letzten Mal
      const last = L.lastSets(state.workouts, ex.name), ref = last?.[Math.min(+d.j, last.length - 1)];
      s.kg ??= ref?.kg ?? null; s.reps ??= ref?.reps ?? null;
      if (!s.reps) { toast('Trage zuerst die Wiederholungen ein.'); $(`[data-set=reps][data-i="${d.i}"][data-j="${d.j}"]`).focus(); return; }
    }
    s.done = !s.done; commit();
  },
  finish: () => {
    const exercises = state.active.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length);
    if (!exercises.length) return toast('Hake mindestens einen Satz ab, bevor du beendest.');
    const open = state.active.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.done && s.reps).length, 0);
    const active = state.active;
    state.workouts.push({ ...active, end: Date.now(), exercises });
    state.active = null; commit(); scrollTo(0, 0);
    toast(open ? `Gespeichert. ${open} nicht abgehakte Sätze fehlen.` : 'Training gespeichert', () => {
      state.workouts = state.workouts.filter((w) => w.id !== active.id); state.active = active; commit();
    });
  },
  discard: () => removable('active', 'Training verworfen', () => { state.active = null; }),
  delWorkout: (d) => removable('workouts', 'Training gelöscht', () => { state.workouts = state.workouts.filter((w) => w.id !== d.id); }),
  range: (d) => { range = +d.v; render(); },
  delWeight: (d) => removable('weights', 'Eintrag gelöscht', () => { delete state.weights[d.k]; }),
  export: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' }));
    a.download = `satt-und-stark-${today}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  },
  import: () => $('#file').click(),
};

const fail = (f, msg) => { const e = $('.err', f); e.textContent = msg; e.hidden = false; e.scrollIntoView({ block: 'nearest' }); };
const FORM = {
  shop: (f) => {
    const text = f.text.value.trim();
    if (!text) return;
    state.shopping = L.addShopping(state.shopping, newShop(L.parseShopping(text)));
    commit(); $('.addbar input').focus();
  },
  weight: (f) => {
    const v = L.num(f.kg.value), key = f.date.value;
    if (!okKg(v)) return fail(f, 'Bitte gib dein Gewicht in kg ein, zum Beispiel 78,4.');
    if (!key || key > today) return fail(f, 'Bitte wähle ein Datum bis heute.');
    saveWeight(Math.round(v * 10) / 10, key);
  },
  profile: (f) => {
    const p = { first: f.first.value.trim(), last: f.last.value.trim(), sex: f.elements.sex.value, birth: f.birth.value, height: L.num(f.height.value) };
    if (!p.sex) return fail(f, 'Bitte wähle dein Geschlecht.');
    if (!p.birth || p.birth > today || p.birth < '1920-01-01') return fail(f, 'Bitte gib dein Geburtsdatum ein.');
    if (!(p.height >= 120 && p.height <= 230)) return fail(f, 'Bitte gib deine Größe in cm ein, zum Beispiel 178.');
    state.profile = p; commit(); setupNext();
  },
  activity: (f) => {
    const v = (n) => (f[n].value.trim() ? L.num(f[n].value) : 0);
    const a = { pal: Number(f.elements.pal.value), sessions: v('sessions'), minutes: v('minutes'), met: Number(f.elements.met.value), bodyFat: f.bodyFat.value.trim() ? L.num(f.bodyFat.value) : null, pregnant: !!f.elements.pregnant?.checked };
    if (!a.pal) return fail(f, 'Bitte wähle, wie dein Alltag aussieht.');
    if (!(a.sessions >= 0 && a.sessions <= 21)) return fail(f, 'Bitte gib bei Sport 0 bis 21 Einheiten pro Woche ein.');
    if (!(a.minutes >= 0 && a.minutes <= 300) || !a.sessions !== !a.minutes) return fail(f, 'Bitte fülle Anzahl und Minuten aus, höchstens 300 Minuten. Ohne Sport lässt du beides leer.');
    if (a.bodyFat !== null && !(a.bodyFat >= 3 && a.bodyFat <= 70)) return fail(f, 'Körperfett muss zwischen 3 und 70 % liegen. Sonst lass das Feld leer.');
    state.activity = a; commit(); setupNext();
  },
  plan: (f) => {
    const g = readPlan(f);
    if (!okKg(g.startKg)) return fail(f, 'Bitte gib dein Startgewicht in kg ein.');
    if (!g.startDate || g.startDate > today) return fail(f, 'Bitte wähle, wann du dich gewogen hast.');
    if (g.type !== 'hold' && !okKg(g.targetKg)) return fail(f, 'Bitte gib dein Zielgewicht in kg ein.');
    if (g.type !== 'hold' && !g.targetDate) return fail(f, 'Bitte wähle, bis wann du dein Ziel erreichen willst.');
    const c = P.checkPlan(state, g, today);
    if (c.level === 'red' || c.level === 'error') return fail(f, c.level === 'red' ? 'Mit diesem Ziel rechnet die App nicht, weil es ungesund wäre. Bitte ändere Gewicht oder Datum.' : c.text);
    state.plan = { ...g, rate: c.rate };
    state.weights[g.startDate] = g.startKg;
    commit(); setupNext();
  },
  amount: (f) => {
    const unit = wheelEl('unit');
    if (unit) wheelMoved(unit); // Rad dreht sich noch: das zählt, was in der Mitte steht
    const { amount } = pick;
    if (!(amount > 0)) return;
    const list = (state.log[day] ||= []), data = { food: pick.food, amount, ...(pick.piece && { piece: pick.piece }) };
    if (pick.id) state.log[day] = list.map((e) => (e.id === pick.id ? { id: e.id, meal: e.meal, ...data } : e));
    else list.push({ id: uid(), meal: pick.meal, ...data });
    // Gescannte Produkte merken: dann sind sie auch ohne Internet und über die Suche da.
    if (pick.food.code && !state.customFoods.some((x) => x.code === pick.food.code)) state.customFoods = [pick.food, ...state.customFoods];
    closeSheet(); commit();
  },
  code: (f) => {
    const code = cleanCode(f.elements.code.value);
    if (!code) return fail(f, 'Diese Nummer stimmt nicht. Sie hat 8, 12 oder 13 Ziffern. Bitte vergleiche sie mit der Packung.');
    findProduct(code);
  },
  newFood: (f) => {
    const draft = pick.draft || {};
    const v = (n) => (f[n].value.trim() ? L.num(f[n].value) : 0);
    const food = { name: f.elements.name.value.trim(), unit: f.unit.value, kcal: v('kcal'), p: v('p'), c: v('c'), f: v('f'), portion: v('portion') || 100, ...(draft.code && { code: draft.code }), ...(draft.pack && { pack: draft.pack }) };
    const bad = !food.name ? 'Bitte gib einen Namen ein.' : [...L.NUTRIENTS, 'portion'].some((k) => !(food[k] >= 0)) ? 'Bitte nur Zahlen ab 0 eintragen.'
      : food.p + food.c + food.f > 105 && food.unit === 'g' ? 'Eiweiß, Kohlenhydrate und Fett ergeben mehr als 100 g. Bitte prüfe die Werte je 100 g.' : '';
    if (bad) return fail(f, bad);
    // Passen Kalorien und Makros nicht zusammen, einmal nachfragen; gleiche Werte noch einmal senden bestätigt.
    const sig = JSON.stringify(food);
    if (!P.macrosFit(food) && f.dataset.ok !== sig) {
      f.dataset.ok = sig;
      return fail(f, `Die Makros ergeben rund ${fmt(P.macroKcal(food))} kcal, angegeben sind ${fmt(food.kcal)}. Prüfe die Packung. Wenn es stimmt, tippe noch einmal auf „${draft.edit ? 'Speichern' : 'Anlegen'}“.`);
    }
    state.customFoods = [food, ...state.customFoods.filter((x) => x.name !== food.name && x.name !== draft.edit && !(food.code && x.code === food.code))];
    save(); Object.assign(pick, { food, note: '', ...(!draft.edit && { amount: undefined, piece: undefined }) }); amountSheet();
  },
};

/* ---------- Ereignisse ---------- */
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b) ACT[b.dataset.act](b.dataset, b);
  else if (e.target === sheet) closeSheet(); // Tipp neben das Blatt
});
document.addEventListener('submit', (e) => { e.preventDefault(); FORM[e.target.dataset.form](e.target); });
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'q') showResults();
  else if (t.id === 'exq') $('#exres').innerHTML = exResults(t.value);
  else if (t.name === 'amount') {
    const v = parseCount(t.value);
    setCount(v > 0 ? Math.min(v, pick.piece ? 99 : 5000) : 0);
    showAmount(true); alignWheels();
  }
  else if (t.form?.dataset.form === 'plan') planVerdict();
  else if (t.dataset.set) {
    const v = L.num(t.value), s = state.active.exercises[+t.dataset.i].sets[+t.dataset.j];
    s[t.dataset.set] = v >= 0 ? (t.dataset.set === 'reps' ? Math.round(v) : v) : null;
    if (s.done && !s.reps) { s.done = false; const k = $(`.tick[data-i="${t.dataset.i}"][data-j="${t.dataset.j}"]`); k.classList.remove('on'); k.setAttribute('aria-pressed', 'false'); }
    save();
  }
});
document.addEventListener('focusin', (e) => { if (e.target.name === 'amount') e.target.select(); });
document.addEventListener('change', async (e) => {
  if (e.target.name === 'amount') return showAmount(); // zeigt, was wirklich zählt, z. B. höchstens 99 Stück
  if (e.target.id === 'photo' && e.target.files[0]) {
    const msg = $('#camMsg'), file = e.target.files[0];
    e.target.value = '';
    msg.textContent = 'Foto wird gelesen …';
    const code = await scanPhoto(file).catch(() => null);
    if (!msg.isConnected) return;
    if (code) return findProduct(code);
    msg.textContent = 'Auf dem Foto ist kein Barcode zu erkennen. Fotografiere ihn gerade, scharf und möglichst groß.';
    return;
  }
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  try {
    const next = L.normalize(JSON.parse(await e.target.files[0].text())), before = state;
    state = next; closeSheet(); commit();
    toast('Daten wiederhergestellt', () => { state = before; commit(); });
  } catch { closeSheet(); toast('Diese Datei ist keine gültige Sicherung.'); }
});
const hover = (e) => {
  const box = e.target.closest?.('.chart'), tip = $('.tip'), cross = $('.cross');
  if (!tip) return;
  tip.hidden = !box; cross.setAttribute('visibility', box ? 'visible' : 'hidden');
  if (!box || !chart) return;
  const r = box.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * chart.W;
  const p = chart.pts.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
  cross.setAttribute('x1', p.x); cross.setAttribute('x2', p.x);
  tip.textContent = `${kg(p.v)} kg · ${dayName(p.k)}`;
  const half = tip.offsetWidth / 2;
  tip.style.left = `${Math.min(r.width - half, Math.max(half, (p.x / chart.W) * r.width))}px`;
};
document.addEventListener('pointermove', hover);
document.addEventListener('pointerdown', hover);
// Offene App über Mitternacht oder in zwei Tabs aktuell halten.
document.addEventListener('visibilitychange', () => {
  if ($('#cam')) { if (document.hidden) stopScan(); else if (!camera && !$('#cam').hidden) beginScan(); } // Kamera nie im Hintergrund laufen lassen
  const now = L.dateKey();
  if (document.hidden || now === today) return;
  if (day === today) day = now;
  today = now; render();
});
addEventListener('storage', (e) => { if (e.key === KEY) { state = load(); render(); } });

render();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
