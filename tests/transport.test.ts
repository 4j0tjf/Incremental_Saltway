import { describe, expect, it } from 'vitest';
import { INTAKE_CAP } from '../src/sim/data';
import { step, type Command } from '../src/sim/step';
import { T, type Dir, type World } from '../src/sim/types';
import { createWorld, diagnose, findInteract, idx } from '../src/sim/world';

// Issue #8: an intake on the right-hand spring. The first spring has a canal laid to its side from the start;
// the second stands in open salt, so its salt cannot leave until the player digs a canal to it.

const W_SPRING = { x: 17, y: 14 }; // 2 × 2 over the first spring (17, 15)
const E_SPRING = { x: 50, y: 11 }; // 2 × 2 over the second spring (51, 12)

const world = () => {
  const w = createWorld();
  w.s.money = 1_000_000;
  Object.assign(w.s.players[0], { x: 30.5, y: 30.5 }); // out of the way of every footprint
  return w;
};
const run = (w: World, ticks: number, first: Command[] = []) => {
  for (let i = 0; i < ticks; i++) step(w, i === 0 ? first : []);
};
const build = (w: World, kind: 'intake' | 'buoy' | 'shipper', x: number, y: number, dir: Dir = 0) => {
  const before = w.s.buildings.length;
  run(w, 1, [{ t: 'build', pid: 1, kind, x, y, dir }]);
  expect(w.s.buildings.length, `${kind} at (${x}, ${y})`).toBe(before + 1);
  return w.s.buildings[w.s.buildings.length - 1];
};
const setTile = (w: World, x: number, y: number, t: number) => {
  const k = idx(w.s, x, y);
  w.s.tile[k] = t;
  w.s.hard[k] = 0;
};

describe('intake on the far spring (issue #8)', () => {
  it('makes salt at the same pace as the first spring, and the hand pickup works from either', () => {
    const w = world();
    const near = build(w, 'intake', W_SPRING.x, W_SPRING.y);
    const far = build(w, 'intake', E_SPRING.x, E_SPRING.y);
    run(w, 100);
    expect(near.out.salt).toBe(5);
    expect(far.out.salt).toBe(5);
    expect(near.status).toBe('ok');
    expect(far.status).toBe('ok');
    const p = w.s.players[0];
    Object.assign(p, { x: far.x + far.w + 0.3, y: far.y + 0.5 });
    expect(findInteract(w, p)).toMatchObject({ kind: 'take', item: 'salt', count: 5 });
  });

  it('a canal dug 46 tiles from the sea floods all the way to the island, and buoys carry salt to a shipper', () => {
    const w = world();
    const Y = 12;
    // The player scrapes the last tile beside the sea: a dry pocket floods only if it touches water.
    for (let x = 4; x <= 49; x++) setTile(w, x, Y, T.Flat);
    setTile(w, 3, Y, T.Salt);
    w.s.hard[idx(w.s, 3, Y)] = 1;
    Object.assign(w.s.players[0], { x: 3.5, y: Y - 0.5, face: 2 });
    run(w, 40, [{ t: 'input', pid: 1, mx: 0, my: 0, scrape: true }]);
    run(w, 1, [{ t: 'input', pid: 1, mx: 0, my: 0, scrape: false }]);
    for (const x of [3, 4, 25, 49]) expect(w.s.tile[idx(w.s, x, Y)], `x ${x}`).toBe(T.Canal);

    // Put the player back out of the way, then build: intake → 4 buoys of 8 tiles → shipper on the first island.
    Object.assign(w.s.players[0], { x: 30.5, y: 30.5 });
    for (let x = 17; x <= 21; x++) setTile(w, x, Y, T.Ground); // island B's ground, which the straight test canal ran over
    build(w, 'intake', E_SPRING.x, E_SPRING.y);
    for (const x of [49, 41, 33, 25]) build(w, 'buoy', x, Y, 3);
    const shipper = build(w, 'shipper', 20, 12);
    run(w, 400);
    expect(shipper.inp.salt).toBeGreaterThan(0);
  });

  it('with no water beside it, the full intake says so and names the nearest canal; with water it asks for a buoy', () => {
    const w = world();
    const intake = build(w, 'intake', E_SPRING.x, E_SPRING.y);
    run(w, INTAKE_CAP * 20 + 10);
    expect(intake.status).toBe('full');
    const none = diagnose(w)!;
    expect(none.title).toBe('옆에 물길이 없어요');
    expect(none.text).toMatch(/서쪽 약 \d+칸/);
    expect(none.mark).toBe(intake.id);

    setTile(w, 49, 12, T.Canal); // a canal reaches its side
    step(w);
    expect(diagnose(w)!.title).toBe('내보낼 부표가 없어요');
  });
});
