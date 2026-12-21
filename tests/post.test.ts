import { describe, expect, it } from 'vitest';
import { hitInterval } from '../src/sim/data';
import { START } from '../src/sim/map';
import {
  dugMarked, ENVELOPE, findPostTarget, gearSlots, guidePath, isDone, ISLE, isleMission, MARKED, missionBar, missionLock, POOLS, postProps,
  RESIDENT_BOX, stamps, TEST_BUOY, TIDE_TIME,
} from '../src/sim/post';
import { deserialize, serialize } from '../src/sim/save';
import { applyCommands, step, walkable, type Command } from '../src/sim/step';
import { T, type GameEvent, type World } from '../src/sim/types';
import { allDecor, capacity, createWorld, findInteract, hitTime, idx } from '../src/sim/world';

const run = (w: World, ticks: number, first: Command[] = []) => {
  for (let i = 0; i < ticks; i++) step(w, i === 0 ? first : []);
};
const E: Command = { t: 'post', pid: 1 };
const hold = (mx: number, my: number, scrape: boolean): Command => ({ t: 'input', pid: 1, mx, my, scrape });
const at = (w: World, x: number, y: number, face: 0 | 1 | 2 | 3 = 1) => Object.assign(w.s.players[0], { x, y, face });
const events = (w: World) => w.events.splice(0);
const tileAt = (w: World, x: number, y: number) => w.s.tile[idx(w.s, x, y)];

/** A harbour after the first upgrade: the notebook is open. */
function opened() {
  const w = createWorld();
  w.s.money = 20;
  step(w, [{ t: 'buy', pid: 1, key: 'speed' }]);
  return w;
}

/** Letter 01 delivered the way the player would: envelope by the dock, then the red-roof mailbox. */
function deliverFirst(w: World) {
  at(w, ENVELOPE.x + 0.5, ENVELOPE.y + 0.8);
  step(w, [E]);
  at(w, RESIDENT_BOX.x + 0.5, RESIDENT_BOX.y + 1.4, 0);
  step(w, [E]);
}

/** Stand under gate n's wheel on the north bank of 물때섬. */
const atGate = (w: World, n: number) => at(w, ISLE.gates[n].x + 1.5, 9.5, 0);
const atBell = (w: World) => at(w, 23.5, 10.5, 3);

function onTide() {
  const w = opened();
  deliverFirst(w);
  step(w, [{ t: 'sail', pid: 1, to: 'tide' }]);
  events(w);
  return w;
}

describe('notebook and letters at 흰부두 (GDD 33)', () => {
  it('opens the notebook with the first upgrade and gates the letters', () => {
    const w = createWorld();
    expect(missionLock(w.s, 1)).toBe('첫 강화 후');
    w.s.money = 20;
    step(w, [{ t: 'buy', pid: 1, key: 'speed' }]);
    expect(w.events.some((e) => e.type === 'notebook')).toBe(true);
    expect(missionLock(w.s, 1)).toBeNull();
    expect(missionLock(w.s, 2)).toBe('첫 편지 배달 후');
    expect(missionLock(w.s, 3)).toBe('첫 편지 배달 후');
    expect(postProps(w.s).some((o) => o.kind === 'post' && o.x === ENVELOPE.x && o.y === ENVELOPE.y)).toBe(true);
  });

  it('delivers the wet letter: envelope, mailbox, one stamp, the route and a mailbox at the lot', () => {
    const w = opened();
    at(w, ENVELOPE.x + 0.5, ENVELOPE.y + 0.8);
    // The envelope is nearer than the dock, so E picks it up.
    expect(findPostTarget(w, w.s.players[0])?.t.kind).toBe('envelope');
    step(w, [E]);
    expect(w.s.post.envelope).toBe(true);
    expect(missionBar(w.s, 1)).toMatchObject({ label: '배달 단계', have: 1, need: 2 });
    at(w, RESIDENT_BOX.x + 0.5, RESIDENT_BOX.y + 1.4, 0);
    expect(findPostTarget(w, w.s.players[0])?.t.text).toBe('젖은 편지 배달');
    events(w);
    step(w, [E]);
    expect(isDone(w.s, 1)).toBe(true);
    expect(w.events).toContainEqual(expect.objectContaining({ type: 'stamp', id: 1, count: 1 }));
    expect(isleMission(w.s)).toBe(25);
    expect(missionLock(w.s, 2)).toBeNull();
    expect(missionLock(w.s, 3)).toBe('첫 자동 매출 후');
    expect(allDecor(w.s).some((o) => o.kind === 'post' && o.variant === 1)).toBe(true);
  });

  it('walks from the dock to the envelope and on to the mailbox (the 길잡이 path)', () => {
    const w = opened();
    const p = w.s.players[0];
    const walk = (x: number, y: number) => walkable(w, x, y);
    const toEnvelope = guidePath(p, { ...ENVELOPE, w: 1, h: 1 }, walk, w.s.w, w.s.h)!;
    expect(toEnvelope.length).toBeGreaterThan(1);
    expect(toEnvelope.length).toBeLessThan(8);
    at(w, ENVELOPE.x + 0.5, ENVELOPE.y + 0.5);
    const toBox = guidePath(p, { ...RESIDENT_BOX, w: 1, h: 1 }, walk, w.s.w, w.s.h)!;
    expect(toBox.every(([x, y]) => walkable(w, x, y))).toBe(true);
    expect(toBox.length).toBeLessThan(30); // well under the three minutes GDD 36 aims for
  });

  it('keeps a half-scraped tile at 50% through the notebook and a delivery (GDD 36)', () => {
    const w = opened();
    // Hardness 1 at speed 1 takes 0.5 s: 0.25 s is half.
    at(w, 8.5, 20.5, 0);
    w.s.post.envelope = false;
    const k = idx(w.s, 8, 19);
    run(w, 3, [hold(0, 0, true)]);
    step(w, [hold(0, 0, false)]);
    const half = w.s.dmg[k];
    expect(half).toBeCloseTo(0.6, 5);
    applyCommands(w, [{ t: 'track', pid: 1, id: 1 }]); // J, then E on the letter while paused
    expect(w.s.players[0].track).toBe(1);
    deliverFirst(w);
    expect(w.s.dmg[k]).toBe(half);
    // Back with the 덧날 later: only what is left is scraped, at the faster rate.
    w.s.post.gear = ['edge'];
    expect(hitTime(w.s)).toBeCloseTo(hitInterval(w.s.upgrades, 0.1));
    at(w, 8.5, 20.5, 0);
    run(w, 2, [hold(0, 0, true)]);
    expect(tileAt(w, 8, 19)).not.toBe(T.Salt);
  });

  it('opens the gull path by digging the four marked tiles, then floats the boat', () => {
    const w = opened();
    deliverFirst(w);
    expect(POOLS.every(([x, y]) => tileAt(w, x, y) === T.Canal)).toBe(true);
    expect(dugMarked(w.s)).toBe(0);
    // From the west pool, dig east: each tile floods from the pool and becomes the next place to stand.
    for (const [x, y] of MARKED) {
      at(w, x - 0.5, y + 0.5, 1);
      run(w, 6, [hold(0, 0, true)]);
      step(w, [hold(0, 0, false)]);
      expect(tileAt(w, x, y)).toBe(T.Canal);
    }
    expect(dugMarked(w.s)).toBe(4);
    at(w, POOLS[0][0] + 0.5, POOLS[0][1] + 0.5);
    events(w);
    step(w, [E]);
    expect(w.events.some((e) => e.type === 'paperBoat')).toBe(true);
    expect(isDone(w.s, 2)).toBe(true);
  });

  it('counts the gull path as open if it was dug before the letter came', () => {
    const w = opened();
    for (const [x, y] of MARKED) w.s.tile[idx(w.s, x, y)] = T.Flat;
    deliverFirst(w);
    at(w, POOLS[0][0] + 0.5, POOLS[0][1] + 1.5);
    step(w, [E]);
    expect(isDone(w.s, 2)).toBe(true);
  });

  it('turns the test buoy east after the first auto sale and sends two oil barrels', () => {
    const w = opened();
    deliverFirst(w);
    at(w, TEST_BUOY.x + 1.5, TEST_BUOY.y + 1.5);
    expect(findPostTarget(w, w.s.players[0])).toBeNull();
    w.s.stats.firstAutoSale = true;
    step(w, [E]);
    expect(w.s.post.buoy).toBe(0);
    run(w, 20);
    expect(w.s.post.barrels).toBe(0);
    step(w, [E]);
    expect(w.s.post.buoy).toBe(1);
    run(w, 15);
    expect(w.s.post.barrels).toBe(1);
    run(w, 15);
    expect(isDone(w.s, 3)).toBe(true);
    expect(stamps(w.s)).toBe(2);
  });
});

describe('물때섬 sluices (GDD 34)', () => {
  it('sails only once the route is open and lands on the island', () => {
    const w = opened();
    step(w, [{ t: 'sail', pid: 1, to: 'tide' }]);
    expect(w.s.players[0].at).toBe('main');
    deliverFirst(w);
    step(w, [{ t: 'sail', pid: 1, to: 'tide' }]);
    const p = w.s.players[0];
    expect(p.at).toBe('tide');
    expect([p.x, p.y]).toEqual([ISLE.arrive.x, ISLE.arrive.y]);
    expect(findInteract(w, p)).toBeNull();
    // Walking stays on the island's paths: north from the landing goes up the bridge, not into the canal.
    run(w, 10, [hold(0, -1, false)]);
    expect(p.y).toBeLessThan(ISLE.arrive.y - 2);
    at(w, 20.5, 16.5);
    run(w, 10, [hold(0, -1, false)]);
    expect(p.y).toBeGreaterThan(16);
    step(w, [{ t: 'sail', pid: 1, to: 'main' }]);
    expect([p.at, p.x, p.y]).toEqual(['main', START.x, START.y]);
  });

  it('runs the tide only while someone is on the island and turns every 30 s', () => {
    const w = opened();
    deliverFirst(w);
    run(w, 50);
    expect(w.s.post.isle.left).toBe(TIDE_TIME);
    step(w, [{ t: 'sail', pid: 1, to: 'tide' }]); // this tick already counts
    run(w, 298);
    expect(w.s.post.isle.tide).toBe('low');
    step(w);
    expect(w.s.post.isle.tide).toBe('high');
  });

  it('25: opens 1 → 2 → 3 at low tide, shuts a gate opened out of order, fills the pans at high tide', () => {
    const w = onTide();
    const i = w.s.post.isle;
    atGate(w, 1);
    step(w, [E]);
    expect(i.gates).toEqual([false, false, false]);
    expect(w.events.some((e) => e.type === 'error')).toBe(true);
    for (const n of [0, 1, 2]) {
      atGate(w, n);
      step(w, [E]);
    }
    expect(i.gates).toEqual([true, true, true]);
    expect(i.pans).toEqual([false, false, false]); // reserved: nothing flows at low tide
    atBell(w);
    events(w);
    step(w, [E]);
    expect(i.tide).toBe('high');
    expect(i.pans).toEqual([true, true, true]);
    expect(w.events).toContainEqual(expect.objectContaining({ type: 'stamp', id: 25, count: 2 }));
    expect(isleMission(w.s)).toBe(26);
  });

  it('25: keeps a filled pan when the tide goes out and a later gate is shut', () => {
    const w = onTide();
    const i = w.s.post.isle;
    atGate(w, 0);
    step(w, [E]);
    atBell(w);
    step(w, [E]);
    expect(i.pans).toEqual([true, false, false]);
    step(w, [E]);
    expect(i.tide).toBe('low');
    expect(i.pans).toEqual([true, false, false]);
    expect(missionBar(w.s, 25)).toMatchObject({ have: 1, need: 3 });
  });

  it('26: loses the boat through an open gate 2, holds it at high tide, then floats it 3 → 1 on the ebb', () => {
    const w = onTide();
    w.s.post.done.push(25);
    const i = w.s.post.isle;
    i.gates = [false, true, true];
    at(w, ISLE.stand.x + 0.5, 9.5, 0);
    expect(findPostTarget(w, w.s.players[0])?.t.kind).toBe('stand');
    step(w, [E]);
    expect(i.boat).toBeCloseTo(ISLE.gates[2].canal - 0.3); // launched, and the ebb already moved it
    run(w, 40);
    expect(i.boat).toBe(-1); // sucked into gate 2
    i.gates[1] = false;
    atBell(w);
    step(w, [E]); // high tide
    at(w, ISLE.stand.x + 0.5, 9.5, 0);
    step(w, [E]);
    run(w, 30);
    expect(i.boat).toBe(ISLE.gates[2].canal); // the flood holds it at gate 3
    atBell(w);
    step(w, [E]); // low tide: west
    run(w, 120);
    expect(i.boat).toBe(ISLE.gates[0].canal); // waiting at the shut gate 1
    atGate(w, 0);
    step(w, [E]);
    step(w);
    expect(isDone(w.s, 26)).toBe(true);
  });

  it('27: fills both ponds, shuts the centre, survives a low tide and is confirmed by the bell', () => {
    const w = onTide();
    w.s.post.done.push(25, 26);
    const i = w.s.post.isle;
    i.gates = [true, true, true];
    atBell(w);
    step(w, [E]);
    run(w, 31);
    expect(i.ponds).toEqual([1, 1]);
    // A first try with the centre still open: the ebb drains them.
    step(w, [E]);
    run(w, 10);
    expect(i.ponds[0]).toBeLessThan(1);
    expect(i.held).toBe(false);
    step(w, [E]); // high again
    run(w, 31);
    atGate(w, 1);
    step(w, [E]); // shut the centre
    expect(i.gates[1]).toBe(false);
    atBell(w);
    step(w, [E]); // low tide with the water held
    expect(i.held).toBe(true);
    run(w, 50);
    expect(i.ponds).toEqual([1, 1]);
    step(w, [E]); // the bell ends the low tide: confirmed
    expect(isDone(w.s, 27)).toBe(true);
    expect(isleMission(w.s)).toBeNull();
  });
});

describe('stamps and gear (GDD 35)', () => {
  it('raises the post office at four stamps with one gear slot', () => {
    const w = opened();
    w.s.post.done.push(1, 25, 26);
    expect(gearSlots(stamps(w.s))).toBe(0);
    expect(postProps(w.s).some((o) => o.kind === 'house' && o.x === 14)).toBe(false);
    w.s.post.done.push(27);
    expect(gearSlots(stamps(w.s))).toBe(1);
    expect(postProps(w.s).some((o) => o.kind === 'house' && o.x === 14)).toBe(true);
    at(w, 15.5, 4.6, 0);
    w.dirty = true;
    step(w);
    expect(findPostTarget(w, w.s.players[0])?.t.kind).toBe('workbench');
  });

  it('refuses gear before four stamps', () => {
    const w = opened();
    step(w, [{ t: 'equip', pid: 1, key: 'edge' }]);
    expect(w.s.post.gear).toEqual([]);
    expect(w.events.some((e) => e.type === 'error')).toBe(true);
  });

  it('applies the 덧날 and the post bag, swaps the one slot, and moves what no longer fits to the recovery box', () => {
    const w = opened();
    w.s.post.done.push(1, 25, 26, 27);
    const base = capacity(w.s);
    step(w, [{ t: 'equip', pid: 1, key: 'bag' }]);
    expect(capacity(w.s)).toBe(base + 5);
    w.s.players[0].inv.salt = base + 5;
    step(w, [{ t: 'equip', pid: 1, key: 'edge' }]);
    expect(w.s.post.gear).toEqual(['edge']);
    expect(capacity(w.s)).toBe(base);
    expect(w.s.players[0].inv.salt).toBe(base);
    expect(w.s.recovery.salt).toBe(5);
    expect(hitTime(w.s)).toBeCloseTo(0.6 / (1 + 0.2 + 0.1));
    step(w, [{ t: 'equip', pid: 1, key: 'edge' }]);
    expect(w.s.post.gear).toEqual([]);
  });
});

describe('post office saves (GDD 36)', () => {
  it('round-trips letters, devices, the island and gear', () => {
    const w = onTide();
    atGate(w, 0);
    step(w, [E]);
    run(w, 7);
    const b = deserialize(serialize(w, 0))!.world;
    expect(JSON.stringify(b.s)).toBe(JSON.stringify(w.s));
    run(w, 100);
    run(b, 100);
    expect(JSON.stringify(b.s)).toBe(JSON.stringify(w.s));
  });

  it('starts an old save with an empty notebook, reading the upgrades it already bought', () => {
    const w = createWorld();
    const file = JSON.parse(serialize(w, 0));
    delete file.s.post;
    delete file.s.players[0].at;
    delete file.s.players[0].track;
    file.s.upgrades = { speed: 2 };
    for (const [x, y] of POOLS) file.s.tile[y * file.s.w + x] = T.Salt;
    const b = deserialize(JSON.stringify(file))!.world;
    expect(b.s.post.done).toEqual([]);
    expect(b.s.players[0]).toMatchObject({ at: 'main', track: 0 });
    expect(missionLock(b.s, 1)).toBeNull();
    expect(POOLS.every(([x, y]) => b.s.tile[idx(b.s, x, y)] === T.Canal)).toBe(true);
    run(b, 5);
  });
});

// Keep the event union honest: every post event the UI handles has a shape the sim emits.
const _shapes: GameEvent['type'][] = ['notebook', 'stamp', 'pickup', 'paperBoat', 'buoyTurn', 'barrel', 'gate', 'tide', 'pan', 'boat', 'sail', 'equip'];
void _shapes;
