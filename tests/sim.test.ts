import { describe, expect, it } from 'vitest';
import { buildCost, upgradeCost, upgradeStat, type BuildKind, type UpgradeKey } from '../src/sim/data';
import { deserialize, serialize } from '../src/sim/save';
import { scrapeTargets, step, timeLeft, type Command } from '../src/sim/step';
import { T, type Dir, type World } from '../src/sim/types';
import { lookAt } from '../src/render/look';
import { canPlace, createWorld, diagnose, goalStep, idx, intakeRate, josa, newPlayer, utilization } from '../src/sim/world';

const run = (w: World, ticks: number, first: Command[] = []) => {
  for (let i = 0; i < ticks; i++) step(w, i === 0 ? first : []);
};
const hold = (mx: number, my: number, scrape: boolean): Command => ({ t: 'input', pid: 1, mx, my, scrape });
const tileAt = (w: World, x: number, y: number) => w.s.tile[idx(w.s, x, y)];
const dmgAt = (w: World, x: number, y: number) => w.s.dmg[idx(w.s, x, y)];
const buy = (key: UpgradeKey): Command => ({ t: 'buy', pid: 1, key });

/** Island A south of the dock: ground at (8, 20), hardness-1 salt north (8, 19) and west (7, 20). */
function onIsland(face: Dir) {
  const w = createWorld();
  Object.assign(w.s.players[0], { x: 8.5, y: 20.5, face });
  return w;
}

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
  it('prices the base nine as ceil(B × 1.4^L) (GDD 11, 28)', () => {
    expect([0, 1, 2, 3, 4].map((l) => upgradeCost('speed', l))).toEqual([10, 14, 20, 28, 39]);
    // 소금 단가 30 → 83, 214 in all; 장화 50 → 193, 549 in all (GDD 11 table).
    expect([0, 1, 2, 3].map((l) => upgradeCost('value', l))).toEqual([30, 42, 59, 83]);
    expect([0, 1, 2, 3, 4].map((l) => upgradeCost('boots', l))).toEqual([50, 70, 98, 138, 193]);
    expect([upgradeCost('range', 0), upgradeCost('range', 1)]).toEqual([20, 28]);
    expect((['belt', 'blade', 'boots', 'magnet', 'pole', 'sort'] as UpgradeKey[]).map((k) => upgradeCost(k, 0))).toEqual([30, 40, 50, 60, 70, 100]);
  });
  it('shows the number each upgrade changes (GDD 11 table)', () => {
    const u = createWorld().s.upgrades;
    expect([0, 1, 5].map((l) => upgradeStat('speed', u, l))).toEqual(['0.60초', '0.50초', '0.30초']);
    expect([0, 1, 2].map((l) => upgradeStat('range', u, l))).toEqual(['1칸', '3칸', '5칸']);
    expect([0, 1, 6].map((l) => upgradeStat('belt', u, l))).toEqual(['40칸', '45칸', '70칸']);
    expect([0, 1, 4].map((l) => upgradeStat('magnet', u, l))).toEqual(['1.5칸', '2칸', '3.5칸']);
    expect([0, 3].map((l) => upgradeStat('pole', u, l))).toEqual(['1칸', '4칸']);
    expect([0, 5].map((l) => upgradeStat('boots', u, l))).toEqual(['4.0칸/초', '8.0칸/초']);
    expect([0, 4].map((l) => upgradeStat('value', u, l))).toEqual(['2.0원', '2.8원']);
    expect(upgradeStat('blade', u, 1)).toBe('15개');
    expect(upgradeStat('sort', { ...u, blade: 1 }, 1)).toBe('25개');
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

  it('gives 15 salt for 10 tiles with the wide blade and 25 with sorting, carrying fractions', () => {
    for (const [sort, want] of [[0, 15], [1, 25]]) {
      const w = createWorld();
      Object.assign(w.s.upgrades, { blade: 1, sort, belt: 1 }); // 25 salt needs the 25-slot bag
      let ticks = 0;
      step(w, [hold(1, 0, true)]);
      while (w.s.stats.removed < 10 && ticks++ < 400) step(w);
      expect(w.s.stats.removed).toBe(10);
      expect(w.s.players[0].inv.salt).toBe(want);
    }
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

  it('keeps a hardness-1 tile at 50% when F is let go and finishes it later (GDD 9)', () => {
    const w = onIsland(0);
    run(w, 3, [hold(0, 0, true)]);
    expect(dmgAt(w, 8, 19)).toBeCloseTo(0.5);
    run(w, 20, [hold(0, 0, false)]); // time passes: nothing decays
    expect(dmgAt(w, 8, 19)).toBeCloseTo(0.5);
    // Scrape another tile for a while; the first keeps its share.
    w.s.players[0].face = 3;
    run(w, 2, [hold(0, 0, true)]);
    expect(dmgAt(w, 7, 20)).toBeCloseTo(1 / 3);
    expect(dmgAt(w, 8, 19)).toBeCloseTo(0.5);
    w.s.players[0].face = 0;
    run(w, 3);
    expect(tileAt(w, 8, 19)).not.toBe(T.Salt);
    expect(w.s.players[0].inv.salt).toBe(1);
    expect(w.s.stats.removed).toBe(1);
    expect(w.events.filter((e) => e.type === 'break')).toHaveLength(1);
    expect(dmgAt(w, 8, 19)).toBe(0);
  });

  it('stops a hardness-3 tile at 50% after 0.9 s, then two hits, then done (GDD 9)', () => {
    const w = onIsland(0);
    w.s.hard[idx(w.s, 8, 19)] = 3;
    run(w, 9, [hold(0, 0, true)]);
    expect(dmgAt(w, 8, 19) / 3).toBeCloseTo(0.5);
    expect(w.events.filter((e) => e.type === 'hit')).toHaveLength(1);
    run(w, 3, [hold(0, 0, false)]);
    run(w, 3, [hold(0, 0, true)]);
    expect(dmgAt(w, 8, 19)).toBeCloseTo(2);
    expect(w.events.filter((e) => e.type === 'hit')).toHaveLength(2);
    run(w, 5);
    expect(tileAt(w, 8, 19)).toBe(T.Salt);
    run(w, 1);
    expect(tileAt(w, 8, 19)).not.toBe(T.Salt);
  });

  it('applies a speed upgrade to what is left: 50% then speed 1 leaves 0.25 s', () => {
    const w = onIsland(0);
    w.s.money = 20;
    run(w, 3, [hold(0, 0, true)]);
    step(w, [hold(0, 0, false), buy('speed')]);
    expect(w.s.upgrades.speed).toBe(1);
    expect(timeLeft(w, idx(w.s, 8, 19))).toBeCloseTo(0.25);
    run(w, 2, [hold(0, 0, true)]);
    expect(tileAt(w, 8, 19)).toBe(T.Salt);
    run(w, 1);
    expect(tileAt(w, 8, 19)).not.toBe(T.Salt);
  });

  it('lets two players fill the same gauge and rewards the tile once', () => {
    const w = onIsland(0);
    w.s.players.push({ ...newPlayer(2), x: 8.5, y: 20.5, face: 0 });
    run(w, 3, [hold(0, 0, true), { t: 'input', pid: 2, mx: 0, my: 0, scrape: true }]);
    expect(tileAt(w, 8, 19)).not.toBe(T.Salt);
    expect(w.s.players[0].inv.salt + w.s.players[1].inv.salt).toBe(1);
    expect(w.s.stats.removed).toBe(1);
  });

  it('widens across the facing, skips what is not salt, and V narrows it (GDD 11)', () => {
    const w = onIsland(0);
    w.s.upgrades.range = 1;
    w.s.tile[idx(w.s, 9, 19)] = T.Canal;
    expect(scrapeTargets(w, w.s.players[0]).map((t) => [t.x, t.y])).toEqual([[8, 19], [7, 19]]);
    w.s.players[0].face = 3; // facing west widens north–south
    expect(scrapeTargets(w, w.s.players[0]).map((t) => [t.x, t.y])).toEqual([[7, 20], [7, 19], [7, 21]]);
    step(w, [{ t: 'width', pid: 1 }]);
    expect(w.s.players[0].narrow).toBe(true);
    expect(scrapeTargets(w, w.s.players[0])).toHaveLength(1);
    step(w, [{ t: 'width', pid: 1 }]);
    run(w, 6, [hold(0, 0, true)]);
    expect(w.s.stats.removed).toBe(3);
    expect(w.s.players[0].inv.salt).toBe(3);
  });

  it('has nothing to narrow before the range upgrade', () => {
    const w = onIsland(0);
    step(w, [{ t: 'width', pid: 1 }]);
    expect(w.s.players[0].narrow).toBe(false);
    expect(w.events.some((e) => e.type === 'error')).toBe(true);
  });

  it('reaches further with the pole, but not past a building', () => {
    const w = onIsland(2); // south: ground for three tiles, salt at (8, 24)
    expect(scrapeTargets(w, w.s.players[0])).toEqual([]);
    w.s.upgrades.pole = 3;
    expect(scrapeTargets(w, w.s.players[0]).map((t) => [t.x, t.y])).toEqual([[8, 24]]);
    w.d.occ[idx(w.s, 8, 22)] = 99;
    expect(scrapeTargets(w, w.s.players[0])).toEqual([]);
  });

  it('drops salt beyond the absorb radius and picks it up nearby (GDD 9)', () => {
    const w = onIsland(2);
    w.s.upgrades.pole = 3;
    run(w, 6, [hold(0, 0, true)]);
    expect(tileAt(w, 8, 24)).not.toBe(T.Salt);
    expect(w.s.players[0].inv.salt).toBe(0);
    expect(w.s.drops).toEqual([{ x: 8, y: 24, n: 1 }]);
    Object.assign(w.s.players[0], { y: 23.5 });
    step(w, [hold(0, 0, false)]);
    expect(w.s.players[0].inv.salt).toBe(1);
    expect(w.s.drops).toEqual([]);
  });

  it('absorbs the outer tiles of a 5-wide scrape only with the magnet', () => {
    const w = onIsland(0);
    w.s.upgrades.range = 2;
    run(w, 6, [hold(0, 0, true)]);
    expect(w.s.stats.removed).toBe(5);
    expect(w.s.players[0].inv.salt).toBe(3);
    expect(w.s.drops.map((d) => d.x).sort()).toEqual([10, 6]);
    const v = onIsland(0);
    Object.assign(v.s.upgrades, { range: 2, magnet: 2 });
    run(v, 6, [hold(0, 0, true)]);
    expect(v.s.players[0].inv.salt).toBe(5);
    expect(v.s.drops).toEqual([]);
  });

  it('keeps scraping when the bag is full: the salt goes to the recovery box, told once (GDD 9)', () => {
    const w = createWorld();
    w.s.players[0].inv.salt = 40;
    run(w, 10, [hold(1, 0, true)]);
    expect(tileAt(w, 3, 19)).not.toBe(T.Salt);
    expect(w.s.players[0].inv.salt).toBe(40);
    expect(w.s.recovery.salt).toBe(1);
    expect(w.events.filter((e) => e.type === 'full')).toEqual([{ type: 'full', pid: 1 }]);
    expect(w.events.find((e) => e.type === 'break')).toMatchObject({ n: 1, dropped: false, boxed: 1 });
  });
});

describe('dock and upgrades', () => {
  it('sells 10 salt for 20 won on walking in, then buys speed and the periodic sale (GDD 8, 37)', () => {
    const w = createWorld();
    const p = w.s.players[0];
    expect(goalStep(w, p)).toMatchObject({ stage: 'collect', key: 'speed', have: 0, need: 5 });
    p.inv.salt = 10;
    expect(goalStep(w, p)).toMatchObject({ stage: 'sell', have: 20 });
    // E at the dock only opens the shop: nothing is sold.
    step(w, [{ t: 'interact', pid: 1 }]);
    expect(w.s.money).toBe(0);
    // Stepping in from outside sells.
    p.inDock = false;
    step(w);
    expect(w.s.money).toBe(20);
    expect(p.inv.salt).toBe(0);
    expect(w.s.market.opened).toBe(true);
    expect(goalStep(w, p)).toMatchObject({ stage: 'buy', key: 'speed', cost: 10 });
    step(w, [buy('speed')]);
    expect(w.s.upgrades.speed).toBe(1);
    expect(w.s.goal).toBe(1);
    expect(goalStep(w, p)).toMatchObject({ stage: 'buy', key: 'sale', name: '정기 판매 1단계', cost: 10 });
    step(w, [{ t: 'saleBuy', pid: 1 }]);
    expect(w.s.money).toBe(0);
    expect(w.s.goal).toBe(2);
  });

  it('counts kinds, not levels, for the first two goals', () => {
    const w = createWorld();
    w.s.money = 1000;
    step(w, [buy('belt'), buy('belt')]);
    expect(w.s.goal).toBe(1);
    step(w, [buy('magnet')]);
    expect(w.s.goal).toBe(2);
    expect(goalStep(w, w.s.players[0])).toBeNull();
  });

  it('keeps sorting locked until the wide blade is owned', () => {
    const w = createWorld();
    w.s.money = 1000;
    step(w, [buy('sort')]);
    expect(w.s.upgrades.sort).toBe(0);
    expect(w.s.money).toBe(1000);
    step(w, [buy('blade'), buy('sort')]);
    expect(w.s.upgrades).toMatchObject({ blade: 1, sort: 1 });
    expect(w.s.money).toBe(860);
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
  it('loads a save from before the eight upgrades and keeps partial scraping', () => {
    const a = onIsland(0);
    run(a, 3, [hold(0, 0, true)]);
    const file = JSON.parse(serialize(a, 0));
    file.s.upgrades = { blade: 1, boots: 2, belt: 1 };
    delete file.s.drops;
    Object.assign(file.s.players[0], { hitTimer: 0.2, hitTile: 5 });
    delete file.s.players[0].narrow;
    const b = deserialize(JSON.stringify(file))!.world;
    expect(b.s.upgrades).toEqual({ speed: 0, range: 0, belt: 1, blade: 1, boots: 2, magnet: 0, pole: 0, sort: 0, value: 0 });
    expect(b.s.drops).toEqual([]);
    expect(b.s.players[0]).not.toHaveProperty('hitTimer');
    expect(b.s.players[0].narrow).toBe(false);
    expect(dmgAt(b, 8, 19)).toBeCloseTo(0.5);
  });

  it('rejects broken saves', () => {
    expect(deserialize('{')).toBeNull();
    expect(deserialize(JSON.stringify({ v: 99 }))).toBeNull();
    expect(deserialize(null)).toBeNull();
  });
});
