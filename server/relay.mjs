// The co-op relay (01-1, 01-2): joins signed-in connections to rooms and forwards messages.
// The server never plays the game. It decides who may say what, stamps every participant's input
// with the seat the server gave that connection, and passes the host's records on unread.
//
// Client → server                         Server → client
//   create                                 hello {id, name, proto}
//   join {code}                            room {room, pid, host}      after create / join / resume
//   ready                                  peer {op:'join'|'ready'|'leave'|'drop'|'back', pid, name, room}
//   cmd {seq, c}              → host       cmd {pid, seq, c}           to the host only
//   resync                    → host       resync {pid}                to the host only
//   leave                                  closed {reason}             the room ended
//   full {to?, ...} / patch {...}  host →  the same text, to every seat (or to `to`)
//   close  (host)                          err {code}
//   ping {n}                               pong {n}
import { normalizeCode, PROTOCOL } from './rooms.mjs';

const MAX_GUEST_MSG = 2048;
const MAX_HOST_PATCH = 128 * 1024;
const BAD_LIMIT = 8;
/** Token buckets: capacity, then refill per second. A guest sends a few input changes a second. */
const GUEST_RATE = { cap: 60, per: 40 };
const HOST_RATE = { cap: 200, per: 120 };

export class Relay {
  constructor({ rooms, now = () => Date.now(), log = () => {} }) {
    this.rooms = rooms;
    this.now = now;
    this.log = log;
    /** account id → connection (one live connection per account) */
    this.byAccount = new Map();
  }

  /** A signed-in, named connection arrives. A second one from the same account replaces the first. */
  accept(conn, acct) {
    const old = this.byAccount.get(acct.id);
    if (old && old !== conn) {
      this.say(old, { t: 'closed', reason: 'replaced' });
      old.replacedBy = conn;
      old.close(4001, 'replaced');
    }
    this.byAccount.set(acct.id, conn);
    conn.acct = acct;
    conn.bad = 0;
    conn.bucket = { tokens: 0, at: this.now(), rate: GUEST_RATE };
    conn.bucket.tokens = conn.bucket.rate.cap;
    conn.onmessage = (text) => this.message(conn, text);
    conn.onclose = () => this.closed(conn);
    // A seat held through a dropped connection is taken back.
    const back = this.rooms.resume(acct.id);
    this.say(conn, { t: 'hello', id: acct.id, name: acct.nickname, proto: PROTOCOL });
    if (back) {
      conn.bucket.rate = back.seat.pid === 1 ? HOST_RATE : GUEST_RATE;
      this.say(conn, { t: 'room', room: this.rooms.view(back.room), pid: back.seat.pid, again: true });
      this.tell(back.room, { t: 'peer', op: 'back', pid: back.seat.pid, name: back.seat.name, room: this.rooms.view(back.room) }, back.seat.pid);
    }
  }

  say(conn, msg) {
    return conn.send(JSON.stringify(msg));
  }

  err(conn, code, extra = {}) {
    this.say(conn, { t: 'err', code, ...extra });
  }

  connOfSeat(seat) {
    const c = seat && this.byAccount.get(seat.acct);
    return c && c.open ? c : null;
  }

  connOf(room, pid) {
    return this.connOfSeat(room.seats.get(pid));
  }

  /** Tell everyone in the room except `except`. */
  tell(room, msg, except = 0) {
    const text = JSON.stringify(msg);
    for (const s of room.seats.values()) {
      if (s.pid === except) continue;
      const c = this.connOf(room, s.pid);
      if (c) c.send(text);
    }
  }

  take(conn) {
    const b = conn.bucket;
    const t = this.now();
    b.tokens = Math.min(b.rate.cap, b.tokens + ((t - b.at) / 1000) * b.rate.per);
    b.at = t;
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }

  message(conn, text) {
    if (!this.take(conn)) {
      conn.close(1008, 'too fast');
      return;
    }
    const room = this.rooms.roomOf(conn.acct.id);
    const seat = room && this.rooms.seatOf(room, conn.acct.id);
    const host = !!seat && seat.pid === 1;
    // The size limit follows the sender's role: a participant never needs more than a short command.
    if (!host && text.length > MAX_GUEST_MSG) return this.bad(conn, 'proto');
    let m;
    try {
      m = JSON.parse(text);
    } catch {
      return this.bad(conn, 'proto');
    }
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return this.bad(conn, 'proto');
    conn.bad = 0;
    const acct = conn.acct;

    switch (m.t) {
      case 'ping':
        return this.say(conn, { t: 'pong', n: Number.isFinite(m.n) ? m.n : 0 });

      case 'create': {
        const r = this.rooms.create(acct.id, acct.nickname);
        if (!r.ok) return this.err(conn, r.code);
        conn.bucket.rate = HOST_RATE;
        return this.say(conn, { t: 'room', room: this.rooms.view(r.room), pid: 1, again: r.again });
      }

      case 'join': {
        const r = this.rooms.join(acct.id, acct.nickname, m.code);
        if (!r.ok) return this.err(conn, r.code, r.wait ? { wait: r.wait } : {});
        conn.bucket.rate = GUEST_RATE;
        const view = this.rooms.view(r.room);
        this.say(conn, { t: 'room', room: view, pid: r.seat.pid, again: r.again });
        // Asking twice does not announce the same person twice.
        if (!r.again) this.tell(r.room, { t: 'peer', op: 'join', pid: r.seat.pid, name: r.seat.name, room: view }, r.seat.pid);
        return;
      }

      case 'ready': {
        if (!room || host) return this.err(conn, 'forbidden');
        const r = this.rooms.ready(acct.id);
        if (r) this.tell(room, { t: 'peer', op: 'ready', pid: r.seat.pid, name: r.seat.name, room: this.rooms.view(room) }, r.seat.pid);
        return;
      }

      case 'leave': {
        const r = this.rooms.leave(acct.id);
        if (!r) return;
        this.ended(r, 'leave', conn);
        return;
      }

      case 'cmd': {
        // Guests only. The seat comes from the connection, so nobody can act in another person's name.
        if (!room || host) return this.err(conn, 'forbidden');
        if (!seat.ready) return this.err(conn, 'notready');
        if (!Number.isSafeInteger(m.seq) || m.seq < 1 || !m.c || typeof m.c !== 'object' || typeof m.c.t !== 'string') return this.bad(conn, 'proto');
        const hc = this.connOf(room, 1);
        if (!hc) return this.err(conn, 'hostgone');
        hc.send(JSON.stringify({ t: 'cmd', pid: seat.pid, seq: m.seq, c: { ...m.c, pid: seat.pid } }));
        return;
      }

      case 'resync': {
        if (!room || host) return this.err(conn, 'forbidden');
        const hc = this.connOf(room, 1);
        if (hc) hc.send(JSON.stringify({ t: 'resync', pid: seat.pid }));
        return;
      }

      // Host-only confirmations: records and changes. A guest sending these gets nothing forwarded.
      case 'full':
      case 'patch': {
        if (!room || !host) return this.err(conn, 'forbidden');
        if (m.t === 'patch' && text.length > MAX_HOST_PATCH) return this.bad(conn, 'proto');
        if (m.t === 'full' && m.to !== undefined) {
          const s = room.seats.get(m.to);
          const to = this.connOfSeat(s);
          if (to && to.send(text)) s.synced = true;
          return;
        }
        for (const s of room.seats.values()) {
          if (s.pid === 1) continue;
          const c = this.connOfSeat(s);
          // Changes only make sense after the record they build on: a seat gets them once it has been sent one.
          if (c && s.synced) c.send(text);
        }
        return;
      }

      case 'close': {
        if (!room || !host) return this.err(conn, 'forbidden');
        const r = this.rooms.leave(acct.id);
        if (r) this.ended(r, 'leave', conn);
        return;
      }

      default:
        return this.bad(conn, 'proto');
    }
  }

  bad(conn, code) {
    this.err(conn, code);
    if (++conn.bad >= BAD_LIMIT) conn.close(1008, 'bad messages');
  }

  /** A seat or a whole room ended: tell whoever is left. */
  ended(r, why, from) {
    if (r.closed) {
      for (const s of r.gone) {
        if (s.pid === 1) continue;
        const c = this.connOfSeat(s);
        if (c) this.say(c, { t: 'closed', reason: why === 'host-lost' ? 'hostgone' : 'host' });
      }
      if (from && from.open) this.say(from, { t: 'closed', reason: 'self' });
    } else {
      const [seat] = r.gone;
      this.tell(r.room, { t: 'peer', op: 'leave', pid: seat.pid, name: seat.name, room: this.rooms.view(r.room) });
      if (from && from.open) this.say(from, { t: 'closed', reason: 'self' });
    }
  }

  closed(conn) {
    if (!conn.acct) return;
    if (this.byAccount.get(conn.acct.id) === conn) this.byAccount.delete(conn.acct.id);
    // A connection pushed out by a newer one must not drop the seat the newer one is using.
    if (conn.replacedBy) return;
    const r = this.rooms.drop(conn.acct.id);
    if (r) this.tell(r.room, { t: 'peer', op: 'drop', pid: r.seat.pid, name: r.seat.name, room: this.rooms.view(r.room) }, r.seat.pid);
  }

  /** Called on a timer: seats and rooms whose grace period ended. */
  sweep() {
    for (const r of this.rooms.sweep()) {
      if (r.closed) {
        for (const s of r.gone) {
          const c = s.pid === 1 ? null : this.connOfSeat(s);
          if (c) this.say(c, { t: 'closed', reason: 'hostgone' });
        }
      } else {
        const [seat] = r.gone;
        this.tell(r.room, { t: 'peer', op: 'leave', pid: seat.pid, name: seat.name, room: this.rooms.view(r.room) });
      }
    }
  }
}

export { normalizeCode };
