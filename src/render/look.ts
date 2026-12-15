// Principle 4: work out how a tile connects to its neighbours here, and keep the
// drawing of each case in sprites.ts. Swapping to final 3/4 art only replaces the drawing.
import { T, type SimState } from '../sim/types';

export type Bank = 'ground' | 'grass' | 'salt' | 'flat' | null;

export interface TileLook {
  type: number;
  grass: boolean;
  variant: number; // 0..3, for subtle texture changes
  /** Water: which land is north of it, so the inner wall of that bank shows. */
  northBank: Bank;
  westEdge: boolean;
  eastEdge: boolean;
  /** Water: sides that meet land, N=1 E=2 S=4 W=8. Picks one of the 16 canal tiles. */
  closed: number;
  /** Salt: a crystal cluster stands on hard (3) crust, so hardness shows before the first hit. */
  crystal: boolean;
  /** Salt: whether its south front face shows (no salt in front of it). */
  frontFace: boolean;
  topEdge: boolean;
  hardness: number;
  damage: number; // 0..1
  crack: boolean;
  /** Blue crack: neighbours it runs on to (N=1 E=2 S=4 W=8), so the crack reads as one line. */
  crackLinks: number;
}

const isWater = (t: number) => t === T.Sea || t === T.Canal;

function bankOf(t: number, grass: boolean): Bank {
  if (t === T.Salt) return 'salt';
  if (t === T.Flat) return 'flat';
  if (t === T.Ground || t === T.Spring) return grass ? 'grass' : 'ground';
  return null;
}

/** Off-map counts as open water, so the sea runs on past the edge. */
function closedSides(at: (i: number, j: number) => number, x: number, y: number): number {
  const land = (i: number, j: number) => {
    const t = at(i, j);
    return t >= 0 && !isWater(t);
  };
  return (land(x, y - 1) ? 1 : 0) | (land(x + 1, y) ? 2 : 0) | (land(x, y + 1) ? 4 : 0) | (land(x - 1, y) ? 8 : 0);
}

/** A crack continues into cracked crust, and also into water or scraped ground it has already reached. */
function crackLinks(s: SimState, x: number, y: number): number {
  let m = 0;
  [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy], i) => {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= s.w || ny >= s.h) return;
    const k = ny * s.w + nx;
    if (s.crack[k] === 1 || (s.tile[k] !== T.Salt && s.tile[k] !== T.Ground)) m |= 1 << i;
  });
  return m;
}

const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

export function lookAt(s: SimState, x: number, y: number): TileLook {
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= s.w || j >= s.h ? -1 : s.tile[j * s.w + i]);
  const k = y * s.w + x;
  const t = s.tile[k];
  const grass = y <= 5;
  const north = at(x, y - 1);
  return {
    type: t,
    grass,
    variant: (x * 7 + y * 13) & 3,
    northBank: isWater(t) && north >= 0 && !isWater(north) ? bankOf(north, y - 1 <= 5) : null,
    closed: isWater(t) ? closedSides(at, x, y) : 0,
    crystal: t === T.Salt && s.hard[k] >= 3 && hash(x, y) % 5 < 2,
    westEdge: isWater(t) && at(x - 1, y) >= 0 && !isWater(at(x - 1, y)),
    eastEdge: isWater(t) && at(x + 1, y) >= 0 && !isWater(at(x + 1, y)),
    frontFace: t === T.Salt && at(x, y + 1) !== T.Salt,
    topEdge: t === T.Salt && north !== T.Salt,
    hardness: s.hard[k],
    damage: t === T.Salt && s.hard[k] ? s.dmg[k] / s.hard[k] : 0,
    crack: s.crack[k] === 1,
    crackLinks: s.crack[k] === 1 ? crackLinks(s, x, y) : 0,
  };
}
