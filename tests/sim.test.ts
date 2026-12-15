import { describe, expect, it } from 'vitest';
import { buildCost, upgradeCost, type BuildKind } from '../src/sim/data';
import { deserialize, serialize } from '../src/sim/save';
import { step, type Command } from '../src/sim/step';
import { T, type Dir, type World } from '../src/sim/types';
import { lookAt } from '../src/render/look';
import { canPlace, createWorld, diagnose, idx, intakeRate, josa, utilization } from '../src/sim/world';

const run = (w: World, ticks: number, first: Command[] = []) => {
  for (let i = 0; i < ticks; i++) step(w, i === 0 ? first : []);
};
const hold = (mx: number, my: number, scrape: boolean): Command => ({ t: 'input', pid: 1, mx, my, scrape });
const tileAt = (w: World, x: number, y: number) => w.s.tile[idx(w.s, x, y)];

/** A finished first factory along the blue crack, built the way GDD 8 describes. */
function factoryWorld() {
  const w = createWorld();
  const s = w.s;
  for (let x = 3; x <= 16; x++) s.tile[idx(s, x, 19)] = T.Canal;
  for (let y = 13; y <= 18; y++) s.tile[idx(s, 16, y)] = T.Canal;
  s.money = 100000;
  const b = (kind: BuildKind, x: number, y: number, dir: Dir = 0): Command => ({ t: 'build', pid: 1, kind, x, y, dir });
  step(w, [
    b('intake', 17, 14),
    b('wheel', 12, 20),
    b('press', 10, 20),
    b('shipper', 8, 20),
    b('buoy', 16, 14, 2),
    b('buoy', 16, 19, 3),
    b('buoy', 11, 19, 2),
    b('buoy', 10, 19, 3),
    b('buoy', 8, 19, 2),
  ]);
  return w;
}

describe('economy formulas (GDD 28)', () => {
  it('prices upgrades as ceil(B × 1.65^L)', () => {
    expect(upgradeCost('blade', 0)).toBe(200);
    expect(upgradeCost('boots', 2)).toBe(1089);
  });
  it('prices buildings as ceil(B × (1 + 0.05n)) with fixed buoys', () => {
    expect(buildCost('press', 1)).toBe(1260);
    expect(buildCost('buoy', 7)).toBe(100);
  });
});

describe('scraping and canals', () => {
  it('breaks a hardness-1 tile in 0.6 s and floods it from the sea', () => {
    const w = createWorld();
    expect(tileAt(w, 3, 19)).toBe(T.Salt);
    run(w, 6, [hold(1, 0, true)]);
    expect(tileAt(w, 3, 19)).toBe(T.Canal);
    expect(w.s.players[0].inv.salt).toBe(1);
    expect(w.s.stats.removed).toBe(1);
  });

  it('gives 15 salt for 10 tiles with the wide blade, carrying fractions', () => {
    const w = createWorld();
    w.s.upgrades.blade = 1;
    let ticks = 0;
    step(w, [hold(1, 0, true)]);
    while (w.s.stats.removed < 10 && ticks++ < 400) step(w);
    expect(w.s.stats.removed).toBe(10);
    expect(w.s.players[0].inv.salt).toBe(15);
  });

  it('leaves an enclosed tile dry until it is joined to water', () => {
    const w = createWorld();
    const s = w.s;
    const p = s.players[0];
    // Stand on island A and scrape the crack tile to the north: it touches no water yet.
    Object.assign(p, { x: 8.5, y: 20.5, face: 0 });
    run(w, 6, [hold(0, 0, true)]);
    expect(tileAt(w, 8, 19)).toBe(T.Flat);
    // A canal reaches the west side; breaking the next tile joins the pocket to it.
    s.tile[idx(s, 7, 19)] = T.Canal;
    Object.assign(p, { x: 9.5, y: 20.5, face: 0 });
    run(w, 6);
    expect(tileAt(w, 9, 19)).toBe(T.Canal);
    expect(tileAt(w, 8, 19)).toBe(T.Canal);
  });

  it('stops scraping when the bag is full', () => {
    const w = createWorld();
    w.s.players[0].inv.salt = 20;
    run(w, 10, [hold(1, 0, true)]);
    expect(tileAt(w, 3, 19)).toBe(T.Salt);
    expect(w.events.some((e) => e.type === 'full')).toBe(true);
  });
});

describe('dock and upgrades', () => {
  it('sells the bag at the dock and buys the wide blade', () => {
    const w = createWorld();
    w.s.players[0].inv.salt = 100;
    step(w, [{ t: 'sell', pid: 1 }]);
    expect(w.s.money).toBe(200);
    expect(w.s.players[0].inv.salt).toBe(0);
    step(w, [{ t: 'buy', pid: 1, key: 'blade' }]);
    expect(w.s.upgrades.blade).toBe(1);
    expect(w.s.money).toBe(0);
    expect(w.s.goal).toBe(1);
  });
});

describe('placement rules (GDD 12)', () => {
  it('explains why a building cannot stand somewhere', () => {
    const w = createWorld();
    w.s.money = 100000;
    expect(canPlace(w, 'intake', 18, 12).reason).toContain('염천');
    expect(canPlace(w, 'press', 20, 30).reason).toContain('소금층');
    expect(canPlace(w, 'buoy', 10, 21).reason).toContain('물길');
    expect(canPlace(w, 'wheel', 9, 21).reason).toContain('물가');
    expect(canPlace(w, 'intake', 17, 14).ok).toBe(true);
  });
});

describe('first factory line', () => {
  it('moves salt along buoys into the press and ships bricks', () => {
    const w = factoryWorld();
    expect(w.s.buildings).toHaveLength(10);
    const seg = w.d.segments;
    const buoys = w.s.buildings.filter((b) => b.kind === 'buoy');
    expect(seg.get(buoys[0].id)!.target).toEqual({ kind: 'buoy', id: buoys[1].id });
    expect(seg.get(buoys[2].id)!.target!.kind).toBe('building');

    run(w, 1200); // two minutes
    const s = w.s;
    expect(s.power).toMatchObject({ supply: 10, ratio: 1 });
    expect(s.stats.firstPressFeed).toBe(true);
    expect(s.stats.firstAutoSale).toBe(true);
    expect(s.stats.delivered).toBeGreaterThan(20);

    // Every salt the intake made is somewhere: in a buffer, on the water, being pressed, or shipped as bricks.
    const produced = Math.floor(1201 / 20);
    const by = (k: string) => s.buildings.find((b) => b.kind === k)!;
    const onWater = (item: 'salt' | 'brick') => Object.values(s.flows).reduce((n, f) => n + f.items.filter((i) => i.item === item).length, 0);
    const bricks = by('press').out.brick + onWater('brick') + by('shipper').inp.brick + s.stats.delivered + s.stats.autoEarned / 6;
    const salt = by('intake').out.salt + onWater('salt') + by('press').inp.salt + (by('press').busy ? 2 : 0) + 2 * bricks;
    expect(salt).toBe(produced);
  });

  it('flags a buoy that points back into its source', () => {
    const w = createWorld();
    const s = w.s;
    for (let y = 13; y <= 16; y++) s.tile[idx(s, 16, y)] = T.Canal;
    s.money = 10000;
    step(w, [
      { t: 'build', pid: 1, kind: 'intake', x: 17, y: 14, dir: 0 },
      { t: 'build', pid: 1, kind: 'buoy', x: 16, y: 14, dir: 1 },
    ]);
    run(w, 700);
    const intake = s.buildings.find((b) => b.kind === 'intake')!;
    expect(intake.out.salt).toBe(30);
    expect(intake.status).toBe('full'); // the only buoy points into it, so it is no outlet
  });

  it('refunds a demolished building and keeps its stock', () => {
    const w = factoryWorld();
    run(w, 300);
    const press = w.s.buildings.find((b) => b.kind === 'press')!;
    const money = w.s.money;
    const stock = press.inp.salt + press.out.brick;
    step(w, [{ t: 'demolish', pid: 1, x: press.x, y: press.y }]);
    expect(w.s.money).toBeGreaterThanOrEqual(money + 1200);
    expect(w.s.recovery.salt + w.s.recovery.brick).toBeGreaterThanOrEqual(stock);
  });
});

describe('factory window (boards 05, 06)', () => {
  it('reports the last minute of work for each machine', () => {
    const w = factoryWorld();
    run(w, 1200);
    const of = (k: string) => w.s.buildings.find((b) => b.kind === k)!;
    expect(utilization(w, of('intake'))).toBeGreaterThan(0.9);
    expect(utilization(w, of('press'))).toBeGreaterThan(0.5);
    expect(intakeRate(w, of('press'))).toBeGreaterThan(0.3);
    expect(diagnose(w)).toBeNull();
  });
  it('names the buoy to turn and the way to turn it', () => {
    const w = factoryWorld();
    step(w, [{ t: 'demolish', pid: 1, x: 16, y: 19 }, { t: 'build', pid: 1, kind: 'buoy', x: 16, y: 19, dir: 1 }]);
    run(w, 300);
    const p = diagnose(w)!;
    expect(p).not.toBeNull();
    expect(p.title).toBe('부표가 반대 방향을 향하고 있어요');
    expect(p.text).toContain('서쪽으로 돌리세요');
    expect(p.link).toBe(0);
    const buoy = w.d.byId.get(p.mark)!;
    expect([buoy.kind, buoy.x, buoy.y]).toEqual(['buoy', 16, 19]);
  });
  it('picks Korean particles by the final consonant', () => {
    expect(josa('소금', '이', '가')).toBe('소금이');
    expect(josa('압축기', '이', '가')).toBe('압축기가');
    expect(josa('압축기', '으로', '로')).toBe('압축기로');
    expect(josa('소금벽돌', '을', '를')).toBe('소금벽돌을');
  });
});

describe('3/4 tile looks (GDD 24)', () => {
  it('marks the canal sides that meet land, N=1 E=2 S=4 W=8', () => {
    const w = factoryWorld();
    const l = lookAt(w.s, 10, 19);
    expect(l.type).toBe(T.Canal);
    expect(l.closed & 2).toBe(0);
    expect(l.closed & 8).toBe(0);
    expect(l.closed & 1).toBe(1);
  });
});

describe('save', () => {
  it('round-trips and keeps the simulation deterministic', () => {
    const a = factoryWorld();
    run(a, 250, [hold(1, 0, true)]);
    const loaded = deserialize(serialize(a, 0))!;
    expect(loaded).not.toBeNull();
    const b = loaded.world;
    expect(JSON.stringify(b.s)).toBe(JSON.stringify(a.s));
    run(a, 300);
    run(b, 300);
    expect(JSON.stringify(b.s)).toBe(JSON.stringify(a.s));
  });

  it('loads a save written before the one-minute history existed', () => {
    const a = factoryWorld();
    run(a, 50);
    const file = JSON.parse(serialize(a, 0));
    for (const b of file.s.buildings) {
      delete b.busyHist;
      delete b.recvHist;
      delete b.born;
    }
    const loaded = deserialize(JSON.stringify(file))!;
    expect(loaded).not.toBeNull();
    for (const b of loaded.world.s.buildings) expect(b.busyHist).toHaveLength(60);
    run(loaded.world, 20);
  });
  it('rejects broken saves', () => {
    expect(deserialize('{')).toBeNull();
    expect(deserialize(JSON.stringify({ v: 99 }))).toBeNull();
    expect(deserialize(null)).toBeNull();
  });
});
