import type { SimState, World } from './types';
import { createWorld } from './world';

export const SAVE_KEY = 'saltway.save';
const VERSION = 1;

interface SaveFile {
  v: number;
  savedAt: number;
  s: SimState;
}

export function serialize(w: World, now = Date.now()): string {
  const file: SaveFile = { v: VERSION, savedAt: now, s: w.s };
  return JSON.stringify(file);
}

/** Load a save; returns null if it is missing, corrupt or from an unknown version. */
export function deserialize(text: string | null): { world: World; savedAt: number } | null {
  if (!text) return null;
  try {
    const file = JSON.parse(text) as SaveFile;
    if (file.v !== VERSION || !file.s || file.s.version !== 1) return null;
    const s = file.s;
    const n = s.w * s.h;
    if (![s.tile, s.hard, s.dmg, s.crack].every((a) => Array.isArray(a) && a.length === n)) return null;
    if (!Array.isArray(s.players) || !s.players.length || !Array.isArray(s.buildings)) return null;
    return { world: createWorld(s), savedAt: file.savedAt };
  } catch {
    return null;
  }
}
