import { describe, expect, it } from 'vitest';
import { GOAL_BRICKS, hitInterval, saltPay, upgradeCost, walkSpeed, type UpgradeKey } from '../src/sim/data';
import { dockQuote, hireCost, inSaleZone, MOD_COST, prismBonus, rushHit, SALE_TIERS } from '../src/sim/market';
import { deserialize, serialize } from '../src/sim/save';
import { step, type Command } from '../src/sim/step';
import { T, type Dir, type World } from '../src/sim/types';
import { capacity, createWorld, hitTime, idx, newPlayer } from '../src/sim/world';

const run = (w: World, ticks: number, first: Command[] = []) => {
  for (let i = 0; i < ticks; i++) step(w, i === 0 ? first : []);
};
const hold = (scrape: boolean, pid = 1): Command => ({ t: 'input', pid, mx: 0, my: 0, scrape });
const buy = (key: UpgradeKey): Command => ({ t: 'buy', pid: 1, key });
const tileAt = (w: World, x: number, y: number) => w.s.tile[idx(w.s, x, y)];
const setSalt = (w: World, x: number, y: number, hard: number, dmg = 0) => {
  const k = idx(w.s, x, y);
  w.s.tile[k] = T.Salt;
  w.s.hard[k] = hard;
  w.s.dmg[k] = dmg;
};
/** Island A south of the dock, facing north at the row of hardness-1 salt (8, 19). */
function onIsland(face: Dir = 0) {
  const w = createWorld();
  Object.assign(w.s.players[0], { x: 8.5, y: 20.5, face });
  step(w); // leaves the dock: inDock follows the feet
  w.events.length = 0;
  return w;
}
/** Walking into the sale zone this tick, as if from outside. */
const walkIn = (w: World, pid = 1) => {
  const p = w.s.players.find((o) => o.id === pid)!;
  p.inDock = false;
  Object.assign(p, { x: 2.5, y: 19.5 });
};

describe('dock-entry sale (GDD 37)', () => {
  it('walking in with 10 salt pays 20 once; standing inside or reloading pays nothing more', () => {
    const w = createWorld();
    const p = w.s.players[0];
    expect(inSaleZone(p)).toBe(true);
    p.inv.salt = 10;
    run(w, 5); // started on the dock: not an entry
    expect(w.s.money).toBe(0);
    walkIn(w);
    step(w);
    expect(w.s.money).toBe(20);
    expect(w.events.filter((e) => e.type === 'sale')).toHaveLength(1);
    expect(w.events.some((e) => e.type === 'firstSale')).toBe(true);
    // E then buys speed and the periodic sale with nothing left.
    step(w, [buy('speed'), { t: 'saleBuy', pid: 1 }]);
    expect(w.s.money).toBe(0);
    expect(w.s.goal).toBe(2);
    // More salt while still inside, and a reload on the dock: no sale.
    p.inv.salt = 6;
    run(w, 3, [{ t: 'saleToggle', pid: 1 }]);
    const b = deserialize(serialize(w, 0))!.world;
    run(b, 3);
    expect(b.s.money).toBe(0);
    // Out and back in sells the new load.
    Object.assign(b.s.players[0], { x: 1.5, y: 15.5 });
    step(b);
    walkIn(b);
    step(b);
    expect(b.s.money).toBe(12);
    expect(b.s.market.ledger.dock).toBe(32);
  });

  it('hands bricks to the public delivery first and keeps the salt set aside', () => {
    const w = createWorld();
    const p = w.s.players[0];
    w.s.stats.delivered = GOAL_BRICKS - 2;
    Object.assign(p.inv, { salt: 10, brick: 5 });
    w.s.recovery.salt = 3;
    p.sell.keep = 4;
    walkIn(w);
    step(w);
    expect(w.s.stats.delivered).toBe(GOAL_BRICKS);
    // 3 bricks at 6, 6 + 3 salt at 2.
    expect(w.s.money).toBe(18 + 18);
    expect(p.inv).toMatchObject({ salt: 4, brick: 0 });
    expect(w.s.recovery.salt).toBe(0);
  });

  it('an entry just before the 5-second sale takes the salt only once', () => {
    const w = createWorld();
    const p = w.s.players[0];
    w.s.money = 10;
    step(w, [{ t: 'saleBuy', pid: 1 }]);
    expect(p.sell.left).toBeCloseTo(4.9); // the buying tick already ran
    run(w, 48);
    p.inv.salt = 10;
    walkIn(w);
    run(w, 3);
    expect(w.s.money).toBe(20);
    expect(w.s.market.ledger).toMatchObject({ dock: 20, sale: 0 });
  });
});

describe('periodic sale (GDD 37)', () => {
  it('sells one period after buying, keeps the share of the period on a faster tier, and pauses when off', () => {
    const w = onIsland();
    const p = w.s.players[0];
    w.s.money = 30;
    step(w, [{ t: 'saleBuy', pid: 1 }]);
    p.inv.salt = 12;
    p.sell.keep = 2;
    run(w, 20); // 2 s of 5
    expect(w.s.money).toBe(20);
    step(w, [{ t: 'saleBuy', pid: 1 }]); // 3 s period: 60% left of it
    expect(w.s.market.sale).toBe(2);
    expect(p.sell.left).toBeCloseTo((2.9 / 5) * 3 - 0.1);
    step(w, [{ t: 'saleToggle', pid: 1 }]);
    run(w, 30);
    expect(p.inv.salt).toBe(12);
    step(w, [{ t: 'saleToggle', pid: 1 }]);
    run(w, 17);
    expect(p.inv.salt).toBe(2);
    expect(w.s.money).toBe(20);
    expect(w.s.market.ledger.sale).toBe(20);
    expect(w.s.stats.firstAutoSale).toBe(false); // only the shipper counts (GDD 37)
  });

  it('prices five tiers from 10 to 160 won', () => {
    expect(SALE_TIERS.map((t) => t.cost)).toEqual([10, 20, 40, 80, 160]);
    expect(SALE_TIERS.map((t) => t.period)).toEqual([5, 3, 2, 1, 0.5]);
  });
});

describe('salt workers (GDD 37)', () => {
  it('costs 10 + 2n, 580 won for all twenty', () => {
    expect([1, 5, 10, 15, 20].map((n) => hireCost(0, n).cost)).toEqual([10, 70, 190, 360, 580]);
    expect(hireCost(18, 5)).toEqual({ n: 2, cost: 46 + 48 });
  });

  it('two players hiring the 20th together pay 48 once', () => {
    const w = createWorld();
    w.s.players.push(newPlayer(2));
    w.s.money = 2000;
    step(w, [{ t: 'hire', pid: 1, count: 19 }]);
    expect(w.s.market.workers).toHaveLength(19);
    const before = w.s.money;
    step(w, [{ t: 'hire', pid: 1, count: 1 }, { t: 'hire', pid: 2, count: 1 }]);
    expect(w.s.market.workers).toHaveLength(20);
    expect(before - w.s.money).toBe(48);
    step(w, [{ t: 'hire', pid: 1, count: 5 }]);
    expect(w.s.money).toBe(before - 48);
  });

  it('two dolls and the player share 7 dropped salt without making more', () => {
    const w = createWorld();
    const p = w.s.players[0];
    w.s.money = 22;
    w.s.drops.push({ x: 0, y: 15, n: 7 });
    // 수거 전담: mixed dolls would also dig now, which makes salt (GDD 37).
    step(w, [{ t: 'hire', pid: 1, count: 2 }, { t: 'role', pid: 1, role: 'collect', delta: 1 }, { t: 'role', pid: 1, role: 'collect', delta: 1 }]);
    expect(w.s.market.workers.map((o) => o.role)).toEqual(['collect', 'collect']);
    const sold = () => w.s.market.ledger.crew / 2;
    for (let i = 0; i < 150; i++) {
      step(w);
      const total = p.inv.salt + w.s.market.workers.reduce((a, o) => a + o.load, 0) + w.s.drops.reduce((a, d) => a + d.n, 0) + sold();
      expect(total).toBe(7);
    }
    expect(w.s.market.ledger.crew).toBe(14);
  });

  it('diggers work the chosen area at 6 s per hardness and skip what they cannot reach', () => {
    const w = createWorld();
    w.s.money = 10;
    step(w, [{ t: 'hire', pid: 1, count: 1 }, { t: 'role', pid: 1, role: 'dig', delta: 1 }, { t: 'area', pid: 1, area: { x: 3, y: 17, w: 2, h: 3 } }]);
    expect(w.s.market.workers[0].role).toBe('dig');
    const removed = w.s.stats.removed;
    run(w, 58);
    expect(w.s.stats.removed).toBe(removed);
    run(w, 30);
    expect(w.s.stats.removed).toBe(removed + 1);
    run(w, 60);
    expect(w.s.market.ledger.crew).toBeGreaterThan(0);
  });
});

describe('workers without an area (GDD 37 자동 탐색)', () => {
  it('a digger hired with no area walks to the nearest salt and digs on its own', () => {
    const w = createWorld();
    w.s.money = 10;
    step(w, [{ t: 'hire', pid: 1, count: 1 }, { t: 'role', pid: 1, role: 'dig', delta: 1 }]);
    expect(w.s.market.area).toBeNull();
    const removed = w.s.stats.removed;
    run(w, 400);
    expect(w.s.stats.removed).toBeGreaterThan(removed);
    expect(w.s.market.ledger.crew).toBeGreaterThan(0);
    expect(w.events.some((e) => e.type === 'areaDry')).toBe(false);
  });

  it('a mixed worker with no area still picks up drops first, then digs', () => {
    const w = createWorld();
    w.s.money = 10;
    w.s.drops.push({ x: 0, y: 15, n: 2 });
    step(w, [{ t: 'hire', pid: 1, count: 1 }]);
    run(w, 600);
    expect(w.s.drops).toEqual([]);
    expect(w.s.market.ledger.crew).toBeGreaterThan(2 * 2 - 1);
  });

  it('a chosen area runs dry once, and 자동으로 전환 lifts the limit', () => {
    const w = createWorld();
    w.s.money = 10;
    step(w, [{ t: 'hire', pid: 1, count: 1 }, { t: 'role', pid: 1, role: 'dig', delta: 1 }, { t: 'area', pid: 1, area: { x: 3, y: 17, w: 1, h: 1 } }]);
    // Use the area up by hand, as a player would.
    const k = idx(w.s, 3, 17);
    w.s.tile[k] = T.Flat;
    run(w, 30);
    expect(w.events.filter((e) => e.type === 'areaDry')).toHaveLength(1);
    const removed = w.s.stats.removed;
    run(w, 100);
    expect(w.s.stats.removed).toBe(removed); // nothing outside the area is dug
    step(w, [{ t: 'areaAuto', pid: 1 }]);
    expect(w.s.market.area).toBeNull();
    run(w, 400);
    expect(w.s.stats.removed).toBeGreaterThan(removed);
  });
});

describe('rake mods (GDD 38)', () => {
  it('keeps every gauge across a line change, rewards each tile once, and counts a wide swing as one hit', () => {
    const w = onIsland();
    const p = w.s.players[0];
    w.s.money = 1000;
    step(w, [buy('range'), { t: 'modBuy', pid: 1, line: 'rush' }]);
    for (const x of [7, 8, 9]) setSalt(w, x, 19, 2);
    run(w, 6, [hold(true)]); // one 0.6 s swing over three tiles
    expect(p.rake.stacks).toBe(1);
    step(w, [hold(false)]);
    for (const x of [7, 8, 9]) expect(w.s.dmg[idx(w.s, x, 19)]).toBeGreaterThan(0.9);
    step(w, [{ t: 'modBuy', pid: 1, line: 'prism' }]);
    expect(p.mod).toBe('prism');
    expect(p.rake.stacks).toBe(0);
    run(w, 7, [hold(true)]);
    for (const x of [7, 8, 9]) expect(tileAt(w, x, 19)).toBe(T.Flat);
    expect(p.inv.salt).toBe(3);
  });

  it('연타 reaches 2.83 hits a second at ten stacks and 4.25 in 물살 (speed 1)', () => {
    const u = createWorld().s.upgrades;
    u.speed = 1;
    expect(1 / hitInterval(u, 0.5)).toBeCloseTo(2.833, 2);
    expect(1 / hitInterval(u, 0.5, 1.5)).toBeCloseTo(4.25, 2);
    const w = createWorld();
    const p = w.s.players[0];
    w.s.upgrades.speed = 1;
    w.s.market.mods.rush = 3;
    p.mod = 'rush';
    for (let i = 0; i < 9; i++) expect(rushHit(w.s, p)).toBe(false);
    expect(rushHit(w.s, p)).toBe(true);
    expect(hitTime(w.s, p)).toBeCloseTo(1 / 4.25);
    expect(rushHit(w.s, p)).toBe(false); // no recharge during 물살
    w.s.market.mods.rush = 1;
    p.rake = { ...p.rake, stacks: 0, surge: 0 };
    for (let i = 0; i < 8; i++) rushHit(w.s, p);
    expect(p.rake.stacks).toBe(5);
  });

  it('돌기촉 breaks a hardness-3 tile in 1 s instead of 1.5 s at speed 1', () => {
    for (const crush of [0, 1]) {
      const w = onIsland();
      w.s.upgrades.speed = 1;
      w.s.money = 30;
      if (crush) step(w, [{ t: 'modBuy', pid: 1, line: 'crush' }]);
      setSalt(w, 8, 19, 3);
      run(w, crush ? 9 : 14, [hold(true)]);
      expect(tileAt(w, 8, 19)).toBe(T.Salt);
      step(w);
      expect(tileAt(w, 8, 19)).toBe(T.Flat);
    }
  });

  it('결정 with 2.5 base gives 59 salt from 20 direct breaks', () => {
    const w = createWorld();
    const p = w.s.players[0];
    w.s.market.mods.prism = 2;
    p.mod = 'prism';
    let total = 0;
    for (let i = 0; i < 20; i++) total += 2.5 + prismBonus(w.s, p, 2.5);
    expect(total).toBe(59);
    w.s.market.mods.prism = 3;
    p.rake.count.prism = 0;
    const extras = Array.from({ length: 25 }, () => prismBonus(w.s, p, 2.5));
    // From the 21st on, five tiles get the base again; the 25th also gets 정제 홈's 1.
    expect(extras.slice(20)).toEqual([2.5, 2.5, 2.5, 2.5, 3.5]);
  });

  it('되울림 finishes three nearby tiles that each have 2 of 3 done, but not in V narrow mode', () => {
    for (const narrow of [false, true]) {
      const w = onIsland();
      const p = w.s.players[0];
      w.s.market.mods.echo = 2;
      p.mod = 'echo';
      p.rake.count.echo = 3;
      p.narrow = narrow;
      for (const [x, y] of [[8, 17], [7, 18], [10, 19]]) setSalt(w, x, y, 3, 2);
      setSalt(w, 8, 19, 3);
      run(w, 6, [hold(true)]);
      const done = [[8, 17], [7, 18], [10, 19]].filter(([x, y]) => tileAt(w, x, y) === T.Flat).length;
      expect(done).toBe(narrow ? 0 : 3);
    }
  });

  it('costs 30 → 60 → 120 per line and keeps one line worn per player', () => {
    expect(MOD_COST).toEqual([30, 60, 120]);
    const w = createWorld();
    w.s.players.push(newPlayer(2));
    w.s.money = 300;
    step(w, [{ t: 'modBuy', pid: 1, line: 'echo' }, { t: 'modBuy', pid: 2, line: 'rush' }, { t: 'modBuy', pid: 2, line: 'rush' }]);
    expect(w.s.money).toBe(300 - 30 - 30 - 60);
    expect(w.s.players.map((p) => p.mod)).toEqual(['echo', 'rush']);
    step(w, [{ t: 'modEquip', pid: 1, line: 'rush' }]);
    expect(w.s.money).toBe(180);
    expect(w.s.players.map((p) => p.mod)).toEqual(['rush', 'rush']);
  });
});

describe('field shop and saves (GDD 37)', () => {
  it('opens the notebook on the first purchase of any kind', () => {
    const w = createWorld();
    w.s.money = 10;
    step(w, [{ t: 'saleBuy', pid: 1 }]);
    expect(w.events.some((e) => e.type === 'notebook')).toBe(true);
  });

  it('opens U for an old save that already sold, with a 40-slot bag plus belts', () => {
    const w = createWorld();
    w.s.stats.earned = 50;
    w.s.upgrades.belt = 2;
    const raw = JSON.parse(serialize(w, 0));
    delete raw.s.market;
    for (const p of raw.s.players) {
      delete p.sell;
      delete p.mod;
      delete p.rake;
      delete p.inDock;
    }
    const b = deserialize(JSON.stringify(raw))!.world;
    expect(b.s.market.opened).toBe(true);
    expect(b.s.market.sale).toBe(0);
    expect(b.s.players[0].sell).toEqual({ on: true, keep: 0, left: 0 });
    expect(b.s.players[0].inDock).toBe(true);
    expect(capacity(b.s)).toBe(50);
  });
});

describe('소금 단가 (GDD 39)', () => {
  it('prices the four levels at 30, 42, 59 and 83 won', () => {
    expect([0, 1, 2, 3].map((l) => upgradeCost('value', l))).toEqual([30, 42, 59, 83]);
  });

  it('sells at 2 + 0.2 × level and carries the leftover tenths of a won', () => {
    const w = createWorld();
    w.s.upgrades.value = 1;
    expect(saltPay(w.s.upgrades, 3, 0)).toEqual({ won: 6, carry: 6 });
    expect(saltPay(w.s.upgrades, 2, 6)).toEqual({ won: 5, carry: 0 });
    w.s.upgrades.value = 4;
    expect(saltPay(w.s.upgrades, 40, 0).won).toBe(112);
    expect(saltPay(w.s.upgrades, 30, 0).won).toBe(84);
  });

  it('settles a dock entry at the current price and keeps the carry between sales', () => {
    const w = createWorld();
    w.s.upgrades.value = 1;
    const p = w.s.players[0];
    p.inv.salt = 3;
    walkIn(w);
    step(w);
    expect(w.s.money).toBe(6);
    expect(w.s.market.carry).toBe(6);
    p.inv.salt = 2;
    walkIn(w);
    step(w);
    expect(w.s.money).toBe(11); // the same as selling 5 at once
    expect(w.s.market.carry).toBe(0);
  });

  it('does not charge or pay a quote before the real sale', () => {
    const w = createWorld();
    w.s.upgrades.value = 2;
    const p = w.s.players[0];
    p.inv.salt = 5;
    expect(dockQuote(w.s, p).amount).toBe(12);
    expect(w.s.market.carry).toBe(0);
  });

  it('walks 20% faster per 장화 level, 4 → 8 tiles a second', () => {
    expect([0, 1, 5].map((l) => walkSpeed({ ...createWorld().s.upgrades, boots: l }))).toEqual([4, 4.8, 8]);
  });

  it('reads a save from before 소금 단가 as level 0 with no carry', () => {
    const w = createWorld();
    const file = JSON.parse(serialize(w));
    delete file.s.upgrades.value;
    delete file.s.market.carry;
    const b = deserialize(JSON.stringify(file))!.world;
    expect(b.s.upgrades.value).toBe(0);
    expect(b.s.market.carry).toBe(0);
  });
});
