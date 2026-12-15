import { T, type Decor, type SimState } from './types';

export const MAP_W = 64;
export const MAP_H = 40;

/** The 흰부두 (White Wharf) dock, where the player starts and sells by hand. */
export const DOCK = { x: 1, y: 18, w: 2, h: 3 };
export const START = { x: 2.5, y: 19.5 };

/** Deterministic hash in [0, 1). */
export function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

type Rect = [number, number, number, number]; // x, y, w, h

// Ground islands inside the salt field, where factories can stand.
const ISLANDS: Rect[] = [
  [8, 20, 6, 4], // A: next to the first canal, room for a press, wheel and shipper
  [17, 12, 5, 5], // B: first salt spring
  [27, 24, 6, 5], // C
  [40, 15, 7, 6], // D
  [50, 9, 6, 6], // E: second salt spring
  [33, 33, 5, 4], // F
];
const SPRINGS: [number, number][] = [
  [17, 15],
  [52, 12],
];

/**
 * The blue crack: a guaranteed hardness-1 path from the dock to the first spring
 * (GDD 17: a 1-wide path of hardness 1 always exists; GDD 18: the first crack is within 12 tiles).
 */
function crackPath(): [number, number][] {
  const out: [number, number][] = [];
  for (let x = 3; x <= 16; x++) out.push([x, 19]);
  for (let y = 18; y >= 13; y--) out.push([16, y]);
  return out;
}

export function generateMap(seed: number): Pick<SimState, 'w' | 'h' | 'tile' | 'hard' | 'dmg' | 'crack' | 'decor'> {
  const w = MAP_W;
  const h = MAP_H;
  const n = w * h;
  const tile = new Array<number>(n).fill(T.Salt);
  const hard = new Array<number>(n).fill(0);
  const dmg = new Array<number>(n).fill(0);
  const crack = new Array<number>(n).fill(0);
  const set = (x: number, y: number, t: number) => {
    tile[y * w + x] = t;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x <= 2) set(x, y, T.Sea);
      else if (y <= 5) set(x, y, T.Ground); // village strip along the north
      else if (x <= 4 && (y <= 16 || y >= 23)) set(x, y, T.Ground); // coast path
    }
  }
  for (const [rx, ry, rw, rh] of ISLANDS) {
    for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) set(x, y, T.Ground);
  }
  for (const [sx, sy] of SPRINGS) set(sx, sy, T.Spring);

  // Hardness grows with distance from the dock (GDD 17: average 1 in the first region, some 2 and 3).
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (tile[i] !== T.Salt) continue;
      const d = Math.hypot(x - DOCK.x - 1, y - DOCK.y - 1);
      const r = hash(x, y, seed);
      hard[i] = d < 14 ? 1 : d < 28 ? (r < 0.75 ? 1 : 2) : r < 0.2 ? 1 : r < 0.85 ? 2 : 3;
    }
  }
  for (const [x, y] of crackPath()) {
    const i = y * w + x;
    if (tile[i] === T.Salt) {
      hard[i] = 1;
      crack[i] = 1;
    }
  }

  const decor: Decor[] = [
    { kind: 'house', x: 7, y: 1, w: 4, h: 2, variant: 0 },
    { kind: 'house', x: 20, y: 1, w: 4, h: 2, variant: 1 },
    { kind: 'house', x: 37, y: 1, w: 3, h: 2, variant: 0 },
  ];
  const trees: [number, number][] = [
    [13, 2], [15, 4], [26, 3], [30, 1], [33, 4], [44, 2], [47, 4], [52, 1], [57, 3], [61, 2], [5, 3],
  ];
  trees.forEach(([x, y], i) => decor.push({ kind: 'tree', x, y, w: 1, h: 1, variant: i % 2 }));
  decor.push({ kind: 'crate', x: 3, y: 13, w: 1, h: 1, variant: 0 }, { kind: 'crate', x: 4, y: 24, w: 1, h: 1, variant: 1 });

  return { w, h, tile, hard, dmg, crack, decor };
}
