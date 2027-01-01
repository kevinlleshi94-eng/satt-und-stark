import * as L from './logic.js';
import { FOODS, EXERCISES } from './foods.js';

const { fmt } = L;
const KEY = 'satt-und-stark';
const MEALS = ['Frühstück', 'Mittagessen', 'Abendessen', 'Snacks'];
const MACROS = [['p', 'Protein'], ['c', 'Kohlenhydrate'], ['f', 'Fett']];
const $ = (s, root = document) => root.querySelector(s);
const view = $('#view'), sheet = $('#sheet'), toastEl = $('#toast');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const PATHS = {
  essen: 'M5 3v6a3 3 0 0 0 6 0V3M8 3v18M19 21V3c-3 1-4 4-4 7v3h4',
  einkauf: 'M3 4h2l2.5 11h10L20 7H6M9 20h.01M17 20h.01',
  training: 'M7 7v10M17 7v10M4 9.5v5M20 9.5v5M7 12h10',
  gewicht: 'M4 4h16v16H4zM8 11a4 4 0 0 1 8 0zM12 11l1.5-2',
  plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6 6l12 12M18 6L6 18',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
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
const head = (title, extra = '') => `<header><h1>${title}</h1><div style="display:flex">${extra}${iconBtn('settings', 'gear', 'Ziele und Daten')}</div></header>`;
const longDate = (k) => L.parseKey(k).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' });
const dayName = (k) => (k === today ? 'Heute' : k === L.shiftKey(today, -1) ? 'Gestern' : longDate(k));
const bar = (v, goal, col = '') => `<div class="bar" ${col && `style="--col:var(--${col})"`}><i style="width:${goal ? Math.min(100, (v / goal) * 100) : 0}%"></i></div>`;

function viewEssen() {
  const entries = state.log[day] || [], yest = state.log[L.shiftKey(day, -1)] || [];
  const sum = L.sumEntries(entries), g = state.goals;
  const left = g?.kcal ? Math.round(g.kcal) - Math.round(sum.kcal) : null;
  return head('Essen') + `
  <div class="daynav">${iconBtn('day', 'left', 'Vorheriger Tag', 'data-d="-1"')}
    <button class="day" data-act="today" title="Zu heute springen">${dayName(day)}</button>
    ${iconBtn('day', 'right', 'Nächster Tag', 'data-d="1"')}</div>
  <section class="panel hero">
    <div class="top"><div><b class="num">${fmt(left === null ? sum.kcal : Math.abs(left))}</b>
      <span class="muted">${left === null ? 'kcal gegessen' : left >= 0 ? 'kcal übrig' : 'kcal über dem Ziel'}</span></div>
      ${left === null ? '' : `<div class="side small muted num">${fmt(sum.kcal)} gegessen<br>${fmt(g.kcal)} Ziel</div>`}</div>
    ${left === null ? '<div style="height:18px"></div>' : bar(sum.kcal, g.kcal)}
    <div class="macros">${MACROS.map(([k, n]) => `<div><div class="small muted">${n}</div>
      <span class="num"><strong>${fmt(sum[k])}</strong><span class="small muted">${g?.[k] ? ` / ${fmt(g[k])}` : ''} g</span></span>${g?.[k] ? bar(sum[k], g[k], k) : ''}</div>`).join('')}</div>
    ${g ? '' : '<button class="btn quiet wide" data-act="settings">Tagesziele festlegen</button>'}
  </section>` + MEALS.map((name, i) => {
    const list = entries.filter((e) => e.meal === i);
    const canCopy = !list.length && yest.some((e) => e.meal === i);
    return `<section class="panel meal"><div class="head"><h2>${name}</h2>
      ${list.length ? `<span class="muted num">${fmt(L.sumEntries(list).kcal)} kcal</span>` : ''}
      ${iconBtn('addFood', 'plus', `Zu ${name} hinzufügen`, `data-meal="${i}"`)}</div>
      ${canCopy ? `<button class="btn text" data-act="copyMeal" data-meal="${i}">Vom Vortag übernehmen</button>` : ''}
      <ul class="list">${list.map((e) => `<li><button class="entry" data-act="editEntry" data-id="${esc(e.id)}">
        <span>${esc(e.food.name)}<small class="num">${fmt(e.amount, 1)} ${e.food.unit}</small></span>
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
  return head('Gewicht') + `
  <form class="addbar" data-form="weight"><input name="kg" inputmode="decimal" aria-label="Gewicht heute in kg" placeholder="${state.weights[today] ? `Heute: ${kg(state.weights[today])} kg` : 'Gewicht heute in kg'}" autocomplete="off" enterkeyhint="done">
    <button class="btn" style="width:auto;padding:0 18px">Speichern</button></form>` +
  (all.length ? `<section class="panel"><div class="seg">${[[30, '30 Tage'], [90, '90 Tage'], [0, 'Alles']].map(([v, n]) => `<button data-act="range" data-v="${v}" aria-pressed="${range === v}">${n}</button>`).join('')}</div>
    <div class="stats num" style="margin-bottom:12px"><div><span class="small muted">Zuletzt</span><strong>${kg(all[0][1])} kg</strong></div>
      <div><span class="small muted">Ø 7 Tage</span><strong>${avg === null ? '–' : `${kg(avg)} kg`}</strong></div>
      <div><span class="small muted">Veränderung</span><strong>${diff === null ? '–' : `${diff > 0.04 ? '+' : diff < -0.04 ? '−' : '±'}${kg(Math.abs(diff))} kg`}</strong></div></div>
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
  sheet.innerHTML = `<div class="sheet ${tall ? 'tall' : ''}"><div class="between"><h2>${esc(title)}</h2>${iconBtn('close', 'x', 'Schließen')}</div>${body}</div>`;
  sheet.scrollTop = 0;
  if (!sheet.open) sheet.showModal();
}
const closeSheet = () => sheet.close();

function foodResults(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const recent = new Map(); // zuletzt gegessen, mit der zuletzt genutzten Menge
  for (const k of Object.keys(state.log).sort().reverse()) {
    for (const e of [...state.log[k]].reverse()) if (!recent.has(e.food.name)) recent.set(e.food.name, { ...e.food, portion: e.amount });
  }
  const all = new Map([...state.customFoods, ...FOODS].reverse().map((f) => [f.name, f]));
  const ordered = [...recent.values(), ...[...all.values()].reverse().filter((f) => !recent.has(f.name))];
  const hits = ordered.filter((f) => words.every((w) => f.name.toLowerCase().includes(w)));
  pick.hits = hits.slice(0, 60);
  return pick.hits.length ? pick.hits.map((f, i) => `<li><button class="entry" data-act="chooseFood" data-i="${i}"><span>${esc(f.name)}<small class="num">${fmt(f.p, 1)} g Protein</small></span>
    <span class="num muted small">${fmt(f.kcal)} kcal / 100 ${f.unit}</span></button></li>`).join('')
    : `<li><p class="muted" style="padding:16px 0">Nichts gefunden für „${esc(q)}“. Lege es mit den Werten von der Packung selbst an.</p></li>`;
}
function searchSheet(q = '') {
  openSheet(MEALS[pick.meal], `<input type="search" id="q" aria-label="Lebensmittel suchen" placeholder="Lebensmittel suchen" autocomplete="off" value="${esc(q)}">
    <ul class="list results" id="res">${foodResults(q)}</ul><button class="btn quiet wide" data-act="newFood">${ic('plus')}Eigenes Lebensmittel</button>`, true);
  $('#q').focus();
}
function facts(food, amount) {
  const n = L.nutritionFor(food, amount > 0 ? amount : 0);
  return `<div><span class="small muted">kcal</span><strong>${fmt(n.kcal)}</strong></div>` + [['p', 'Protein'], ['c', 'Kohlenh.'], ['f', 'Fett']].map(([k, t]) => `<div><span class="small muted"><i class="dot" style="--col:var(--${k})"></i>${t}</span><strong>${fmt(n[k], 1)} g</strong></div>`).join('');
}
function amountSheet() {
  const { food, amount, id } = pick;
  openSheet(food.name, `<form class="stack" data-form="amount"><div class="amount"><input name="amount" inputmode="decimal" aria-label="Menge in ${food.unit}" value="${fmt(amount, 1).replace('.', '')}" autocomplete="off"><span>${food.unit}</span></div>
    <div class="panel facts num" id="facts" style="margin:0">${facts(food, amount)}</div><p class="err" hidden>Bitte gib eine Menge größer als 0 ein.</p>
    <button class="btn wide">${id ? 'Speichern' : `Zu ${MEALS[pick.meal]} hinzufügen`}</button>
    <button type="button" class="btn quiet wide" data-act="foodToShop">Auf die Einkaufsliste</button>
    ${id ? '<button type="button" class="btn danger wide" data-act="delEntry">Eintrag löschen</button>' : ''}</form>`);
  const inp = $('input', sheet);
  inp.focus(); inp.select();
}
function newFoodSheet() {
  const f = (n, l, req) => `<label>${l}<input name="${n}" inputmode="decimal" autocomplete="off" ${req ? 'required' : 'placeholder="0"'}></label>`;
  openSheet('Eigenes Lebensmittel', `<form class="stack" data-form="newFood"><label>Name<input name="name" required maxlength="80" autocomplete="off" value="${esc(pick.q || '')}"></label>
    <div class="row2"><label>Angaben je<select name="unit"><option value="g">100 g</option><option value="ml">100 ml</option></select></label>${f('kcal', 'Kalorien (kcal)', true)}</div>
    <div class="row2">${f('p', 'Protein (g)')}${f('c', 'Kohlenh. (g)')}${f('f', 'Fett (g)')}</div>
    <label>Übliche Portion (g oder ml)<input name="portion" inputmode="decimal" placeholder="100" autocomplete="off"></label>
    <p class="err" hidden></p><button class="btn wide">Anlegen</button></form>`);
  $('input', sheet).focus();
}
function exResults(q) {
  const all = [...new Set([...state.customExercises, ...EXERCISES])];
  const ql = q.trim().toLowerCase(), hits = all.filter((n) => n.toLowerCase().includes(ql));
  const exact = all.some((n) => n.toLowerCase() === ql);
  return (ql && !exact ? `<li><button class="entry" data-act="chooseEx" data-new="1" data-n="${esc(q.trim())}"><span><strong>„${esc(q.trim())}“ neu anlegen</strong></span></button></li>` : '') +
    hits.map((n) => `<li><button class="entry" data-act="chooseEx" data-n="${esc(n)}"><span>${esc(n)}</span></button></li>`).join('');
}
function settingsSheet() {
  const g = state.goals || {};
  const f = (n, l) => `<label>${l}<input name="${n}" inputmode="numeric" autocomplete="off" value="${g[n] || ''}"></label>`;
  openSheet('Ziele und Daten', `<form class="stack" data-form="goals">${f('kcal', 'Kalorien pro Tag')}
    <div class="row2">${f('p', 'Protein (g)')}${f('c', 'Kohlenh. (g)')}${f('f', 'Fett (g)')}</div><p class="small muted" id="hint">${goalHint(g)}</p>
    <p class="err" hidden>Bitte nur Zahlen ab 0 eintragen.</p><button class="btn wide">Ziele speichern</button></form>
    <h2 style="margin:28px 0 6px">Deine Daten</h2><p class="small muted" style="margin-bottom:12px">Alles liegt nur in diesem Browser. Wenn du die Browserdaten löschst, ist es weg. Sichere deshalb ab und zu eine Datei.</p>
    <div class="row2"><button class="btn quiet" data-act="export">Sichern</button><button class="btn quiet" data-act="import">Wiederherstellen</button></div>
    <input type="file" id="file" accept="application/json,.json" hidden>`);
}
const goalHint = (g) => {
  const k = (g.p || 0) * 4 + (g.c || 0) * 4 + (g.f || 0) * 9;
  return k ? `Deine Makros ergeben zusammen ${fmt(k)} kcal.` : 'Felder, die du leer lässt, werden ohne Ziel angezeigt.';
};

/* ---------- Aktionen ---------- */
const newShop = (p) => ({ id: uid(), ...p, aisle: L.aisleFor(p.name), done: false });
const startWorkout = (names) => {
  state.active = { id: uid(), start: Date.now(), end: null, exercises: names.map((name) => ({ name, sets: freshSets(name) })) };
  commit(); scrollTo(0, 0);
};
const freshSets = (name) => Array.from({ length: L.lastSets(state.workouts, name)?.length || 3 }, () => ({ kg: null, reps: null, done: false }));

const ACT = {
  tab: (d) => { tab = d.t; history.replaceState(null, '', '#' + tab); render(); scrollTo(0, 0); },
  settings: settingsSheet, close: closeSheet,
  day: (d) => { day = L.shiftKey(day, +d.d); render(); },
  today: () => { day = today; render(); },
  addFood: (d) => { pick = { meal: +d.meal }; searchSheet(); },
  copyMeal: (d) => {
    const add = state.log[L.shiftKey(day, -1)].filter((e) => e.meal === +d.meal).map((e) => ({ ...e, id: uid() }));
    removable('log', `${MEALS[+d.meal]} übernommen`, () => { state.log[day] = [...(state.log[day] || []), ...add]; });
  },
  editEntry: (d) => { const e = state.log[day].find((x) => x.id === d.id); pick = { ...e }; amountSheet(); },
  chooseFood: (d) => { pick.food = pick.hits[+d.i]; pick.amount = pick.food.portion; amountSheet(); },
  newFood: () => { pick.q = $('#q').value.trim(); newFoodSheet(); },
  delEntry: () => { closeSheet(); removable('log', `${pick.food.name} gelöscht`, () => { state.log[day] = state.log[day].filter((e) => e.id !== pick.id); }); },
  foodToShop: () => {
    const { food } = pick, name = food.name.replace(/, (roh|gekocht|gebraten)$/, '');
    // Gekochtes wiegt anders als das, was man kauft – dann ohne Menge.
    const cooked = /, (gekocht|gebraten)$/.test(food.name), amount = L.num($('input', sheet).value);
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

const FORM = {
  shop: (f) => {
    const text = f.text.value.trim();
    if (!text) return;
    state.shopping = L.addShopping(state.shopping, newShop(L.parseShopping(text)));
    commit(); $('.addbar input').focus();
  },
  weight: (f) => {
    const v = L.num(f.kg.value);
    if (!(v >= 20 && v <= 400)) return toast('Bitte gib dein Gewicht in kg ein, zum Beispiel 78,4.');
    state.weights[today] = Math.round(v * 10) / 10; commit(); toast('Gewicht gespeichert');
  },
  amount: (f) => {
    const amount = L.num(f.amount.value);
    if (!(amount > 0)) { $('.err', f).hidden = false; return; }
    const list = (state.log[day] ||= []);
    if (pick.id) list.find((e) => e.id === pick.id).amount = amount;
    else list.push({ id: uid(), meal: pick.meal, food: pick.food, amount });
    closeSheet(); commit();
  },
  newFood: (f) => {
    const v = (n) => (f[n].value.trim() ? L.num(f[n].value) : 0);
    const food = { name: f.elements.name.value.trim(), unit: f.unit.value, kcal: v('kcal'), p: v('p'), c: v('c'), f: v('f'), portion: v('portion') || 100 };
    const bad = !food.name ? 'Bitte gib einen Namen ein.' : [...L.NUTRIENTS, 'portion'].some((k) => !(food[k] >= 0)) ? 'Bitte nur Zahlen ab 0 eintragen.'
      : food.p + food.c + food.f > 105 && food.unit === 'g' ? 'Protein, Kohlenhydrate und Fett ergeben mehr als 100 g. Bitte prüfe die Werte je 100 g.' : '';
    if (bad) { const e = $('.err', f); e.textContent = bad; e.hidden = false; return; }
    state.customFoods = [food, ...state.customFoods.filter((x) => x.name !== food.name)];
    save(); pick.food = food; pick.amount = food.portion; amountSheet();
  },
  goals: (f) => {
    const g = Object.fromEntries(L.NUTRIENTS.map((k) => [k, f[k].value.trim() ? L.num(f[k].value) : 0]));
    if (Object.values(g).some((v) => !(v >= 0))) { $('.err', f).hidden = false; return; }
    state.goals = Object.values(g).some(Boolean) ? g : null;
    closeSheet(); commit(); toast('Ziele gespeichert');
  },
};

/* ---------- Ereignisse ---------- */
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b) ACT[b.dataset.act](b.dataset);
  else if (e.target === sheet) closeSheet(); // Tipp neben das Blatt
});
document.addEventListener('submit', (e) => { e.preventDefault(); FORM[e.target.dataset.form](e.target); });
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'q') $('#res').innerHTML = foodResults(t.value.trim());
  else if (t.id === 'exq') $('#exres').innerHTML = exResults(t.value);
  else if (t.name === 'amount') $('#facts').innerHTML = facts(pick.food, L.num(t.value));
  else if (t.form?.dataset.form === 'goals') $('#hint').textContent = goalHint(Object.fromEntries(L.NUTRIENTS.map((k) => [k, L.num(t.form[k].value) || 0])));
  else if (t.dataset.set) {
    const v = L.num(t.value), s = state.active.exercises[+t.dataset.i].sets[+t.dataset.j];
    s[t.dataset.set] = v >= 0 ? (t.dataset.set === 'reps' ? Math.round(v) : v) : null;
    if (s.done && !s.reps) { s.done = false; const k = $(`.tick[data-i="${t.dataset.i}"][data-j="${t.dataset.j}"]`); k.classList.remove('on'); k.setAttribute('aria-pressed', 'false'); }
    save();
  }
});
document.addEventListener('change', async (e) => {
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
  const now = L.dateKey();
  if (document.hidden || now === today) return;
  if (day === today) day = now;
  today = now; render();
});
addEventListener('storage', (e) => { if (e.key === KEY) { state = load(); render(); } });

render();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
