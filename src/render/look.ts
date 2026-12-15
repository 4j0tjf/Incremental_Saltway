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
  /** Salt: whether its south front face shows (no salt in front of it). */
  frontFace: boolean;
  topEdge: boolean;
  hardness: number;
  damage: number; // 0..1
  crack: boolean;
}

const isWater = (t: number) => t === T.Sea || t === T.Canal;

function bankOf(t: number, grass: boolean): Bank {
  if (t === T.Salt) return 'salt';
  if (t === T.Flat) return 'flat';
  if (t === T.Ground || t === T.Spring) return grass ? 'grass' : 'ground';
  return null;
}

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
    westEdge: isWater(t) && at(x - 1, y) >= 0 && !isWater(at(x - 1, y)),
    eastEdge: isWater(t) && at(x + 1, y) >= 0 && !isWater(at(x + 1, y)),
    frontFace: t === T.Salt && at(x, y + 1) !== T.Salt,
    topEdge: t === T.Salt && north !== T.Salt,
    hardness: s.hard[k],
    damage: t === T.Salt && s.hard[k] ? s.dmg[k] / s.hard[k] : 0,
    crack: s.crack[k] === 1,
  };
}
