// 소금 단가, 장화, purchase limits and the full bag (GDD 9, 11; boards 51–54).
import { describe, expect, it } from 'vitest';
import { UPGRADES, upgradeCost, walkSpeed, type UpgradeKey } from '../src/sim/data';
import { dockQuote, inSaleZone, saltPay } from '../src/sim/market';
import { deserialize, serialize } from '../src/sim/save';
import { step, walkable, type Command } from '../src/sim/step';
import { T, type World } from '../src/sim/types';
import { createWorld, idx, isWaterType } from '../src/sim/world';

const run = (w: World, ticks: number, first: Command[] = []) => {
  for (let i = 0; i < ticks; i++) step(w, i === 0 ? first : []);
};
const buy = (key: UpgradeKey): Command => ({ t: 'buy', pid: 1, key });
const move = (mx: number, my: number, scrape = false): Command => ({ t: 'input', pid: 1, mx, my, scrape });
/** Leave the dock so the next walk-in counts. */
function offDock() {
  const w = createWorld();
  Object.assign(w.s.players[0], { x: 8.5, y: 20.5, face: 0 });
  step(w);
  w.events.length = 0;
  return w;
}
const walkIn = (w: World) => {
  const p = w.s.players[0];
  p.inDock = false;
  Object.assign(p, { x: 2.5, y: 19.5, moveX: 0, moveY: 0 });
};

describe('소금 단가 (GDD 11)', () => {
  it('costs 30 → 83 over four levels and pays 2.0 → 2.8원 a salt; nothing past the limit', () => {
    const w = createWorld();
    w.s.money = 1000;
    for (let i = 0; i < 6; i++) step(w, [buy('value')]);
    expect(w.s.upgrades.value).toBe(UPGRADES.value.max);
    expect(w.s.money).toBe(1000 - (30 + 42 + 59 + 83));
    // Key repeat at the limit charges nothing and sends no purchase.
    const before = w.events.filter((e) => e.type === 'bought').length;
    step(w, [buy('value'), buy('value')]);
    expect(w.s.money).toBe(786);
    expect(w.events.filter((e) => e.type === 'bought').length).toBe(before);
    expect(upgradeCost('value', 0)).toBe(30);
  });

  it('keeps tenths between sales: 3 salt at level 1 pay 6원, then 2 more pay 5원 (GDD 11 example)', () => {
    const w = offDock();
    const p = w.s.players[0];
    Object.assign(w.s.upgrades, { value: 1 });
    w.s.market.sale = 1;
    p.inv.salt = 3;
    p.sell.left = 0.05;
    step(w);
    expect(w.s.money).toBe(6);
    expect(w.s.market.carry).toBe(6);
    p.inv.salt = 2;
    // A quote counts the carry but does not move it.
    expect(saltPay(w.s, 2)).toEqual({ amount: 5, carry: 0 });
    expect(w.s.market.carry).toBe(6);
    p.sell.left = 0.05;
    step(w);
    expect(w.s.money).toBe(11);
    expect(w.s.market.carry).toBe(0);
  });

  it('at level 4, 40 salt bring 112원 at the dock and the periodic sale keeps 10 back for 84원 (boards 51, 54)', () => {
    const w = offDock();
    const p = w.s.players[0];
    w.s.upgrades.value = 4;
    p.inv.salt = 40;
    expect(dockQuote(w.s, p).amount).toBe(112);
    walkIn(w);
    step(w);
    expect(w.s.money).toBe(112);
    const v = offDock();
    const q = v.s.players[0];
    v.s.upgrades.value = 4;
    v.s.market.sale = 2;
    Object.assign(q.inv, { salt: 40 });
    q.sell.keep = 10;
    q.sell.left = 0.05;
    step(v);
    expect(v.s.money).toBe(84);
    expect(q.inv.salt).toBe(10);
  });

  it('a sale and a purchase in the same tick settle the sale first, at the old price (GDD 11)', () => {
    const w = offDock();
    const p = w.s.players[0];
    w.s.money = 30;
    p.inv.salt = 10;
    walkIn(w);
    step(w, [buy('value')]);
    expect(w.s.upgrades.value).toBe(1);
    expect(w.s.money).toBe(20); // 30 − 30 + 10 × 2.0
    p.inv.salt = 10;
    walkIn(w);
    step(w);
    expect(w.s.money).toBe(42); // 10 × 2.2
  });

  it('workers and the shipper sell salt at the same price; bricks stay at 6', () => {
    const w = offDock();
    w.s.upgrades.value = 2; // 2.4원
    w.s.recovery.salt = 5;
    w.s.recovery.brick = 1;
    w.s.stats.delivered = 60; // the public delivery is full
    walkIn(w);
    step(w);
    expect(w.s.money).toBe(12 + 6);
  });

  it('older saves start at level 0 with nothing carried, and levels never load above their max', () => {
    const w = createWorld();
    const file = JSON.parse(serialize(w, 0));
    delete file.s.upgrades.value;
    delete file.s.market.carry;
    file.s.upgrades.boots = 9;
    const b = deserialize(JSON.stringify(file))!.world;
    expect(b.s.upgrades.value).toBe(0);
    expect(b.s.upgrades.boots).toBe(5);
    expect(b.s.market.carry).toBe(0);
  });
});

describe('장화 (GDD 11)', () => {
  it('adds 0.8 tiles a second a level: 24 tiles take 6 s at first and 3 s at the top', () => {
    const u = createWorld().s.upgrades;
    expect([0, 1, 5].map((l) => walkSpeed({ ...u, boots: l }))).toEqual([4, 4.8, 8]);
    expect((24 / walkSpeed({ ...u, boots: 5 })).toFixed(2)).toBe('3.00');
  });

  it('speeds up walking but not the raft', () => {
    const w = createWorld();
    const s = w.s;
    // A straight run of open ground, and one of open water, eleven tiles long.
    const run4 = (ok: (x: number, y: number) => boolean, dx: number, dy: number) => {
      for (let y = 0; y < s.h - 12; y++) for (let x = 0; x < s.w - 12; x++) {
        let good = true;
        for (let i = 0; i <= 10 && good; i++) good = ok(x + dx * i, y + dy * i);
        if (good) return { x: x + 0.5, y: y + 0.5 };
      }
      return null;
    };
    const ground = (x: number, y: number) => walkable(w, x, y) && !isWaterType(s.tile[idx(s, x, y)]);
    const water = (x: number, y: number) => walkable(w, x, y) && isWaterType(s.tile[idx(s, x, y)]) && !w.d.occ[idx(s, x, y)];
    s.upgrades.boots = 5;
    const g = run4(ground, 1, 0);
    expect(g).not.toBeNull();
    const p = s.players[0];
    Object.assign(p, g);
    run(w, 10, [move(1, 0)]);
    expect(p.x - g!.x).toBeCloseTo(8, 5);
    const sea = run4(water, 0, 1);
    expect(sea).not.toBeNull();
    Object.assign(p, sea);
    run(w, 10, [move(0, 1)]);
    expect(p.y - sea!.y).toBeCloseTo(4, 5);
  });

  it('a fast walker who clips the sale zone inside one tick still sells', () => {
    const w = offDock();
    const p = w.s.players[0];
    w.s.upgrades.boots = 5;
    p.inv.salt = 10;
    // Dry ground west and north of the dock, so the walk is at full boot speed (0.57 a tick on each axis).
    for (const [x, y] of [[0, 17], [1, 17], [2, 17], [0, 18], [0, 19]]) w.s.tile[idx(w.s, x, y)] = T.Flat;
    Object.assign(p, { x: 0.9, y: 18.3, moveX: 0, moveY: 0 });
    p.inDock = inSaleZone(p);
    expect(p.inDock).toBe(false);
    step(w, [move(1, -1)]);
    expect(inSaleZone(p)).toBe(false);
    expect(w.s.money).toBe(20);
  });
});

describe('a full bag (GDD 9)', () => {
  it('puts what does not fit in the box, outside the radius on the ground, and tells once per filling', () => {
    const w = offDock();
    const p = w.s.players[0];
    Object.assign(w.s.upgrades, { blade: 1, sort: 1 });
    p.inv.salt = 39;
    p.yieldAcc = 0.5; // this tile gives 1 + 0.5 + 1 + 0.5 carried = 3
    const k = idx(w.s, 8, 19);
    expect(w.s.tile[k]).toBe(T.Salt);
    run(w, 8, [move(0, 0, true)]);
    expect(w.s.tile[k]).not.toBe(T.Salt);
    expect(p.inv.salt).toBe(40);
    expect(w.s.recovery.salt).toBe(2);
    expect(w.events.find((e) => e.type === 'break')).toMatchObject({ n: 3, boxed: 2 });
    expect(w.events.filter((e) => e.type === 'full').length).toBe(1);
    // The periodic sale takes the bag only; the box waits for the dock.
    w.s.market.sale = 1;
    p.sell.left = 0.05;
    w.events.length = 0;
    step(w, [move(0, 0, false)]);
    expect(w.s.money).toBe(80);
    expect(w.s.recovery.salt).toBe(2);
    // Room again re-arms the notice.
    expect(p.stuck).toBe(false);
    walkIn(w);
    step(w);
    expect(w.s.money).toBe(84);
  });
});
