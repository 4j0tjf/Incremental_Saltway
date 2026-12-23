// Co-op between two browsers (docs/requests/01-prototype.md, 01-1 and 01-2).
//
// The host's browser runs the one game. Guests send what they want to do (a Command); the host puts it in the same
// queue as its own, runs the existing 100 ms step once, and tells every guest what changed. A guest never runs the
// step: it shows what the host confirmed, and only moves its own character a little ahead of that.
import { TICK } from '../sim/data';
import type { Command } from '../sim/step';
import type { GameEvent, Player, SimState, World } from '../sim/types';
import { derive, worldFromState } from '../sim/world';
import { checkCommand } from './commands';
import { apply, diff, touched, wire, type Json, type Patch } from './patch';

export const PROTOCOL = 1;
/** Ticks of the order the host processed commands in, kept so a tick can be replayed or looked at afterwards (01-2). */
const LOG_TICKS = 600;
const MAX_EVENTS = 60;

export interface Seat {
  pid: number;
  name: string;
  online: boolean;
  ready: boolean;
  /** Seconds the seat is still held while its connection is down. */
  left?: number;
}
export interface RoomView {
  id: string;
  code: string;
  max: number;
  host: number;
  seats: Seat[];
}

export interface Full {
  t: 'full';
  to?: number;
  v: number;
  room: string;
  tick: number;
  s: SimState;
  /** Last command number the host has processed for each seat. */
  acks: Record<number, number>;
}
export interface PatchMsg {
  t: 'patch';
  base: number;
  tick: number;
  p: Patch | 0;
  a?: Record<number, number>;
  ev?: GameEvent[];
}

// ── host ──

export class CoopHost {
  tick = 0;
  /** What every guest has by now: the state as it was last sent. */
  private last: SimState;
  readonly acks: Record<number, number> = {};
  private told: Record<number, number> = {};
  private inbox: { pid: number; seq: number; cmd: Command }[] = [];
  /** Who the commands of each tick came from, in the order they ran. */
  readonly log: { tick: number; order: [pid: number, seq: number][] }[] = [];
  private pendingOrder: [number, number][] = [];

  constructor(world: World, readonly room: string) {
    this.last = wire(world.s);
  }

  /** A guest's command from the relay. Returns false for a repeat, an unknown command or a seat that is not in the world. */
  receive(world: World, pid: number, seq: number, raw: unknown): boolean {
    if (!Number.isSafeInteger(seq) || seq <= (this.acks[pid] ?? 0)) return false; // a re-sent number is never run again
    this.acks[pid] = seq;
    if (!world.s.players.some((p) => p.id === pid)) return false;
    const cmd = checkCommand(raw, pid, world.s);
    if (cmd) this.inbox.push({ pid, seq, cmd });
    return !!cmd;
  }

  /** The commands for the next tick: the host's own first, then guests' in the order they arrived. */
  gather(own: Command[], hostPid = 1): Command[] {
    const out = own.slice();
    this.pendingOrder = own.map((c) => [c.pid ?? hostPid, 0]);
    for (const m of this.inbox) {
      out.push(m.cmd);
      this.pendingOrder.push([m.pid, m.seq]);
    }
    this.inbox = [];
    return out;
  }

  /** After the host's `step`: what changed since the last message, ready to send to every guest. */
  afterStep(world: World): string {
    this.tick++;
    const cur = wire(world.s);
    const p = diff(this.last as unknown as Json, cur as unknown as Json);
    this.last = cur;
    const a: Record<number, number> = {};
    let any = false;
    for (const k of Object.keys(this.acks)) {
      const pid = Number(k);
      if (this.told[pid] !== this.acks[pid]) {
        a[pid] = this.told[pid] = this.acks[pid];
        any = true;
      }
    }
    const msg: PatchMsg = { t: 'patch', base: this.tick - 1, tick: this.tick, p: p ?? 0 };
    if (any) msg.a = a;
    if (world.events.length) msg.ev = world.events.slice(0, MAX_EVENTS);
    this.log.push({ tick: this.tick, order: this.pendingOrder });
    if (this.log.length > LOG_TICKS) this.log.shift();
    this.pendingOrder = [];
    return JSON.stringify(msg);
  }

  /** The whole record for a guest who just arrived, or who asked again after missing a tick. */
  full(to?: number): string {
    const msg: Full = { t: 'full', v: PROTOCOL, room: this.room, tick: this.tick, s: this.last, acks: { ...this.acks } };
    if (to !== undefined) msg.to = to;
    return JSON.stringify(msg);
  }
}

// ── guest ──

export type Applied = 'ok' | 'ignored' | 'gap' | 'bad';

/** A command waits here until the host's answer names its number. */
const lockKey = (c: Command): string => {
  switch (c.t) {
    case 'buy': return `buy:${c.key}`;
    case 'modBuy': case 'modEquip': return `${c.t}:${c.line}`;
    case 'saleBuy': case 'saleToggle': case 'areaAuto': case 'hire': return c.t;
    case 'role': return `role:${c.role}`;
    case 'build': return `build:${c.x},${c.y}`;
    case 'demolish': return `demolish:${c.x},${c.y}`;
    default: return '';
  }
};

export class CoopGuest {
  world: World | null = null;
  tick = -1;
  room = '';
  /** My seat. */
  pid = 0;
  seq = 0;
  /** Commands the host has not confirmed yet, by lock key → command number. */
  private waiting = new Map<string, number>();
  private order: { seq: number; key: string }[] = [];
  /** Last number the host confirmed for me. */
  acked = 0;
  /** Positions at the previous and the latest state, for drawing between them. */
  prev: { x: number; y: number }[] = [];
  /** Seconds since the latest state arrived. */
  since = 0;

  /** The host's record. Rejects one that is not a whole game, so a broken record never becomes the world. */
  applyFull(m: Full): Applied {
    const s = m.s;
    try {
      if (m.v !== PROTOCOL || !s || s.version !== 1 || !Number.isInteger(s.w) || !Number.isInteger(s.h) || s.w < 8 || s.h < 8 || s.w > 512 || s.h > 512) return 'bad';
      const n = s.w * s.h;
      if (![s.tile, s.hard, s.dmg, s.crack].every((a) => Array.isArray(a) && a.length === n)) return 'bad';
      if (!Array.isArray(s.players) || !s.players.some((p) => p.id === this.pid) || !Array.isArray(s.buildings) || !s.market || !s.post || !s.upgrades) return 'bad';
      this.world = worldFromState(s);
    } catch {
      this.world = null;
      return 'bad';
    }
    this.tick = m.tick;
    this.room = m.room;
    this.acked = m.acks?.[this.pid] ?? this.acked;
    // A new screen for a seat that already ran commands (left and came back): the host would drop numbers it has seen.
    this.seq = Math.max(this.seq, this.acked);
    this.release();
    this.prev = s.players.map((p) => ({ x: p.x, y: p.y }));
    this.since = 0;
    return 'ok';
  }

  applyPatch(m: PatchMsg): Applied {
    const w = this.world;
    if (!w) return 'ignored'; // the record has not arrived yet
    if (m.tick <= this.tick) return 'ignored'; // an old or repeated change
    if (m.base !== this.tick) return 'gap'; // one is missing: ask for the whole record again
    this.prev = w.s.players.map((p) => ({ x: p.x, y: p.y }));
    try {
      if (m.p) {
        const keys = touched(m.p);
        apply(w.s as unknown as Json, m.p);
        if (keys.has('buildings') || keys.has('tile') || keys.has('decor') || keys.has('post')) derive(w);
        // The players list can change length; keep the drawing positions in step with it.
        while (this.prev.length < w.s.players.length) this.prev.push({ x: w.s.players[this.prev.length].x, y: w.s.players[this.prev.length].y });
      }
    } catch {
      return 'bad';
    }
    this.tick = m.tick;
    if (m.a?.[this.pid] !== undefined) {
      this.acked = Math.max(this.acked, m.a[this.pid]);
      this.release();
    }
    if (m.ev) for (const e of m.ev) w.events.push(e);
    this.since = 0;
    return 'ok';
  }

  private release() {
    for (const [key, seq] of this.waiting) if (seq <= this.acked) this.waiting.delete(key);
    this.order = this.order.filter((o) => o.seq > this.acked);
  }

  /** Whether this command is already waiting for an answer: a second press of a buy button does nothing. */
  locked(c: Command): boolean {
    const k = lockKey(c);
    return !!k && this.waiting.has(k);
  }

  /** Number a command for sending. Returns null if the same request is still waiting. */
  next(c: Command): number | null {
    if (this.locked(c)) return null;
    const seq = ++this.seq;
    const k = lockKey(c);
    if (k) {
      this.waiting.set(k, seq);
      this.order.push({ seq, key: k });
    }
    return seq;
  }

  /** The guest's seat in the world, once the record is in. */
  me(): Player | undefined {
    return this.world?.s.players.find((p) => p.id === this.pid);
  }

  /** How far the latest state's interpolation has gone, 0 to 1. */
  alpha(): number {
    return Math.min(1, this.since / TICK);
  }
}

// ── the connection ──

export type LinkError = 'offline' | 'closed';

export interface Handlers {
  message(m: Record<string, unknown> & { t: string }): void;
  close(code: number): void;
}

/** One WebSocket to the server PC, with a round-trip measure. The WebSocket class is a parameter for the tests. */
export class CoopLink {
  private ws: WebSocket | null = null;
  rtt = 0;
  private pings = new Map<number, number>();
  private n = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  open = false;
  /** When anything last arrived from the server: the pongs alone come every 2 s. */
  private lastRx = performance.now();

  constructor(private url: string, private h: Handlers, private WS: typeof WebSocket = WebSocket) {}

  connect(timeoutMs = 6000): Promise<void> {
    return new Promise((ok, fail) => {
      let settled = false;
      const done = (err?: LinkError) => {
        if (settled) return;
        settled = true;
        clearTimeout(t);
        if (err) {
          this.ws?.close();
          fail(new Error(err));
        } else ok();
      };
      const t = setTimeout(() => done('offline'), timeoutMs);
      let ws: WebSocket;
      try {
        ws = new this.WS(this.url);
      } catch {
        return done('offline');
      }
      this.ws = ws;
      ws.addEventListener('error', () => done('offline'));
      ws.addEventListener('close', (e) => {
        const was = this.open;
        this.open = false;
        if (this.timer) clearInterval(this.timer);
        if (!settled) done('offline');
        else if (was) this.h.close(e.code);
      });
      ws.addEventListener('message', (e) => {
        let m: { t?: string };
        try {
          m = JSON.parse(String(e.data));
        } catch {
          return;
        }
        if (!m || typeof m.t !== 'string') return;
        this.lastRx = performance.now();
        if (m.t === 'pong') {
          const at = this.pings.get((m as { n?: number }).n ?? -1);
          if (at !== undefined) {
            this.pings.delete((m as { n?: number }).n ?? -1);
            this.rtt = this.rtt ? this.rtt * 0.7 + (performance.now() - at) * 0.3 : performance.now() - at;
          }
          return;
        }
        if (m.t === 'hello') {
          this.open = true;
          done();
        }
        this.h.message(m as Record<string, unknown> & { t: string });
      });
    });
  }

  /** Measure the round trip every few seconds while connected. */
  startPings(everyMs = 2000) {
    this.ping();
    this.timer = setInterval(() => this.ping(), everyMs);
  }

  private ping() {
    const n = ++this.n;
    this.pings.set(n, performance.now());
    if (this.pings.size > 8) this.pings.delete(this.pings.keys().next().value as number);
    this.send({ t: 'ping', n });
  }

  /** The tab was asleep and timers stood still: give the line a fresh 8 s to answer before calling it dead. */
  refresh() {
    this.lastRx = performance.now();
    this.ping();
  }

  send(m: unknown): boolean {
    if (!this.ws || this.ws.readyState !== 1) return false;
    this.ws.send(typeof m === 'string' ? m : JSON.stringify(m));
    return true;
  }

  close() {
    this.open = false;
    if (this.timer) clearInterval(this.timer);
    this.ws?.close();
  }

  /** Milliseconds since the server last said anything. */
  silent(): number {
    return performance.now() - this.lastRx;
  }

  /**
   * The line is dead although the socket never said so (wifi off, cable out: a browser can wait minutes for the close).
   * Shut it and report it as closed, once, so the screen can start asking for its seat back.
   */
  kill() {
    if (!this.open) return;
    this.open = false;
    if (this.timer) clearInterval(this.timer);
    try {
      this.ws?.close();
    } catch {
      /* already gone */
    }
    this.h.close(4000);
  }
}

/** The WebSocket address for this page: same host, wss when the page is https. */
export function socketUrl(loc: Pick<Location, 'protocol' | 'host'> = location): string {
  return `${loc.protocol === 'https:' ? 'wss:' : 'ws:'}//${loc.host}/ws`;
}
