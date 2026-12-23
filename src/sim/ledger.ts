// The purchase ledger: who spent what on what, newest last (docs/requests/01-prototype.md 01-4, issue "구매 장부").
// Kept inside the saved state so it travels with the room's record and with the save file. Only money that a
// command moved is written here; the dock sales have their own sales ledger in market.ts.
import { BUILD, UPGRADES } from './data';
import { MODS, SALE_TIERS } from './market';
import type { Command } from './step';
import type { SimState, World } from './types';

export interface Purchase {
  /** 1, 2, 3 … never reused inside one archipelago. */
  n: number;
  /** Sim time of the confirmation. */
  at: number;
  /** Who gave the command. */
  pid: number;
  what: string;
  /** Negative for a purchase, positive for a refund (demolishing gives the price back). */
  amount: number;
}

/** How many are kept: the latest ones, so the save and the wire stay small. */
export const PURCHASE_MAX = 50;

/** Commands that can move money. */
const MONEY_COMMANDS = new Set<Command['t']>(['buy', 'saleBuy', 'hire', 'modBuy', 'build', 'demolish']);
export const movesMoney = (c: Command) => MONEY_COMMANDS.has(c.t);

/** What a command is about to change, read before it runs (a demolished building is gone afterwards). */
export interface Before {
  money: number;
  workers: number;
  name: string;
}

export function before(w: World, c: Command): Before {
  const s = w.s;
  let name = '';
  if (c.t === 'demolish') {
    const b = s.buildings.find((o) => c.x >= o.x && c.x < o.x + o.w && c.y >= o.y && c.y < o.y + o.h);
    if (b && b.kind !== 'dock') name = BUILD[b.kind].name;
  }
  return { money: s.money, workers: s.market.workers.length, name };
}

/** Write one entry if the command really moved money. */
export function record(w: World, c: Command, b: Before) {
  const s = w.s;
  const amount = s.money - b.money;
  if (!amount) return;
  let what = '';
  switch (c.t) {
    case 'buy':
      what = `${UPGRADES[c.key].name} ${s.upgrades[c.key]}단계`;
      break;
    case 'saleBuy':
      what = `정기 판매 · ${SALE_TIERS[s.market.sale - 1]?.name ?? `${s.market.sale}단계`}`;
      break;
    case 'hire':
      what = `염전 일꾼 ${s.market.workers.length - b.workers}명 고용`;
      break;
    case 'modBuy':
      what = `${MODS[c.line].name} 개조 ${s.market.mods[c.line]}단계`;
      break;
    case 'build':
      what = `${BUILD[c.kind].name} 설치`;
      break;
    case 'demolish':
      what = `${b.name || '설비'} 철거 환급`;
      break;
    default:
      return;
  }
  const list = s.purchases;
  const n = (list[list.length - 1]?.n ?? 0) + 1;
  list.push({ n, at: s.time, pid: c.pid, what, amount });
  if (list.length > PURCHASE_MAX) list.splice(0, list.length - PURCHASE_MAX);
}

/** Saves and records from before the ledger start with an empty one; anything malformed is dropped. */
export function normalizePurchases(s: SimState) {
  const raw = (s as { purchases?: unknown }).purchases;
  const out: Purchase[] = [];
  if (Array.isArray(raw)) {
    for (const r of raw as Partial<Purchase>[]) {
      if (!r || typeof r.what !== 'string' || !Number.isFinite(r.amount) || !Number.isFinite(r.at) || !Number.isInteger(r.pid) || !Number.isInteger(r.n)) continue;
      out.push({ n: r.n as number, at: r.at as number, pid: r.pid as number, what: r.what.slice(0, 40), amount: r.amount as number });
    }
  }
  s.purchases = out.slice(-PURCHASE_MAX);
}

/** The sum of the spending in the kept entries, as a positive number. */
export const spentTotal = (list: Purchase[]) => list.reduce((a, p) => a + (p.amount < 0 ? -p.amount : 0), 0);
