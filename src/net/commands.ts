// What a guest may ask the host to do. The host checks every field before the sim sees it: a command from
// the network is untrusted, and a bad kind or a NaN must never reach `step` and stop the host's game.
import { BUILD_ORDER, UPGRADE_ORDER } from '../sim/data';
import { MOD_LINES, ROLES } from '../sim/market';
import type { Command } from '../sim/step';
import type { Dir } from '../sim/types';

const int = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const GEAR_KEYS = ['edge', 'bag', 'guide'];

/** The command this guest asked for, with its seat written in; or null for anything unknown or out of range. */
export function checkCommand(raw: unknown, pid: number, size: { w: number; h: number }): Command | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  switch (c.t) {
    case 'input': {
      const n = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 4;
      if (!n(c.mx) || !n(c.my) || typeof c.scrape !== 'boolean') return null;
      return { t: 'input', pid, mx: c.mx as number, my: c.my as number, scrape: c.scrape };
    }
    case 'interact': case 'width': case 'post': case 'saleBuy': case 'saleToggle': case 'areaAuto':
      return { t: c.t, pid };
    case 'build':
      if (!BUILD_ORDER.includes(c.kind as never) || !int(c.x, 0, size.w - 1) || !int(c.y, 0, size.h - 1) || !int(c.dir, 0, 3)) return null;
      return { t: 'build', pid, kind: c.kind as never, x: c.x as number, y: c.y as number, dir: c.dir as Dir };
    case 'demolish':
      return int(c.x, 0, size.w - 1) && int(c.y, 0, size.h - 1) ? { t: 'demolish', pid, x: c.x as number, y: c.y as number } : null;
    case 'buy':
      return UPGRADE_ORDER.includes(c.key as never) ? { t: 'buy', pid, key: c.key as never } : null;
    case 'track':
      return int(c.id, 0, 99) ? { t: 'track', pid, id: c.id as number } : null;
    case 'sail':
      return c.to === 'main' || c.to === 'tide' ? { t: 'sail', pid, to: c.to } : null;
    case 'equip':
      return GEAR_KEYS.includes(c.key as string) ? { t: 'equip', pid, key: c.key as never } : null;
    case 'saleKeep':
      return int(c.n, 0, 999) ? { t: 'saleKeep', pid, n: c.n as number } : null;
    case 'hire':
      return int(c.count, 1, 50) ? { t: 'hire', pid, count: c.count as number } : null;
    case 'role':
      return ROLES.includes(c.role as never) && (c.delta === 1 || c.delta === -1) ? { t: 'role', pid, role: c.role as never, delta: c.delta } : null;
    case 'area': {
      const a = c.area as Record<string, unknown> | undefined;
      if (!a || !int(a.x, 0, size.w - 1) || !int(a.y, 0, size.h - 1) || !int(a.w, 1, size.w) || !int(a.h, 1, size.h)) return null;
      return { t: 'area', pid, area: { x: a.x as number, y: a.y as number, w: a.w as number, h: a.h as number } };
    }
    case 'modBuy': case 'modEquip':
      return MOD_LINES.includes(c.line as never) ? { t: c.t, pid, line: c.line as never } : null;
    default:
      return null;
  }
}
