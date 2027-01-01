// Barcodes prüfen und Antworten von Open Food Facts in Lebensmittel umwandeln.
import { macroKcal, macrosFit } from './plan.js';

// Liefert die 8- oder 13-stellige Nummer oder null, wenn die Prüfziffer nicht stimmt.
export const cleanCode = (text) => {
  let c = String(text).replace(/\D/g, '');
  if (c.length === 12) c = '0' + c; // UPC-A
  if (c.length !== 8 && c.length !== 13) return null;
  const sum = [...c].reverse().slice(1).reduce((s, d, i) => s + d * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === Number(c.at(-1)) ? c : null;
};
// 20–29: interne Nummern der Händler, z. B. für abgewogene Ware. Stehen in keiner Datenbank.
export const isStoreCode = (c) => c.length === 13 && c[0] === '2';

const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const round = (v) => Math.round(v * 10) / 10;

export const productToFood = (p, code) => {
  const n = p.nutriments || {};
  const val = (k, max) => { const v = n[k]; return v !== null && v !== undefined && v !== '' && Number(v) >= 0 && Number(v) <= max ? round(Number(v)) : null; };
  const kj = val('energy-kj_100g', 3800) ?? val('energy_100g', 3800);
  const fromKj = kj === null ? null : round(kj / 4.184);
  const m = { p: val('proteins_100g', 100), c: val('carbohydrates_100g', 100), f: val('fat_100g', 100) };
  const macros = Object.values(m).every((v) => v !== null);
  let kcal = val('energy-kcal_100g', 910) ?? fromKj;
  // Passen kcal nicht zu den Makros, die Kilojoule aber schon, ist die kcal-Angabe ein Tippfehler.
  if (macros && kcal !== null && fromKj !== null && !macrosFit({ ...m, kcal }) && macrosFit({ ...m, kcal: fromKj })) kcal = fromKj;

  let name = String(p.product_name_de || p.product_name || '').trim();
  const brand = String(p.brands || '').split(',')[0].trim(), a = plain(name), b = plain(brand);
  if (name && b && !a.includes(b) && !b.includes(a)) name = `${name} (${brand})`;
  name = name.slice(0, 80);

  const ml = [p.product_quantity_unit, p.serving_quantity_unit].includes('ml') || /\d\s*(ml|cl|l)\b/i.test(p.quantity || '');
  const size = (v) => (Number(v) >= 1 && Number(v) <= 5000 ? round(Number(v)) : null);
  const pack = size(p.product_quantity), serving = size(p.serving_quantity);
  const food = { name, kcal: kcal ?? 0, ...Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v ?? 0])),
    portion: serving ?? (pack && pack <= 250 ? pack : 100), unit: ml ? 'ml' : 'g', code, off: true, ...(pack && { pack }) };
  const complete = !!name && kcal !== null && macros && m.p + m.c + m.f <= 105;
  return { food, complete, doubt: complete && !macrosFit(food) ? Math.round(macroKcal(food)) : null };
};

const FIELDS = 'product_name,product_name_de,brands,quantity,product_quantity,product_quantity_unit,serving_quantity,serving_quantity_unit,nutriments';
// null = nicht in der Datenbank. Bei Netzproblemen wird ein Fehler geworfen.
export const lookup = async (code) => {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`, { signal: AbortSignal.timeout(12000), credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = await r.json();
  return d.status === 0 || !d.product ? null : productToFood(d.product, code);
};
