// Texturas generadas en canvas: tablero, caras de dados, insignias de fichas, mesa.
import { BOARD, CORNER, TILE, tileRect } from './layout.js';

const INK = '#1d2321';
const PAPER = '#f3eedc';
const FONT = "'Kabel', 'KabelText', 'Arial Black', sans-serif";

export const GROUP_LABEL = {
  brown: 'Marrón', lightblue: 'Celeste', pink: 'Rosa', orange: 'Naranja', red: 'Rojo',
  yellow: 'Amarillo', green: 'Verde', darkblue: 'Azul', station: 'Estación', utility: 'Servicio',
};

function wrap(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function fitText(ctx, text, maxWidth, size, weight = '') {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${FONT}`; s -= 1; } while (ctx.measureText(text).width > maxWidth && s > 6);
}

// --- Iconos vectoriales simples (sin emojis: se ven igual en todos los equipos)
function iconTrain(ctx, s) {
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.roundRect(-s * 0.45, -s * 0.5, s * 0.9, s * 0.8, s * 0.15); ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.fillRect(-s * 0.32, -s * 0.38, s * 0.64, s * 0.28);
  ctx.beginPath(); ctx.arc(-s * 0.22, s * 0.12, s * 0.08, 0, 7); ctx.arc(s * 0.22, s * 0.12, s * 0.08, 0, 7); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = s * 0.08; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-s * 0.3, s * 0.32); ctx.lineTo(-s * 0.45, s * 0.55); ctx.moveTo(s * 0.3, s * 0.32); ctx.lineTo(s * 0.45, s * 0.55); ctx.stroke();
}
function iconBulb(ctx, s) {
  const g = ctx.createRadialGradient(0, -s * 0.15, 1, 0, -s * 0.15, s * 0.5);
  g.addColorStop(0, '#fff8b0'); g.addColorStop(1, '#f2c200');
  ctx.fillStyle = g; ctx.strokeStyle = INK; ctx.lineWidth = s * 0.06;
  ctx.beginPath(); ctx.arc(0, -s * 0.15, s * 0.36, Math.PI * 0.8, Math.PI * 2.2); ctx.lineTo(s * 0.16, s * 0.3); ctx.lineTo(-s * 0.16, s * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.fillRect(-s * 0.17, s * 0.32, s * 0.34, s * 0.16);
}
function iconTap(ctx, s) {
  ctx.fillStyle = '#3b8fd9'; ctx.strokeStyle = INK; ctx.lineWidth = s * 0.06;
  ctx.beginPath(); ctx.moveTo(0, -s * 0.1); ctx.bezierCurveTo(s * 0.35, s * 0.25, s * 0.25, s * 0.5, 0, s * 0.5); ctx.bezierCurveTo(-s * 0.25, s * 0.5, -s * 0.35, s * 0.25, 0, -s * 0.1); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8a959c'; ctx.fillRect(-s * 0.45, -s * 0.5, s * 0.6, s * 0.18); ctx.fillRect(-s * 0.1, -s * 0.5, s * 0.2, s * 0.35);
  ctx.strokeRect(-s * 0.45, -s * 0.5, s * 0.6, s * 0.18);
}
function iconQuestion(ctx, s, color) {
  ctx.fillStyle = color; ctx.font = `${s * 1.1}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = s * 0.08; ctx.strokeStyle = INK; ctx.strokeText('?', 0, 0); ctx.fillText('?', 0, 0);
}
function iconChest(ctx, s) {
  ctx.strokeStyle = INK; ctx.lineWidth = s * 0.06;
  ctx.fillStyle = '#9b5b2a'; ctx.beginPath(); ctx.roundRect(-s * 0.48, -s * 0.15, s * 0.96, s * 0.6, s * 0.06); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#b8743c'; ctx.beginPath(); ctx.moveTo(-s * 0.48, -s * 0.15); ctx.quadraticCurveTo(0, -s * 0.65, s * 0.48, -s * 0.15); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f0c35a'; ctx.fillRect(-s * 0.08, -s * 0.2, s * 0.16, s * 0.22); ctx.strokeRect(-s * 0.08, -s * 0.2, s * 0.16, s * 0.22);
}
function iconDiamond(ctx, s) {
  ctx.fillStyle = '#a7dcf5'; ctx.strokeStyle = INK; ctx.lineWidth = s * 0.06;
  ctx.beginPath(); ctx.moveTo(-s * 0.4, -s * 0.15); ctx.lineTo(-s * 0.2, -s * 0.4); ctx.lineTo(s * 0.2, -s * 0.4); ctx.lineTo(s * 0.4, -s * 0.15); ctx.lineTo(0, s * 0.45); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-s * 0.4, -s * 0.15); ctx.lineTo(s * 0.4, -s * 0.15); ctx.stroke();
}

function drawSideTile(ctx, sq, w, h) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  const pad = w * 0.08;
  let y = -h / 2;
  if (sq.type === 'property') {
    const band = h * 0.22;
    const g = ctx.createLinearGradient(0, y, 0, y + band);
    g.addColorStop(0, shade(sq.color, 0.18)); g.addColorStop(1, sq.color);
    ctx.fillStyle = g;
    ctx.fillRect(-w / 2, y, w, band);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-w / 2, y, w, band * 0.12);
    ctx.strokeStyle = INK; ctx.lineWidth = w * 0.025;
    ctx.beginPath(); ctx.moveTo(-w / 2, y + band); ctx.lineTo(w / 2, y + band); ctx.stroke();
    y += band;
  }
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const nameSize = w * 0.13;
  ctx.font = `${nameSize}px ${FONT}`;
  const lines = wrap(ctx, sq.name.toUpperCase(), w - pad * 2).slice(0, 3);
  lines.forEach((l, k) => {
    fitText(ctx, l, w - pad * 2, nameSize);
    ctx.fillText(l, 0, y + h * 0.05 + k * nameSize * 1.12);
  });
  const iconS = w * 0.5;
  const iconY = sq.type === 'property' ? h * 0.1 : h * 0.08;
  ctx.save(); ctx.translate(0, iconY);
  if (sq.type === 'station') iconTrain(ctx, iconS);
  else if (sq.type === 'utility') (sq.index === 12 ? iconBulb : iconTap)(ctx, iconS);
  else if (sq.type === 'chance') iconQuestion(ctx, iconS * 1.3, '#f28c28');
  else if (sq.type === 'chest') iconChest(ctx, iconS);
  else if (sq.type === 'tax') iconDiamond(ctx, iconS * 0.9);
  ctx.restore();
  if (sq.price) {
    ctx.textBaseline = 'bottom';
    ctx.font = `${w * 0.15}px ${FONT}`;
    ctx.fillText(sq.type === 'tax' ? `PAGA $${sq.price}` : `$${sq.price}`, 0, h / 2 - h * 0.05);
  }
}

function drawCorner(ctx, sq, s) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  if (sq.type === 'go') {
    ctx.save(); ctx.rotate(-Math.PI / 4);
    ctx.font = `${s * 0.11}px ${FONT}`; ctx.fillText('COBRA $200 AL PASAR', 0, -s * 0.28);
    ctx.font = `${s * 0.26}px ${FONT}`; ctx.fillStyle = '#d7262e'; ctx.fillText('SALIDA', 0, -s * 0.05);
    ctx.fillStyle = '#d7262e';
    ctx.beginPath(); ctx.moveTo(s * 0.32, s * 0.2); ctx.lineTo(-s * 0.15, s * 0.2); ctx.lineTo(-s * 0.15, s * 0.1); ctx.lineTo(-s * 0.38, s * 0.27); ctx.lineTo(-s * 0.15, s * 0.44); ctx.lineTo(-s * 0.15, s * 0.34); ctx.lineTo(s * 0.32, s * 0.34); ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (sq.type === 'jail') {
    const b = s * 0.64; // celda en la esquina interior
    ctx.fillStyle = '#f28c28'; ctx.fillRect(s / 2 - b, -s / 2, b, b);
    ctx.strokeStyle = INK; ctx.lineWidth = s * 0.015; ctx.strokeRect(s / 2 - b, -s / 2, b, b);
    ctx.save(); ctx.translate(s / 2 - b / 2, -s / 2 + b / 2); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = INK; ctx.font = `${s * 0.11}px ${FONT}`; ctx.fillText('CÁRCEL', 0, -b * 0.32);
    ctx.fillStyle = '#fff3d6'; ctx.fillRect(-b * 0.3, -b * 0.18, b * 0.6, b * 0.42);
    ctx.fillStyle = INK; for (let k = -2; k <= 2; k++) ctx.fillRect(k * b * 0.12 - b * 0.02, -b * 0.18, b * 0.04, b * 0.42);
    ctx.restore();
    ctx.fillStyle = INK; ctx.font = `${s * 0.085}px ${FONT}`;
    ctx.save(); ctx.translate(-s * 0.4, s * 0.02); ctx.rotate(Math.PI / 2); ctx.fillText('SOLO DE', 0, 0); ctx.restore();
    ctx.save(); ctx.translate(-s * 0.02, s * 0.4); ctx.fillText('VISITA', 0, 0); ctx.restore();
  } else if (sq.type === 'parking') {
    ctx.save(); ctx.rotate(Math.PI * 0.75);
    ctx.font = `${s * 0.12}px ${FONT}`; ctx.fillText('PARKING', 0, -s * 0.3); ctx.fillText('GRATIS', 0, s * 0.32);
    ctx.fillStyle = '#2a8bd8'; ctx.beginPath(); ctx.arc(0, 0, s * 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `${s * 0.26}px ${FONT}`; ctx.fillText('P', 0, s * 0.015);
    ctx.restore();
  } else if (sq.type === 'gotojail') {
    ctx.save(); ctx.rotate(-Math.PI * 0.75);
    ctx.font = `${s * 0.12}px ${FONT}`; ctx.fillText('VE A LA', 0, -s * 0.3); ctx.fillText('CÁRCEL', 0, s * 0.32);
    ctx.fillStyle = '#1f4fa8'; ctx.beginPath(); ctx.arc(0, 0, s * 0.19, 0, 7); ctx.fill();
    ctx.strokeStyle = '#f0c35a'; ctx.lineWidth = s * 0.03; ctx.stroke();
    ctx.fillStyle = '#f0c35a'; ctx.font = `${s * 0.2}px ${FONT}`; ctx.fillText('★', 0, s * 0.01);
    ctx.restore();
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v + 255 * amt)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

export function makeBoardCanvas(board, size = 2048) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const k = size / BOARD;
  const P = (v) => (v + BOARD / 2) * k;

  // Centro: tapete crema con viñeta y patrón suave
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.7);
  g.addColorStop(0, '#e7f1df'); g.addColorStop(1, '#bcd3b4');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  ctx.save();
  ctx.globalAlpha = 0.06; ctx.strokeStyle = '#1d4d33'; ctx.lineWidth = 2;
  for (let d = -size; d < size * 2; d += size / 48) { ctx.beginPath(); ctx.moveTo(d, 0); ctx.lineTo(d - size, size); ctx.stroke(); }
  ctx.restore();

  // Título central
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(-Math.PI / 4);
  const tw = size * 0.52, th = size * 0.12;
  ctx.fillStyle = '#c8202a';
  ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = size * 0.01; ctx.shadowOffsetY = size * 0.004;
  ctx.beginPath(); ctx.roundRect(-tw / 2, -th / 2, tw, th, th * 0.18); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#fff'; ctx.lineWidth = size * 0.005;
  ctx.beginPath(); ctx.roundRect(-tw / 2 + size * 0.008, -th / 2 + size * 0.008, tw - size * 0.016, th - size * 0.016, th * 0.14); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  fitText(ctx, 'MONOPOLY', tw * 0.86, th * 0.62);
  ctx.fillText('MONOPOLY', 0, th * 0.04);
  ctx.fillStyle = '#1d4d33'; ctx.font = `${th * 0.32}px ${FONT}`;
  ctx.fillText('L · A · N', 0, th * 0.95);
  ctx.restore();

  // Huecos de los mazos
  const deckSpot = (cx, cz, rot, label, color) => {
    ctx.save(); ctx.translate(P(cx), P(cz)); ctx.rotate(rot);
    const w = 1.5 * k, h = 0.95 * k;
    ctx.setLineDash([k * 0.08, k * 0.06]); ctx.strokeStyle = color; ctx.lineWidth = k * 0.025;
    ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, k * 0.08); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = color; ctx.font = `${k * 0.16}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(label, 0, h / 2 + k * 0.06);
    ctx.restore();
  };
  deckSpot(-1.75, -1.75, Math.PI * 0.75, 'SUERTE', '#c76a12');
  deckSpot(1.75, 1.75, -Math.PI / 4, 'ARCA COMUNAL', '#1f6fb5');

  // Casillas
  for (const sq of board) {
    const r = tileRect(sq.index);
    const x0 = P(r.x0), x1 = P(r.x1), z0 = P(r.z0), z1 = P(r.z1);
    ctx.save();
    ctx.translate((x0 + x1) / 2, (z0 + z1) / 2);
    if (r.side === -1) {
      drawCorner(ctx, sq, CORNER * k);
    } else {
      ctx.rotate([0, Math.PI / 2, Math.PI, -Math.PI / 2][r.side]);
      drawSideTile(ctx, sq, TILE * k, CORNER * k);
    }
    ctx.restore();
  }
  // Líneas de separación
  ctx.strokeStyle = INK;
  ctx.lineWidth = size * 0.0016;
  for (let i = 0; i < 40; i++) {
    const r = tileRect(i);
    ctx.strokeRect(P(r.x0), P(r.z0), (r.x1 - r.x0) * k, (r.z1 - r.z0) * k);
  }
  ctx.lineWidth = size * 0.004;
  ctx.strokeRect(P(-BOARD / 2 + CORNER), P(-BOARD / 2 + CORNER), (BOARD - 2 * CORNER) * k, (BOARD - 2 * CORNER) * k);
  ctx.strokeRect(size * 0.002, size * 0.002, size * 0.996, size * 0.996);
  return cv;
}

// Cara de dado con puntos (marfil, puntos rojo oscuro)
export function makeDieFace(n, size = 256) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(size * 0.35, size * 0.3, size * 0.1, size / 2, size / 2, size * 0.75);
  g.addColorStop(0, '#fffdf6'); g.addColorStop(1, '#e9e1cc');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  const d = size * 0.26;
  for (const [x, y] of P[n]) {
    const cx = size / 2 + x * d, cy = size / 2 + y * d, r = n === 1 ? size * 0.12 : size * 0.085;
    const pg = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    pg.addColorStop(0, n === 1 ? '#e0353c' : '#3a3a3a'); pg.addColorStop(1, n === 1 ? '#8e0f15' : '#0d0d0d');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  }
  return cv;
}

// Insignia redonda con la ficha pixel-art del juego original
export function makeBadge(img, color, size = 256) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const r = size / 2 - 8;
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#fbf7ea'; ctx.beginPath(); ctx.arc(size / 2, size / 2, r, 0, 7); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 14; ctx.strokeStyle = color; ctx.stroke();
  if (img) ctx.drawImage(img, size * 0.17, size * 0.17, size * 0.66, size * 0.66);
  return cv;
}

// Tapete de la mesa (fieltro con ruido)
export function makeFeltCanvas(size = 512) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#145a3c'; ctx.fillRect(0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 22;
    img.data[i] += n * 0.6; img.data[i + 1] += n; img.data[i + 2] += n * 0.7;
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// Madera para el canto del tablero
export function makeWoodCanvas(w = 512, h = 64) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#6b3d1f'); g.addColorStop(1, '#3d2110');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 0.18;
  for (let k = 0; k < 40; k++) {
    ctx.strokeStyle = Math.random() > 0.5 ? '#2a1408' : '#8a5530';
    ctx.lineWidth = Math.random() * 2 + 0.5;
    ctx.beginPath();
    const y = Math.random() * h;
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.02 + k) * 3);
    ctx.stroke();
  }
  return cv;
}
