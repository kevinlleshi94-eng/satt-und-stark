import { guessMeasures } from './search.js';

// Ungefähre Durchschnittswerte je 100 g / 100 ml. [Name, kcal, Protein, Kohlenhydrate, Fett, Portion, Einheit]
const RAW = [
  ['Apfel', 52, 0.3, 11.4, 0.2, 150], ['Banane', 89, 1.1, 20, 0.3, 120], ['Beeren, gemischt', 45, 1, 7, 0.4, 125],
  ['Orange', 47, 0.9, 9, 0.1, 150], ['Avocado', 160, 2, 1.9, 14.7, 80], ['Trauben', 69, 0.7, 16, 0.2, 125],
  ['Tomate', 18, 0.9, 2.7, 0.2, 100], ['Gurke', 15, 0.7, 2.2, 0.1, 100], ['Paprika, rot', 31, 1, 4.7, 0.3, 150],
  ['Brokkoli', 34, 2.8, 2.7, 0.4, 200], ['Spinat', 23, 2.9, 1.4, 0.4, 150], ['Karotte', 41, 0.9, 6.8, 0.2, 100],
  ['Zucchini', 17, 1.2, 2.1, 0.3, 200], ['Zwiebel', 40, 1.1, 7.6, 0.1, 60], ['Champignons', 22, 3.1, 1, 0.3, 125],
  ['Blattsalat', 15, 1.4, 1.6, 0.2, 60],
  ['Kartoffeln, gekocht', 83, 1.9, 17.5, 0.1, 250], ['Süßkartoffel, gekocht', 76, 1.4, 15.2, 0.1, 200],
  ['Reis, roh', 358, 7, 78, 0.7, 75], ['Reis, gekocht', 130, 2.7, 28, 0.3, 200],
  ['Nudeln, roh', 359, 12.5, 71, 1.5, 100], ['Nudeln, gekocht', 157, 5.8, 29, 0.9, 250],
  ['Haferflocken', 370, 13.5, 58.7, 7, 60], ['Couscous, roh', 360, 12.5, 70, 1, 75], ['Müsli', 365, 10, 62, 7, 60],
  ['Vollkornbrot', 215, 7.5, 39, 1.5, 50], ['Brötchen', 272, 9, 54, 1.5, 60], ['Toastbrot', 262, 8, 48, 3.5, 30], ['Tortilla-Wrap', 300, 8, 50, 7, 60],
  ['Hähnchenbrust, roh', 110, 23.5, 0, 1.5, 150], ['Hähnchenbrust, gebraten', 165, 31, 0, 3.6, 130], ['Putenbrust, roh', 107, 24, 0, 1, 150],
  ['Rinderhackfleisch, roh', 230, 19, 0, 17, 125], ['Rindersteak, roh', 130, 22, 0, 4.5, 200], ['Kochschinken', 110, 20, 1, 3, 30],
  ['Lachs, roh', 208, 20, 0, 13.4, 125], ['Thunfisch im eigenen Saft', 110, 25, 0, 1, 130], ['Garnelen', 85, 19, 0.5, 0.8, 125],
  ['Ei', 143, 12.6, 0.7, 9.5, 60], ['Magerquark', 67, 12, 4, 0.2, 250], ['Skyr natur', 63, 11, 4, 0.2, 150],
  ['Naturjoghurt 3,5 %', 64, 3.5, 4.7, 3.5, 150], ['Griechischer Joghurt 10 %', 125, 5, 4, 10, 150], ['Hüttenkäse', 98, 12, 2.8, 4.3, 200],
  ['Milch 1,5 %', 47, 3.4, 4.9, 1.5, 200, 'ml'], ['Milch 3,5 %', 65, 3.3, 4.8, 3.5, 200, 'ml'], ['Haferdrink', 45, 0.8, 7, 1.3, 200, 'ml'], ['Energydrink', 46, 0, 11, 0, 250, 'ml'], ['Chicken Nuggets', 250, 15, 15, 14.5, 120],
  ['Gouda', 356, 24, 0, 29, 30], ['Mozzarella', 255, 18, 1, 20, 125], ['Feta', 265, 15, 1, 22, 50], ['Butter', 741, 0.7, 0.6, 83, 10],
  ['Tofu natur', 130, 14, 1.5, 7.5, 125], ['Linsen, gekocht', 116, 9, 15, 0.4, 200], ['Kichererbsen, Dose', 120, 7, 15, 2.5, 150], ['Kidneybohnen, Dose', 100, 7, 13, 0.6, 130],
  ['Erdnussmus', 610, 26, 12, 50, 20], ['Mandeln', 600, 21, 5.5, 50, 25], ['Walnüsse', 690, 15, 7, 65, 25],
  ['Olivenöl', 884, 0, 0, 100, 10], ['Honig', 310, 0.4, 76, 0, 15], ['Zartbitterschokolade', 550, 8, 45, 35, 20], ['Whey-Proteinpulver', 385, 78, 7, 5, 30],
  ['Tomaten, passiert', 32, 1.4, 5, 0.2, 200], ['Orangensaft', 44, 0.7, 9, 0.2, 200, 'ml'], ['Cola', 42, 0, 10.6, 0, 330, 'ml'], ['Bier, Pils', 42, 0.5, 3, 0, 500, 'ml'],
  ['Kaffee, schwarz', 2, 0.1, 0, 0, 200, 'ml'],
];
export const FOODS = RAW.map(([name, kcal, p, c, f, portion, unit = 'g']) => ({ name, kcal, p, c, f, portion, unit }));

export const EXERCISES = ['Kniebeuge', 'Kreuzheben', 'Bankdrücken', 'Schrägbankdrücken', 'Schulterdrücken', 'Klimmzüge', 'Latzug', 'Rudern', 'Beinpresse', 'Beinbeuger', 'Beinstrecker', 'Hip Thrust', 'Ausfallschritte', 'Dips', 'Seitheben', 'Bizepscurls', 'Trizepsdrücken', 'Wadenheben', 'Liegestütze', 'Face Pulls'];

// Stückmaße: [Einzahl, Mehrzahl, Gramm bzw. ml essbarer Anteil, Größe]. Durchschnittswerte.
const sizes = (one, many, small, medium, large, names = ['klein', 'mittel', 'groß']) =>
  [small, medium, large].map((g, i) => [one, many, g, names[i]]);
const spoon = (tl, el) => [...(tl ? [['TL', 'TL', tl]] : []), ['EL', 'EL', el]];
const PIECES = {
  'Apfel': sizes('Apfel', 'Äpfel', 110, 150, 200), 'Banane': sizes('Banane', 'Bananen', 90, 120, 150),
  'Orange': sizes('Orange', 'Orangen', 110, 150, 200), 'Avocado': sizes('Avocado', 'Avocados', 100, 140, 200),
  'Beeren, gemischt': [['Handvoll', 'Handvoll', 60], ['Schale', 'Schalen', 125]], 'Trauben': [['Handvoll', 'Handvoll', 80], ['Traube', 'Trauben', 5]],
  'Tomate': sizes('Tomate', 'Tomaten', 70, 100, 150), 'Gurke': [['Salatgurke', 'Salatgurken', 400], ['Minigurke', 'Minigurken', 100]],
  'Paprika, rot': sizes('Paprika', 'Paprika', 110, 150, 200), 'Karotte': sizes('Karotte', 'Karotten', 60, 90, 130),
  'Zucchini': sizes('Zucchini', 'Zucchini', 150, 200, 300), 'Zwiebel': sizes('Zwiebel', 'Zwiebeln', 40, 60, 100),
  'Champignons': [['Champignon', 'Champignons', 15]], 'Brokkoli': [['Kopf', 'Köpfe', 350], ['Portion', 'Portionen', 200]],
  'Kartoffeln, gekocht': sizes('Kartoffel', 'Kartoffeln', 60, 90, 150), 'Süßkartoffel, gekocht': sizes('Süßkartoffel', 'Süßkartoffeln', 150, 250, 350),
  'Haferflocken': [['Portion', 'Portionen', 60], ['EL', 'EL', 10]],
  'Vollkornbrot': [['Scheibe', 'Scheiben', 50]], 'Brötchen': [['Brötchen', 'Brötchen', 60]], 'Toastbrot': [['Scheibe', 'Scheiben', 30]], 'Tortilla-Wrap': [['Wrap', 'Wraps', 60]],
  'Hähnchenbrust, roh': [['Filet', 'Filets', 150]], 'Hähnchenbrust, gebraten': [['Filet', 'Filets', 130]], 'Putenbrust, roh': [['Schnitzel', 'Schnitzel', 150]],
  'Rindersteak, roh': [['Steak', 'Steaks', 200]], 'Lachs, roh': [['Filet', 'Filets', 125]], 'Kochschinken': [['Scheibe', 'Scheiben', 20]],
  'Thunfisch im eigenen Saft': [['Dose', 'Dosen', 130]], 'Ei': sizes('Ei', 'Eier', 45, 52, 60, ['S', 'M', 'L']),
  'Magerquark': [['Becher', 'Becher', 250], ['EL', 'EL', 30]], 'Skyr natur': [['Portion', 'Portionen', 150], ['EL', 'EL', 30]],
  'Naturjoghurt 3,5 %': [['Becher', 'Becher', 150], ['EL', 'EL', 25]], 'Griechischer Joghurt 10 %': [['Becher', 'Becher', 150], ['EL', 'EL', 30]], 'Hüttenkäse': [['Becher', 'Becher', 200], ['EL', 'EL', 30]],
  'Milch 1,5 %': [['Glas', 'Gläser', 200]], 'Milch 3,5 %': [['Glas', 'Gläser', 200]], 'Haferdrink': [['Glas', 'Gläser', 200]], 'Energydrink': [['Dose', 'Dosen', 250], ['große Dose', 'große Dosen', 500]], 'Chicken Nuggets': [['Stück', 'Stück', 20], ['Portion', 'Portionen', 120]], 'Orangensaft': [['Glas', 'Gläser', 200]],
  'Cola': [['Dose', 'Dosen', 330], ['Glas', 'Gläser', 200]], 'Bier, Pils': [['Flasche', 'Flaschen', 500], ['kleine Flasche', 'kleine Flaschen', 330]], 'Kaffee, schwarz': [['Tasse', 'Tassen', 200]],
  'Gouda': [['Scheibe', 'Scheiben', 30]], 'Mozzarella': [['Kugel', 'Kugeln', 125]], 'Feta': [['Packung', 'Packungen', 200]], 'Tofu natur': [['Block', 'Blöcke', 200]],
  'Butter': spoon(5, 12), 'Erdnussmus': spoon(8, 20), 'Olivenöl': spoon(4, 12), 'Honig': spoon(8, 20),
  'Mandeln': [['Handvoll', 'Handvoll', 25], ['Mandel', 'Mandeln', 1.2]], 'Walnüsse': [['Handvoll', 'Handvoll', 25], ['Walnuss', 'Walnüsse', 5]],
  'Zartbitterschokolade': [['Rippe', 'Rippen', 20], ['Tafel', 'Tafeln', 100]], 'Whey-Proteinpulver': [['Messlöffel', 'Messlöffel', 30]],
  'Kichererbsen, Dose': [['Dose', 'Dosen', 240]], 'Kidneybohnen, Dose': [['Dose', 'Dosen', 250]], 'Tomaten, passiert': [['Packung', 'Packungen', 500]],
};
export const PIECE_NAMES = Object.keys(PIECES);
const asMeasures = (list) => list.map(([one, many, g, size = '']) => ({ one, many, g, size }));
export const measuresOf = (food) => {
  if (Object.hasOwn(PIECES, food.name)) return asMeasures(PIECES[food.name]);
  const portion = ['Portion', 'Portionen', food.portion];
  if (food.pack) return asMeasures([...(food.portion !== food.pack ? [portion] : []), ['Packung', 'Packungen', food.pack]]);
  // Eigene Angabe zur Portion geht vor, sonst aus dem Namen ableiten.
  return (food.portion === 100 && guessMeasures(food)) || asMeasures([portion]);
};
// Bei drei Größen ist „mittel“ bzw. „M“ der Normalfall.
export const defaultMeasure = (list) => list.find((m) => m.size === 'mittel' || m.size === 'M') || list[0];
