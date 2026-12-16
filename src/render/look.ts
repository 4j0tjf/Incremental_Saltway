// Principle 4: work out how a tile connects to its neighbours here, and keep the
// drawing of each case in sprites.ts. Swapping to final 3/4 art only replaces the drawing.
import { T, type SimState } from '../sim/types';

export type Bank = 'ground' | 'grass' | 'salt' | 'flat' | null;

/** Village ground by row: grass behind the houses, mixed under the fences, sand on the road and islands. */
export type Field = 'grass' | 'mixed' | 'sand';

export interface TileLook {
  type: number;
  field: Field;
  variant: number; // 0..3, picks a sheet variant from the tile hash
  /** Water and scraped flats: which land is north of it, so the inner wall of that bank shows. */
  northBank: Bank;
  westEdge: boolean;
  eastEdge: boolean;
  /** Water: sides that meet land, N=1 E=2 S=4 W=8. Picks one of the 16 canal tiles. */
  closed: number;
  /** Salt: a crystal cluster stands on hard (3) crust, so hardness shows before the first hit. */
  crystal: boolean;
  /** Ground: sides that meet salt crust, N=1 E=2 S=4 W=8. Picks one of the 16 sand edges (design/art/ground.svg). */
  saltSides: number;
  hardness: number;
  damage: number; // 0..1
  crack: boolean;
  /** Blue crack: neighbours it runs on to (N=1 E=2 S=4 W=8), so the crack reads as one line. */
  crackLinks: number;
}

const isWater = (t: number) => t === T.Sea || t === T.Canal;

export const fieldAt = (y: number): Field => (y <= 3 ? 'grass' : y === 4 ? 'mixed' : 'sand');

function bankOf(t: number, y: number): Bank {
  if (t === T.Salt) return 'salt';
  if (t === T.Flat) return 'flat';
  if (t === T.Ground || t === T.Spring) return fieldAt(y) === 'sand' ? 'ground' : 'grass';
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
  const north = at(x, y - 1);
  const ground = t === T.Ground || t === T.Spring;
  const salt = (i: number, j: number) => at(i, j) === T.Salt;
  return {
    type: t,
    field: fieldAt(y),
    variant: (hash(x, y) >>> 3) & 3,
    northBank: (isWater(t) || t === T.Flat) && north >= 0 && !isWater(north) ? bankOf(north, y - 1) : null,
    closed: isWater(t) ? closedSides(at, x, y) : 0,
    crystal: t === T.Salt && s.hard[k] >= 3 && hash(x, y) % 5 < 2,
    westEdge: isWater(t) && at(x - 1, y) >= 0 && !isWater(at(x - 1, y)),
    eastEdge: isWater(t) && at(x + 1, y) >= 0 && !isWater(at(x + 1, y)),
    saltSides: ground ? (salt(x, y - 1) ? 1 : 0) | (salt(x + 1, y) ? 2 : 0) | (salt(x, y + 1) ? 4 : 0) | (salt(x - 1, y) ? 8 : 0) : 0,
    hardness: s.hard[k],
    damage: t === T.Salt && s.hard[k] ? s.dmg[k] / s.hard[k] : 0,
    crack: s.crack[k] === 1,
    crackLinks: s.crack[k] === 1 ? crackLinks(s, x, y) : 0,
  };
}
