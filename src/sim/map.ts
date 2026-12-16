import { POOLS, postSolid } from './post';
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

/** Village props (design/art/village.svg), by cell. */
export const PROP = { fence: 0, post: 1, fenceL: 2, fenceR: 3, cornerL: 4, cornerR: 5, flowers: 6, bush: 7, garden: 8, rock: 9, sign: 10, lamp: 11 } as const;

/**
 * 흰부두 village along the north strip and the coast path (boards 11, 18, 23): houses behind a fence,
 * trees, a garden, lamps, flowers by the road, crates by the path and a boat beside the pier.
 * It never changes, so loading a save lays it out again.
 */
export function villageDecor(): Decor[] {
  const out: Decor[] = [];
  const add = (kind: Decor['kind'], x: number, y: number, w = 1, h = 1, variant = 0) => out.push({ kind, x, y, w, h, variant });
  add('house', 7, 2, 4, 2, 0);
  add('house', 20, 2, 4, 2, 1);
  add('house', 37, 2, 3, 2, 0);
  add('house', 48, 2, 3, 2, 1);
  // The red-roof house's mailbox stands in its fence (letter 01, board 28).
  add('post', 11, 4, 1, 1, 0);
  ([[13, 2, 1], [27, 2, 1], [31, 3, 0], [34, 2, 1], [43, 3, 0], [45, 2, 1], [54, 3, 0], [57, 2, 1], [61, 3, 0]] as const)
    .forEach(([x, y, v]) => add('tree', x, y, 1, 1, v));
  add('prop', 25, 3, 1, 1, PROP.garden);
  add('prop', 26, 3, 1, 1, PROP.garden);
  add('prop', 41, 3, 1, 1, PROP.garden);
  // Fences in front of the houses, with lamps in the gaps.
  // The fence leaves x 14–18 open: the lot where the mailbox and then the post office stand (board 34).
  for (const [a, b] of [[6, 13], [20, 30], [36, 42], [47, 52]]) {
    for (let x = a; x <= b; x++) if (x !== 11) add('prop', x, 4, 1, 1, x === a ? PROP.fenceL : x === b ? PROP.fenceR : PROP.fence);
  }
  for (const x of [19, 33, 45]) add('prop', x, 4, 1, 1, PROP.lamp);
  for (const x of [8, 14, 23, 28, 39, 50, 58]) add('prop', x, 5, 1, 1, PROP.flowers);
  add('prop', 60, 4, 1, 1, PROP.bush);
  add('prop', 35, 4, 1, 1, PROP.bush);
  // The coast path down to the pier.
  add('crate', 5, 4, 1, 1, 2);
  add('crate', 3, 13, 1, 1, 0);
  add('crate', 3, 12, 1, 1, 1);
  add('prop', 4, 15, 1, 1, PROP.sign);
  add('crate', 4, 24, 1, 1, 1);
  add('prop', 3, 30, 1, 1, PROP.rock);
  add('prop', 4, 36, 1, 1, PROP.rock);
  add('boat', 0, 22, 2, 1, 0);
  return out;
}

/** Decor the player walks through: flowers, Morae and the envelope on the ground. */
export const decorSolid = (o: Decor) => !(o.kind === 'prop' && o.variant === PROP.flowers) && postSolid(o);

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
  // Two pools by the coast path, four salt tiles apart (letter 02).
  for (const [px, py] of POOLS) set(px, py, T.Canal);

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

  const decor = villageDecor();

  return { w, h, tile, hard, dmg, crack, decor };
}
