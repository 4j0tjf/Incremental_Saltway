/// <reference types="node" />
// Co-op rooms and the WebSocket relay (docs/requests/01-prototype.md 01-1, 01-2), run against a real server.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain ES module without types
import { createApp } from '../server/index.mjs';
// @ts-expect-error plain ES module without types
import { Store } from '../server/store.mjs';
// @ts-expect-error plain ES module without types
import { Rooms, normalizeCode } from '../server/rooms.mjs';

describe('Rooms (pure rules)', () => {
  const mk = (extra = {}) => {
    let t = 1000;
    const rooms = new Rooms({ now: () => t, graceMs: 30000, ...extra });
    return { rooms, tick: (ms: number) => (t += ms) };
  };

  it('creates one room per host: asking again changes nothing', () => {
    const { rooms } = mk();
    const a = rooms.create('yeoul', '여울');
    const b = rooms.create('yeoul', '여울');
    expect(a.ok && b.ok).toBe(true);
    expect(b.room).toBe(a.room);
    expect(b.again).toBe(true);
    expect(rooms.rooms.size).toBe(1);
    expect(a.room.seats.size).toBe(1);
  });

  it('codes are six unambiguous letters or digits and are matched without case or spaces', () => {
    const { rooms } = mk();
    const r = rooms.create('yeoul', '여울').room;
    expect(r.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(normalizeCode(` ${r.code.toLowerCase().slice(0, 3)}-${r.code.slice(3).toLowerCase()} `)).toBe(r.code);
    expect(rooms.join('bori', '보리', ` ${r.code.toLowerCase()} `).ok).toBe(true);
  });

  it('a second join by the same account keeps one seat', () => {
    const { rooms } = mk();
    const code = rooms.create('yeoul', '여울').room.code;
    const a = rooms.join('bori', '보리', code);
    const b = rooms.join('bori', '보리', code);
    expect(a.seat.pid).toBe(2);
    expect(b.seat).toBe(a.seat);
    expect(b.again).toBe(true);
    expect(rooms.roomOf('yeoul').seats.size).toBe(2);
  });

  it('the fifth person is told the room is full, and a wrong code is not "full"', () => {
    const { rooms } = mk();
    const code = rooms.create('h', 'h').room.code;
    for (const n of ['a', 'b', 'c']) expect(rooms.join(n, n, code).ok).toBe(true);
    expect(rooms.join('d', 'd', code)).toMatchObject({ ok: false, code: 'full' });
    expect(rooms.join('d', 'd', 'ZZZZZZ')).toMatchObject({ ok: false, code: 'badcode' });
  });

  it('five wrong codes lock the account for a minute, then it may try again', () => {
    const { rooms, tick } = mk();
    const code = rooms.create('h', 'h').room.code;
    for (let i = 0; i < 5; i++) expect(rooms.join('x', 'x', 'AAAAA' + i).code).toBe('badcode');
    expect(rooms.join('x', 'x', code)).toMatchObject({ ok: false, code: 'limited' });
    tick(61000);
    expect(rooms.join('x', 'x', code).ok).toBe(true);
  });

  it('cancelling frees the seat; the same code works again; the host closing expires the code', () => {
    const { rooms } = mk();
    const code = rooms.create('h', 'h').room.code;
    expect(rooms.join('b', 'b', code).seat.pid).toBe(2);
    expect(rooms.leave('b')).toMatchObject({ closed: false });
    expect(rooms.roomOf('h').seats.size).toBe(1);
    expect(rooms.join('b', 'b', code).seat.pid).toBe(2);
    expect(rooms.leave('h')).toMatchObject({ closed: true });
    expect(rooms.join('b2', 'b2', code)).toMatchObject({ ok: false, code: 'badcode' });
    expect(rooms.roomOf('b')).toBeNull();
  });

  it('an account sits in one room at a time', () => {
    const { rooms } = mk();
    const a = rooms.create('h1', 'h1').room.code;
    rooms.create('h2', 'h2');
    expect(rooms.join('h2', 'h2', a)).toMatchObject({ ok: false, code: 'busy' });
    expect(rooms.create('h2', 'h2').again).toBe(true);
  });

  it('a dropped seat is held for 30 s, then freed; a dropped host closes the room', () => {
    const { rooms, tick } = mk();
    const code = rooms.create('h', 'h').room.code;
    rooms.join('b', 'b', code);
    rooms.drop('b');
    tick(20000);
    expect(rooms.sweep()).toEqual([]);
    expect(rooms.resume('b')).not.toBeNull();
    rooms.drop('b');
    tick(31000);
    const out = rooms.sweep();
    expect(out).toHaveLength(1);
    expect(out[0].closed).toBe(false);
    expect(rooms.roomOf('h').seats.size).toBe(1);
    rooms.drop('h');
    tick(31000);
    expect(rooms.sweep()[0].closed).toBe(true);
    expect(rooms.rooms.size).toBe(0);
  });

  it('the room view tells how many seconds a dropped seat is still held (board 64 연결 끊김)', () => {
    const { rooms, tick } = mk();
    const room = rooms.create('h', 'h').room;
    rooms.join('b', 'b', room.code);
    expect(rooms.view(room).seats.map((s: { left: number }) => s.left)).toEqual([0, 0]);
    rooms.drop('b');
    tick(6500);
    expect(rooms.view(room).seats.map((s: { online: boolean; left: number }) => [s.online, s.left])).toEqual([[true, 0], [false, 24]]);
    tick(40000);
    expect(rooms.view(room).seats[1].left).toBe(0); // never negative
    rooms.resume('b');
    expect(rooms.view(room).seats[1]).toMatchObject({ online: true, left: 0 });
  });

  it('never exposes account ids in the room view', () => {
    const { rooms } = mk();
    const r = rooms.create('secret-account', '여울').room;
    expect(JSON.stringify(rooms.view(r))).not.toContain('secret-account');
  });
});

// ── the relay over real sockets ──
let dir: string;
let server: Server;
let base: string;
const cookies: Record<string, string> = {};

class Client {
  ws: WebSocket;
  inbox: Record<string, unknown>[] = [];
  waiters: { pred: (m: Record<string, unknown>) => boolean; ok: (m: Record<string, unknown>) => void }[] = [];
  closed: Promise<number>;
  constructor(url: string, headers: Record<string, string>) {
    // Node's WebSocket accepts a headers option (undici); browsers send the cookie by themselves.
    this.ws = new (WebSocket as unknown as new (u: string, o: unknown) => WebSocket)(url, { headers });
    this.closed = new Promise((ok) => this.ws.addEventListener('close', (e) => ok(e.code)));
    this.ws.addEventListener('message', (e) => {
      const m = JSON.parse(String(e.data));
      const w = this.waiters.findIndex((x) => x.pred(m));
      if (w >= 0) this.waiters.splice(w, 1)[0].ok(m);
      else this.inbox.push(m);
    });
  }
  open() {
    return new Promise<void>((ok, fail) => {
      this.ws.addEventListener('open', () => ok());
      this.ws.addEventListener('error', () => fail(new Error('refused')));
    });
  }
  send(m: unknown) {
    this.ws.send(JSON.stringify(m));
  }
  next(type: string, within = 2000): Promise<Record<string, unknown>> {
    const i = this.inbox.findIndex((m) => m.t === type);
    if (i >= 0) return Promise.resolve(this.inbox.splice(i, 1)[0]);
    return new Promise((ok, fail) => {
      const timer = setTimeout(() => fail(new Error(`no ${type}`)), within);
      this.waiters.push({ pred: (m) => m.t === type, ok: (m) => (clearTimeout(timer), ok(m)) });
    });
  }
  none(type: string) {
    return !this.inbox.some((m) => m.t === type);
  }
}

async function signIn(id: string, password: string) {
  const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Saltway': '1' }, body: JSON.stringify({ id, password }) });
  cookies[id] = (r.headers.get('set-cookie') ?? '').split(';')[0];
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const wsUrl = () => base.replace('http', 'ws') + '/ws';
const clients: Client[] = [];
async function connect(id: string, headers: Record<string, string> = {}) {
  const c = new Client(wsUrl(), { cookie: cookies[id], ...headers });
  clients.push(c);
  await c.open();
  await c.next('hello');
  return c;
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'saltway-coop-'));
  const store = new Store(join(dir, 'accounts.json'));
  for (const [id, nick] of [['yeoul', '여울'], ['bori', '보리'], ['noeul', '노을'], ['sol', '솔잎'], ['fifth', '다섯째']]) {
    store.add(id, 'pw-' + id + '-123');
    store.setNickname(id, nick);
  }
  store.add('newbie', 'pw-newbie-123'); // no nickname yet
  server = createApp({ store, root: dir });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const addr = server.address();
  base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
  for (const id of ['yeoul', 'bori', 'noeul', 'sol', 'fifth']) await signIn(id, 'pw-' + id + '-123');
  await signIn('newbie', 'pw-newbie-123');
});
afterAll(async () => {
  for (const c of clients) c.ws.close();
  await sleep(50);
  (server as Server & { closeAllConnections?: () => void }).closeAllConnections?.();
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('WebSocket relay', () => {
  it('refuses a connection with no session, a session with no nickname, and a foreign Origin', async () => {
    await expect(new Client(wsUrl(), {}).open()).rejects.toThrow();
    await expect(new Client(wsUrl(), { cookie: cookies.newbie }).open()).rejects.toThrow();
    await expect(new Client(wsUrl(), { cookie: cookies.yeoul, origin: 'https://evil.example' }).open()).rejects.toThrow();
    await expect(new Client(wsUrl(), { cookie: 'saltway_session=' + 'x'.repeat(40) }).open()).rejects.toThrow();
  });

  it('host creates, guest joins; both see 2/4 with both nicknames; repeating changes nothing', async () => {
    const host = await connect('yeoul');
    host.send({ t: 'create' });
    const a = (await host.next('room')) as { room: { code: string; seats: unknown[]; max: number }; pid: number };
    host.send({ t: 'create' });
    const again = (await host.next('room')) as typeof a & { again: boolean };
    expect(again.room.code).toBe(a.room.code);
    expect(again.again).toBe(true);
    expect(a.pid).toBe(1);

    const guest = await connect('bori');
    guest.send({ t: 'join', code: a.room.code.toLowerCase() });
    const j = (await guest.next('room')) as { pid: number; room: { seats: { name: string }[]; max: number } };
    expect(j.pid).toBe(2);
    expect(j.room.max).toBe(4);
    expect(j.room.seats.map((s) => s.name)).toEqual(['여울', '보리']);
    const peer = (await host.next('peer')) as { op: string; room: { seats: { name: string }[] } };
    expect(peer.op).toBe('join');
    expect(peer.room.seats.map((s) => s.name)).toEqual(['여울', '보리']);
    guest.send({ t: 'join', code: a.room.code });
    expect(((await guest.next('room')) as { again: boolean }).again).toBe(true);

    // The host's record reaches the guest only as the host sent it; input is refused until the guest says it applied it.
    guest.send({ t: 'cmd', seq: 1, c: { t: 'input', pid: 1, mx: 1, my: 0, scrape: false } });
    expect((await guest.next('err')).code).toBe('notready');
    host.send({ t: 'full', to: 2, tick: 0, s: { hello: 1 } });
    expect(((await guest.next('full')) as { s: { hello: number } }).s.hello).toBe(1);
    guest.send({ t: 'ready' });
    expect((await host.next('peer')).op).toBe('ready');

    // The server writes the seat into the command; the guest's own claim of being player 1 is overwritten.
    guest.send({ t: 'cmd', seq: 1, c: { t: 'input', pid: 1, mx: 1, my: 0, scrape: false } });
    const cmd = (await host.next('cmd')) as { pid: number; seq: number; c: { pid: number; mx: number } };
    expect(cmd.pid).toBe(2);
    expect(cmd.c.pid).toBe(2);
    expect(cmd.seq).toBe(1);

    // Host-only messages from a guest are refused and not forwarded.
    guest.send({ t: 'patch', base: 1, tick: 2, p: {} });
    expect((await guest.next('err')).code).toBe('forbidden');
    guest.send({ t: 'full', tick: 0, s: {} });
    expect((await guest.next('err')).code).toBe('forbidden');
    guest.send({ t: 'close' });
    expect((await guest.next('err')).code).toBe('forbidden');
    await sleep(50);
    expect(host.none('patch')).toBe(true);
    expect(host.none('full')).toBe(true);

    // Host changes reach a guest that has been sent the record they build on.
    host.send({ t: 'patch', base: 0, tick: 1, p: [] });
    expect(((await guest.next('patch')) as { tick: number }).tick).toBe(1);

    // Cancelling frees the seat; the same code works again.
    guest.send({ t: 'leave' });
    expect((await guest.next('closed')).reason).toBe('self');
    const left = (await host.next('peer')) as { op: string; room: { seats: unknown[] } };
    expect(left.op).toBe('leave');
    expect(left.room.seats).toHaveLength(1);
    guest.send({ t: 'join', code: a.room.code });
    expect(((await guest.next('room')) as { pid: number }).pid).toBe(2);

    // The host closes: guests are told, and the code is dead.
    host.send({ t: 'close' });
    expect((await guest.next('closed')).reason).toBe('host');
    const late = await connect('noeul');
    late.send({ t: 'join', code: a.room.code });
    expect((await late.next('err')).code).toBe('badcode');
  });

  it('a wrong code and a full room give different answers', async () => {
    const host = await connect('yeoul');
    host.send({ t: 'create' });
    const { room } = (await host.next('room')) as { room: { code: string } };
    const bori = await connect('bori');
    bori.send({ t: 'join', code: 'TIDE42' });
    expect((await bori.next('err')).code).toBe('badcode');
    for (const id of ['bori', 'noeul', 'sol']) {
      const c = id === 'bori' ? bori : await connect(id);
      c.send({ t: 'join', code: room.code });
      await c.next('room');
    }
    const extra = await connect('fifth');
    extra.send({ t: 'join', code: room.code });
    expect((await extra.next('err')).code).toBe('full');
    host.send({ t: 'close' });
  });

  it('a second connection from the same account replaces the first without freeing its seat', async () => {
    const host = await connect('yeoul');
    host.send({ t: 'create' });
    const { room } = (await host.next('room')) as { room: { code: string } };
    const b1 = await connect('bori');
    b1.send({ t: 'join', code: room.code });
    await b1.next('room');
    const b2 = await connect('bori');
    expect(await b1.closed).toBe(4001);
    // The new tab is told which seat it holds.
    expect(((await b2.next('room')) as { pid: number }).pid).toBe(2);
    await sleep(50);
    host.send({ t: 'close' });
    expect((await b2.next('closed')).reason).toBe('host');
  });

  it('drops oversize guest messages and rejects garbage', async () => {
    const host = await connect('yeoul');
    host.send({ t: 'create' });
    const { room } = (await host.next('room')) as { room: { code: string } };
    const g = await connect('bori');
    g.send({ t: 'join', code: room.code });
    await g.next('room');
    g.ws.send('not json');
    expect((await g.next('err')).code).toBe('proto');
    g.send({ t: 'cmd', seq: 'x', c: {} });
    expect((await g.next('err')).code).toBe('notready');
    host.send({ t: 'full', to: 2, tick: 0, s: {} });
    await g.next('full');
    g.send({ t: 'ready' });
    g.send({ t: 'cmd', seq: 1, c: { t: 'input', pad: 'x'.repeat(5000) } });
    expect((await g.next('err')).code).toBe('proto');
    host.send({ t: 'close' });
  });
});
