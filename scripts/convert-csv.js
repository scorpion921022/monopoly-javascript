// Convierte los CSV del proyecto original (jayanthh71/monopoly) a JSON.
// Uso: node scripts/convert-csv.js   (lee original/*.csv, escribe data/*.json)
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, 'original', f), 'utf8');

// Parser CSV mínimo con soporte de comillas.
function parseCsv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = [];
    let cur = '', quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') quoted = !quoted;
      else if (ch === ',' && !quoted) { cells.push(cur); cur = ''; }
      else cur += ch;
    }
    cells.push(cur);
    rows.push(cells);
  }
  return rows;
}
const nums = (s) => s.match(/-?\d+(\.\d+)?/g).map(Number);
const pct = (v) => Math.round((v / 720) * 1000) / 10;

const GROUP_COLORS = {
  brown: '#874b37', lightblue: '#aaddf0', pink: '#d93a96', orange: '#f7941d',
  red: '#ed1b24', yellow: '#fef200', green: '#1fb25a', darkblue: '#0072bb',
  station: '#1b1b1b', utility: '#7f8c8d',
};
const TYPES = {
  'Go': 'go', 'Community Chest': 'chest', 'Chance': 'chance', 'Tax': 'tax',
  'Jail': 'jail', 'Go to Jail': 'gotojail', 'Free Parking': 'parking',
  'Station': 'station', 'Utility': 'utility',
};

// Nombres en español para las casillas especiales y textos de cartas.
const LABELS = {
  'Go': 'Salida', 'Community Chest': 'Arca Comunal', 'Chance': 'Suerte', 'Income Tax': 'Impuesto sobre la renta',
  'Jail': 'Cárcel', 'Free Parking': 'Parking gratis', 'Go to Jail': 'Ve a la cárcel', 'Super Tax': 'Impuesto de lujo',
  'Electric Company': 'Compañía eléctrica', 'Water Works': 'Compañía de aguas',
};
const CARD_TEXT = {
  'Speeding fine $50': 'Multa por exceso de velocidad. Paga $50',
  'Pay $150': 'Paga $150',
  'Collect $30': 'Cobra $30',
  'Bank pays you $100': 'El banco te paga $100',
  'Pay each player $50': 'Paga $50 a cada jugador',
  'Advance to Go.': 'Avanza hasta la Salida.',
  'Doctor’s fee. Pay $150': 'Honorarios del médico. Paga $150',
  'Pay hospital fees of $50': 'Paga $50 de gastos de hospital',
  'Pay $20': 'Paga $20',
  'Pay school fees of $200': 'Paga $200 de matrícula escolar',
  'Recieve $70': 'Recibe $70',
  'You inherit $150': 'Heredas $150',
  'Collect $100': 'Cobra $100',
  'Recieve $50': 'Recibe $50',
};

const hitboxes = {};
for (const [rect, idx, color] of parseCsv(read('propertycards.csv'))) {
  const [a, b, c, d] = nums(rect);
  hitboxes[Number(idx) - 1] = {
    hitbox: { x1: pct(Math.min(a, c)), y1: pct(Math.min(b, d)), x2: pct(Math.max(a, c)), y2: pct(Math.max(b, d)) },
    color,
  };
}

const board = parseCsv(read('properties.csv')).map(([name, price, colour, coords], index) => {
  const [x, y] = nums(coords);
  const type = TYPES[colour] || 'property';
  const sq = { index, name: LABELS[name] || name, type, price: Number(price), token: { x: pct(x), y: pct(y) } };
  if (type === 'property') sq.group = colour.toLowerCase().replace(/\s+/g, '');
  if (type === 'station') sq.group = 'station';
  if (type === 'utility') sq.group = 'utility';
  if (sq.group) sq.color = GROUP_COLORS[sq.group];
  if (hitboxes[index]) sq.hitbox = hitboxes[index].hitbox;
  return sq;
});

const cards = { chance: [], chest: [] };
parseCsv(read('cards.csv')).forEach(([deck, kind, value, text]) => {
  const card = { kind, text: CARD_TEXT[text] || text };
  if (kind === 'move') card.to = 0; else card.amount = Number(value);
  (deck === 'c' ? cards.chance : cards.chest).push(card);
});
cards.chance.forEach((c, i) => (c.id = i));
cards.chest.forEach((c, i) => (c.id = i));

fs.writeFileSync(path.join(root, 'data/board.json'), JSON.stringify(board, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'data/cards.json'), JSON.stringify(cards, null, 2) + '\n');
console.log(`board.json: ${board.length} casillas · cards.json: ${cards.chance.length} Suerte, ${cards.chest.length} Arca`);
