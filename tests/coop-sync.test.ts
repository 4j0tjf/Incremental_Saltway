// The host's changes reach a guest and leave it with the same game (docs/requests/01-prototype.md, 01-2).
import { describe, expect, it } from 'vitest';
import { CoopGuest, CoopHost, type Full, type PatchMsg } from '../src/net/coop';
import { checkCommand } from '../src/net/commands';
import { apply, diff, wire, type Json } from '../src/net/patch';
import { step, type Command } from '../src/sim/step';
import { createWorld } from '../src/sim/world';

/** A host and one guest in memory, wired the way the relay wires them. */
function room() {
  const world = createWorld();
  const host = new CoopHost(world, 'room1');
  const guest = new CoopGuest();
  guest.pid = 2;
  const sent: string[] = [];
  const tick = (own: Command[] = []) => {
    const cmds = host.gather(own);
    step(world, cmds);
    const msg = host.afterStep(world);
    sent.push(msg);
    const out = guest.world ? guest.applyPatch(JSON.parse(msg) as PatchMsg) : 'ignored';
    world.events.length = 0;
    return out;
  };
  const seat = () => {
    tick([{ t: 'seat', pid: 2 }]);
    return guest.applyFull(JSON.parse(host.full(2)) as Full);
  };
  const same = () => JSON.stringify(guest.world!.s) === JSON.stringify(wire(world.s));
  return { world, host, guest, tick, seat, sent, same };
}

describe('patch', () => {
  it('turns one state into the next and back, for objects, arrays and removed keys', () => {
    const a = { n: 1, list: [1, 2, 3, { k: 1 }], o: { x: 1, y: 2 }, gone: 5, same: [1, 2] } as unknown as Json;
    const b = { n: 2, list: [1, 9, 3, { k: 2 }, 7, { z: 1 }], o: { x: 1, y: 3 }, add: { q: [1] }, same: [1, 2] } as unknown as Json;
    const p = diff(a, b)!;
    const c = JSON.parse(JSON.stringify(a));
    expect(apply(c, p)).toEqual(b);
    expect(diff(b, b)).toBeUndefined();
    // Shorter arrays shrink; nested replacement of a type works.
    const d = { arr: [1, 2, 3], v: [1] } as unknown as Json;
    const e = { arr: [1], v: { now: 'object' } } as unknown as Json;
    expect(apply(JSON.parse(JSON.stringify(d)), diff(d, e)!)).toEqual(e);
  });

  it('rounds numbers to three places on the wire', () => {
    expect(wire({ x: 1.23456789, y: 3, z: [0.0004] })).toEqual({ x: 1.235, y: 3, z: [0] });
  });
});

describe('host → guest', () => {
  it('a guest that has the record and every change holds exactly the host\'s game, tick after tick', () => {
    const r = room();
    expect(r.seat()).toBe('ok');
    r.world.s.money = 400;
    for (let i = 0; i < 200; i++) {
      const own: Command[] = [];
      if (i === 0) own.push({ t: 'input', pid: 1, mx: 1, my: 0, scrape: true });
      if (i === 5) expect(r.host.receive(r.world, 2, 1, { t: 'input', mx: 0, my: 1, scrape: false })).toBe(true);
      if (i === 30) expect(r.host.receive(r.world, 2, 2, { t: 'buy', key: 'speed' })).toBe(true);
      if (i === 31) expect(r.host.receive(r.world, 2, 3, { t: 'input', mx: 0, my: 0, scrape: false })).toBe(true);
      expect(r.tick(own)).toBe('ok');
      expect(r.same()).toBe(true);
    }
    expect(r.world.s.stats.removed).toBeGreaterThan(5);
    expect(r.guest.world!.s.upgrades.speed).toBe(1);
    expect(r.guest.acked).toBe(3);
    // The guest's derived map follows the changes too.
    expect(r.guest.world!.d.byId.size).toBe(r.world.s.buildings.length);
  });

  it('buildings and demolition travel', () => {
    const r = room();
    r.seat();
    r.world.s.money = 5000;
    r.world.s.upgrades.range = 0;
    expect(r.host.receive(r.world, 2, 1, { t: 'build', kind: 'buoy', x: 0, y: 16, dir: 1 })).toBe(true);
    r.tick();
    r.tick();
    expect(r.same()).toBe(true);
    expect(r.guest.world!.s.buildings.length).toBe(r.world.s.buildings.length);
    const added = r.guest.world!.s.buildings.length;
    expect(added).toBeGreaterThan(1);
    expect(r.guest.world!.d.occ.some((v) => v > 1)).toBe(true);
    r.host.receive(r.world, 2, 2, { t: 'demolish', x: 0, y: 16 });
    r.tick();
    expect(r.same()).toBe(true);
    expect(r.guest.world!.s.buildings.length).toBe(added - 1);
  });

  it('a change that is not the next one asks for the whole record again; a bad record is refused', () => {
    const r = room();
    r.seat();
    r.tick();
    const lost = r.host.afterStep(r.world);
    void lost; // this tick never reaches the guest
    expect(r.tick()).toBe('gap');
    expect(r.guest.applyFull(JSON.parse(r.host.full(2)))).toBe('ok');
    expect(r.tick()).toBe('ok');
    expect(r.same()).toBe(true);
    // A repeated or older change is ignored, never applied twice.
    const old = JSON.parse(r.sent[r.sent.length - 1]) as PatchMsg;
    expect(r.guest.applyPatch(old)).toBe('ignored');
    // A record without this seat, or a broken one, is not a game.
    const bad = JSON.parse(r.host.full(2)) as Full;
    bad.s.tile = bad.s.tile.slice(5);
    expect(new CoopGuest().applyFull(bad)).toBe('bad');
    const other = new CoopGuest();
    other.pid = 3;
    expect(other.applyFull(JSON.parse(r.host.full(3)))).toBe('bad');
    const g = new CoopGuest();
    g.pid = 2;
    expect(g.applyPatch(JSON.parse(r.sent[0]))).toBe('ignored'); // no record yet: nothing is applied
  });

  it('runs a guest command once: the same number again does nothing, and a made-up command never reaches the sim', () => {
    const r = room();
    r.seat();
    r.world.s.money = 1000;
    expect(r.host.receive(r.world, 2, 1, { t: 'buy', key: 'speed' })).toBe(true);
    expect(r.host.receive(r.world, 2, 1, { t: 'buy', key: 'speed' })).toBe(false);
    r.tick();
    expect(r.world.s.upgrades.speed).toBe(1);
    expect(r.host.receive(r.world, 2, 1, { t: 'buy', key: 'speed' })).toBe(false);
    r.tick();
    expect(r.world.s.upgrades.speed).toBe(1);
    for (const raw of [
      { t: 'nuke' }, { t: 'build', kind: 'toString', x: 1, y: 1, dir: 0 }, { t: 'build', kind: 'buoy', x: NaN, y: 1, dir: 0 },
      { t: 'build', kind: 'buoy', x: 1.5, y: 1, dir: 0 }, { t: 'buy', key: '__proto__' }, { t: 'seat', pid: 3 }, { t: 'input', mx: 1e9, my: 0, scrape: true },
      null, 'text', { t: 'area', area: { x: 0, y: 0, w: -1, h: 3 } }, { t: 'hire', count: 1e9 },
    ]) {
      expect(r.host.receive(r.world, 2, 100 + Math.floor(Math.random() * 1e6), raw)).toBe(false);
    }
    expect(() => r.tick()).not.toThrow();
    // Pid in a command is the seat the server gave, whatever the guest wrote.
    expect(checkCommand({ t: 'buy', pid: 1, key: 'speed' }, 2, { w: 64, h: 40 })).toMatchObject({ pid: 2 });
  });

  it('a screen that comes back to a seat it used before numbers its commands after the host\'s last one, so none is dropped', () => {
    const r = room();
    r.seat();
    r.world.s.money = 1000;
    // The first screen of seat 2 ran three commands, then the person left and joined again with a new screen.
    for (let i = 1; i <= 3; i++) expect(r.host.receive(r.world, 2, i, { t: 'buy', key: 'speed' })).toBe(true);
    r.tick();
    const back = new CoopGuest();
    back.pid = 2;
    expect(back.applyFull(JSON.parse(r.host.full(2)) as Full)).toBe('ok');
    expect(back.acked).toBe(3);
    const c = { t: 'buy', key: 'range' } as Command;
    const seq = back.next(c);
    expect(seq).toBe(4);
    expect(r.host.receive(r.world, 2, seq!, c)).toBe(true);
    r.tick();
    expect(r.world.s.upgrades.range).toBe(1);
  });

  it('keeps the order commands ran in, tick by tick, so a tick can be replayed', () => {
    const r = room();
    r.seat();
    r.host.receive(r.world, 2, 1, { t: 'input', mx: 0, my: 0, scrape: false });
    r.tick([{ t: 'input', pid: 1, mx: 1, my: 0, scrape: false }]);
    const last = r.host.log[r.host.log.length - 1];
    expect(last.order).toEqual([[1, 0], [2, 1]]);
    expect(last.tick).toBe(r.host.tick);
  });

  it('a seat added mid-game stands on the dock, not inside the rock', () => {
    const r = room();
    r.tick([{ t: 'seat', pid: 2 }, { t: 'seat', pid: 3 }, { t: 'seat', pid: 4 }]);
    const ps = r.world.s.players;
    expect(ps.map((p) => p.id)).toEqual([1, 2, 3, 4]);
    for (const p of ps) expect(Math.floor(p.x)).toBe(2);
    expect(new Set(ps.map((p) => p.y)).size).toBe(4);
  });

  it('sends events with who caused them, and a guest\'s refusal belongs to that guest', () => {
    const r = room();
    r.seat();
    r.world.s.money = 0;
    r.host.receive(r.world, 2, 1, { t: 'buy', key: 'speed' });
    r.world.events.length = 0;
    const cmds = r.host.gather([]);
    step(r.world, cmds);
    const msg = JSON.parse(r.host.afterStep(r.world)) as PatchMsg;
    const err = msg.ev!.find((e) => e.type === 'error');
    expect(err?.by).toBe(2);
  });

  it('stays under 20 KB/s for two players working, and tells the size of the first record', () => {
    const r = room();
    r.seat();
    r.world.s.money = 20000;
    const full = r.host.full(2).length;
    let bytes = 0;
    const N = 600; // one minute
    for (let i = 0; i < N; i++) {
      const own: Command[] = [];
      if (i === 0) own.push({ t: 'input', pid: 1, mx: 1, my: 0, scrape: true });
      if (i === 20) own.push({ t: 'build', pid: 1, kind: 'intake', x: 17, y: 15, dir: 1 }, { t: 'build', pid: 1, kind: 'press', x: 20, y: 15, dir: 1 });
      if (i === 40) r.host.receive(r.world, 2, 1, { t: 'build', kind: 'buoy', x: 17, y: 14, dir: 1 });
      r.tick(own);
      bytes += r.sent[r.sent.length - 1].length;
    }
    const kbps = bytes / 1024 / (N / 10);
    console.log(`first record ${(full / 1024).toFixed(1)} KB, changes ${kbps.toFixed(2)} KB/s over ${N / 10} s`);
    expect(r.same()).toBe(true);
    expect(kbps).toBeLessThan(20);
  });
});
