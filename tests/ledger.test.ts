// The purchase ledger (docs/requests/01-prototype.md 01-4 "장부 2건", acceptance A04): who bought what with the shared money.
import { describe, expect, it } from 'vitest';
import { CoopGuest, CoopHost, type Full, type PatchMsg } from '../src/net/coop';
import { deserialize, serialize } from '../src/sim/save';
import { PURCHASE_MAX, normalizePurchases, spentTotal } from '../src/sim/ledger';
import { step, type Command } from '../src/sim/step';
import type { World } from '../src/sim/types';
import { T } from '../src/sim/types';
import { createWorld, idx } from '../src/sim/world';

function two(): World {
  const w = createWorld();
  step(w, [{ t: 'seat', pid: 2 }]);
  w.events.length = 0;
  return w;
}
const run = (w: World, cmds: Command[]) => {
  step(w, cmds);
  w.events.length = 0;
};

describe('purchase ledger', () => {
  it('A04: 채집 속도 by Yeoul and 정기 판매 by Bori leave two entries, in order, summing to the money that went', () => {
    const w = two();
    w.s.money = 20;
    run(w, [{ t: 'buy', pid: 1, key: 'speed' }, { t: 'saleBuy', pid: 2 }]);
    expect(w.s.money).toBe(0);
    expect(w.s.purchases).toHaveLength(2);
    expect(w.s.purchases.map((p) => [p.pid, p.what, p.amount])).toEqual([
      [1, '채집 속도 1단계', -10],
      [2, '정기 판매 · 정기 판매 개방', -10],
    ]);
    expect(spentTotal(w.s.purchases)).toBe(20);
    expect(w.s.purchases[0].n).toBe(1);
    expect(w.s.purchases[1].n).toBe(2);
  });

  it('a refused purchase (too little money, level maxed) writes nothing', () => {
    const w = two();
    w.s.money = 5;
    run(w, [{ t: 'buy', pid: 1, key: 'speed' }]);
    expect(w.s.purchases).toHaveLength(0);
    w.s.upgrades.range = 2;
    w.s.money = 500;
    run(w, [{ t: 'buy', pid: 2, key: 'range' }]);
    expect(w.s.purchases).toHaveLength(0);
    expect(w.s.money).toBe(500);
  });

  it('a request crossed by two players in one tick is one entry, by the one it was charged to', () => {
    const w = two();
    w.s.upgrades.range = 1;
    w.s.money = 100;
    run(w, [{ t: 'buy', pid: 2, key: 'range' }, { t: 'buy', pid: 1, key: 'range' }]);
    expect(w.s.purchases).toHaveLength(1);
    expect(w.s.purchases[0]).toMatchObject({ pid: 2, what: '채집 범위 2단계', amount: -28 });
    expect(100 - w.s.money).toBe(-w.s.purchases[0].amount);
  });

  it('hiring, rake mods and building each write an entry; demolishing writes the refund as a positive one', () => {
    const w = two();
    w.s.money = 10000;
    const start = w.s.money;
    run(w, [{ t: 'hire', pid: 1, count: 2 }]);
    expect(w.s.purchases.at(-1)).toMatchObject({ pid: 1, what: '염전 일꾼 2명 고용' });
    run(w, [{ t: 'modBuy', pid: 2, line: 'rush' }]);
    expect(w.s.purchases.at(-1)).toMatchObject({ pid: 2 });
    expect(w.s.purchases.at(-1)?.what).toMatch(/개조 1단계$/);
    w.s.tile[idx(w.s, 5, 16)] = T.Canal;
    run(w, [{ t: 'build', pid: 1, kind: 'buoy', x: 5, y: 16, dir: 1 }]);
    expect(w.s.purchases.at(-1)).toMatchObject({ pid: 1, what: '방향 부표 설치', amount: -100 });
    run(w, [{ t: 'demolish', pid: 2, x: 5, y: 16 }]);
    expect(w.s.purchases.at(-1)).toMatchObject({ pid: 2, what: '방향 부표 철거 환급', amount: 100 });
    // Whatever was written adds up to what the money did.
    const net = w.s.purchases.reduce((a, p) => a + p.amount, 0);
    expect(w.s.money - start).toBe(net);
  });

  it('keeps the latest 50 and numbers keep growing', () => {
    const w = two();
    w.s.money = 1e9;
    for (let i = 0; i < PURCHASE_MAX + 7; i++) {
      w.s.upgrades.speed = 0;
      run(w, [{ t: 'buy', pid: 1, key: 'speed' }]);
    }
    expect(w.s.purchases).toHaveLength(PURCHASE_MAX);
    expect(w.s.purchases[0].n).toBe(8);
    expect(w.s.purchases.at(-1)?.n).toBe(PURCHASE_MAX + 7);
  });

  it('is in the save file, and an older save without it loads with an empty one', () => {
    const w = two();
    w.s.money = 10;
    run(w, [{ t: 'buy', pid: 1, key: 'speed' }]);
    const back = deserialize(serialize(w, 0));
    expect(back?.world.s.purchases).toEqual(w.s.purchases);
    const old = JSON.parse(serialize(w, 0));
    delete old.s.purchases;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded?.world.s.purchases).toEqual([]);
  });

  it('malformed entries are dropped on load, not trusted', () => {
    const s = createWorld().s;
    (s as unknown as { purchases: unknown }).purchases = [
      { n: 1, at: 3, pid: 1, what: 'ok', amount: -10 },
      { n: 2, at: 'x', pid: 1, what: 'bad time', amount: -1 },
      { n: 3, at: 4, pid: 1, what: 5, amount: -1 },
      { n: 4, at: 4, pid: 1, what: 'nan', amount: NaN },
      null,
      'text',
    ];
    normalizePurchases(s);
    expect(s.purchases).toHaveLength(1);
    (s as unknown as { purchases: unknown }).purchases = 'nope';
    normalizePurchases(s);
    expect(s.purchases).toEqual([]);
  });

  it('a guest sees the same ledger as the host, from the entry record and from the changes that follow', () => {
    const w = two();
    w.s.money = 30;
    const host = new CoopHost(w, 'r');
    const g = new CoopGuest();
    g.pid = 2;
    expect(g.applyFull(JSON.parse(host.full(2)) as Full)).toBe('ok');
    step(w, host.gather([{ t: 'buy', pid: 1, key: 'speed' }]));
    const m = JSON.parse(host.afterStep(w)) as PatchMsg;
    expect(g.applyPatch(m)).toBe('ok');
    expect(g.world?.s.purchases).toEqual(w.s.purchases);
    expect(g.world?.s.purchases).toHaveLength(1);
    // One more after the list was trimmed on the host still reaches the guest.
    step(w, host.gather([{ t: 'saleBuy', pid: 2 }]));
    expect(g.applyPatch(JSON.parse(host.afterStep(w)) as PatchMsg)).toBe('ok');
    expect(g.world?.s.purchases.map((p) => p.what)).toEqual(w.s.purchases.map((p) => p.what));
  });
});
