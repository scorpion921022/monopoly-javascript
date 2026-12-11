// Geometría del tablero en unidades 3D (el tablero mide 10 x 10, centrado en el origen).
export const BOARD = 10;
export const CORNER = 1.36;
export const TILE = (BOARD - 2 * CORNER) / 9;
const H = BOARD / 2;

// Rectángulo de la casilla i: { x0, x1, z0, z1, side, cx, cz }. side: 0 abajo, 1 izq., 2 arriba, 3 der., -1 esquina.
export function tileRect(i) {
  let r;
  if (i === 0) r = { x0: H - CORNER, x1: H, z0: H - CORNER, z1: H, side: -1 };
  else if (i < 10) r = { x0: H - CORNER - i * TILE, x1: H - CORNER - (i - 1) * TILE, z0: H - CORNER, z1: H, side: 0 };
  else if (i === 10) r = { x0: -H, x1: -H + CORNER, z0: H - CORNER, z1: H, side: -1 };
  else if (i < 20) r = { x0: -H, x1: -H + CORNER, z0: H - CORNER - (i - 10) * TILE, z1: H - CORNER - (i - 11) * TILE, side: 1 };
  else if (i === 20) r = { x0: -H, x1: -H + CORNER, z0: -H, z1: -H + CORNER, side: -1 };
  else if (i < 30) r = { x0: -H + CORNER + (i - 21) * TILE, x1: -H + CORNER + (i - 20) * TILE, z0: -H, z1: -H + CORNER, side: 2 };
  else if (i === 30) r = { x0: H - CORNER, x1: H, z0: -H, z1: -H + CORNER, side: -1 };
  else r = { x0: H - CORNER, x1: H, z0: -H + CORNER + (i - 31) * TILE, z1: -H + CORNER + (i - 30) * TILE, side: 3 };
  r.cx = (r.x0 + r.x1) / 2;
  r.cz = (r.z0 + r.z1) / 2;
  return r;
}

// Casilla bajo un punto del tablero (x, z), o -1.
export function tileAt(x, z) {
  for (let i = 0; i < 40; i++) {
    const r = tileRect(i);
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return i;
  }
  return -1;
}

// Dónde se para una ficha (desplazada si hay varias en la misma casilla).
export function tokenSpot(i, slot = 0, count = 1) {
  const r = tileRect(i);
  let { cx, cz } = r;
  // En las casillas laterales, la ficha se para en la parte exterior (no tapa la franja de color).
  const push = TILE * 0.18;
  if (r.side === 0) cz += push; else if (r.side === 1) cx -= push; else if (r.side === 2) cz -= push; else if (r.side === 3) cx += push;
  if (i === 10) { cx = r.x0 + 0.32; cz = r.z1 - 0.32; } // "solo de visita" / cárcel en la esquina
  if (count > 1) {
    const d = r.side === -1 ? 0.3 : 0.2;
    const offs = [[-d, -d], [d, d], [d, -d], [-d, d]];
    cx += offs[slot % 4][0];
    cz += offs[slot % 4][1];
  }
  return { x: cx, z: cz };
}
