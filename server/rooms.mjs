// Co-op rooms (docs/requests/01-prototype.md, 01-1): who sits where, and nothing about the game itself.
// Pure data and rules with no sockets, so the same code runs in the tests and behind the WebSocket relay.
import { randomInt } from 'node:crypto';

export const PROTOCOL = 1;
export const MAX_SEATS = 4;
/** Without the ambiguous 0 O 1 I, so a code read aloud or typed from a photo survives. Six of 32 symbols. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
/** How long a dropped connection keeps its seat before the seat is freed (GDD 26). */
export const GRACE_MS = 30 * 1000;
/** Wrong codes: after 5 tries in a minute the account waits a minute (the code space is 32^6, about 10^9). */
const JOIN_FAIL_LIMIT = 5;
const JOIN_FAIL_WINDOW_MS = 60 * 1000;
const JOIN_LOCK_MS = 60 * 1000;
const MAX_ROOMS = 64;

/** What a person types: letters and digits in any case, with spaces and dashes ignored. */
export function normalizeCode(raw) {
  return String(raw ?? '').toUpperCase().replace(/[\s-]/g, '').slice(0, 12);
}

export class Rooms {
  constructor({ now = () => Date.now(), maxSeats = MAX_SEATS, graceMs = GRACE_MS, maxRooms = MAX_ROOMS, pick = (n) => randomInt(n) } = {}) {
    this.now = now;
    this.maxSeats = maxSeats;
    this.graceMs = graceMs;
    this.maxRooms = maxRooms;
    this.pick = pick;
    /** room id → room */
    this.rooms = new Map();
    /** invite code → room id; a closed room's code is gone, so it can never be used again */
    this.byCode = new Map();
    /** account id → room id: one room per account at a time */
    this.byAccount = new Map();
    /** account id → { count, first, lockedUntil } */
    this.fails = new Map();
    this.serial = 0;
  }

  newCode() {
    for (let tries = 0; tries < 50; tries++) {
      let c = '';
      for (let i = 0; i < CODE_LENGTH; i++) c += CODE_ALPHABET[this.pick(CODE_ALPHABET.length)];
      if (!this.byCode.has(c)) return c;
    }
    throw new Error('no free code');
  }

  /** Public view of a room: seats carry nicknames and ids in the room, never account ids. */
  view(room) {
    return {
      id: room.id,
      code: room.code,
      max: this.maxSeats,
      host: 1,
      seats: [...room.seats.values()].sort((a, b) => a.pid - b.pid).map((s) => ({
        pid: s.pid, name: s.name, online: s.online, ready: s.ready,
        // Seconds a dropped seat is still held (board 64 "연결 끊김"); 0 while connected.
        left: s.online ? 0 : Math.max(0, Math.ceil((s.offlineAt + this.graceMs - this.now()) / 1000)),
      })),
    };
  }

  roomOf(acct) {
    const id = this.byAccount.get(acct);
    return id ? this.rooms.get(id) ?? null : null;
  }

  /** A host opens the room for a new co-op archipelago. Asking again returns the same room (01-1: no extra rooms or seats). */
  create(acct, name) {
    const mine = this.roomOf(acct);
    if (mine) return mine.hostAcct === acct ? { ok: true, room: mine, again: true } : { ok: false, code: 'busy' };
    if (this.rooms.size >= this.maxRooms) return { ok: false, code: 'capacity' };
    const id = `${(++this.serial).toString(36)}${this.pick(36 ** 4).toString(36).padStart(4, '0')}`;
    const room = { id, code: this.newCode(), hostAcct: acct, seats: new Map(), createdAt: this.now() };
    room.seats.set(1, { pid: 1, acct, name, online: true, ready: true, synced: true, offlineAt: 0 });
    this.rooms.set(id, room);
    this.byCode.set(room.code, id);
    this.byAccount.set(acct, id);
    return { ok: true, room, again: false };
  }

  locked(acct) {
    const f = this.fails.get(acct);
    return f && f.lockedUntil > this.now() ? Math.ceil((f.lockedUntil - this.now()) / 1000) : 0;
  }

  /** Check the code, then give a seat: the first free one, or the same one again for a member who asks twice. */
  join(acct, name, raw) {
    const wait = this.locked(acct);
    if (wait) return { ok: false, code: 'limited', wait };
    const code = normalizeCode(raw);
    const room = code.length === CODE_LENGTH ? this.rooms.get(this.byCode.get(code) ?? '') : undefined;
    if (!room) {
      const f = this.fails.get(acct);
      const g = f && this.now() - f.first < JOIN_FAIL_WINDOW_MS ? f : { count: 0, first: this.now(), lockedUntil: 0 };
      g.count++;
      if (g.count >= JOIN_FAIL_LIMIT) {
        g.lockedUntil = this.now() + JOIN_LOCK_MS;
        g.count = 0;
        g.first = this.now();
      }
      this.fails.set(acct, g);
      return { ok: false, code: 'badcode' };
    }
    this.fails.delete(acct);
    const mine = this.roomOf(acct);
    if (mine && mine !== room) return { ok: false, code: 'busy' };
    for (const s of room.seats.values()) {
      if (s.acct === acct) {
        s.online = true;
        s.offlineAt = 0;
        return { ok: true, room, seat: s, again: true };
      }
    }
    if (room.seats.size >= this.maxSeats) return { ok: false, code: 'full' };
    let pid = 2;
    while (room.seats.has(pid)) pid++;
    const seat = { pid, acct, name, online: true, ready: false, synced: false, offlineAt: 0 };
    room.seats.set(pid, seat);
    this.byAccount.set(acct, room.id);
    return { ok: true, room, seat, again: false };
  }

  seatOf(room, acct) {
    for (const s of room.seats.values()) if (s.acct === acct) return s;
    return null;
  }

  /** The seat has the host's full record applied and may send input. */
  ready(acct) {
    const room = this.roomOf(acct);
    const seat = room && this.seatOf(room, acct);
    if (!seat) return null;
    seat.ready = true;
    return { room, seat };
  }

  /** A participant leaves or cancels (frees the seat); the host leaving ends the room and expires its code. */
  leave(acct) {
    const room = this.roomOf(acct);
    if (!room) return null;
    if (room.hostAcct === acct) return { room, closed: true, seat: room.seats.get(1), gone: [...room.seats.values()], ...this.close(room) };
    const seat = this.seatOf(room, acct);
    room.seats.delete(seat.pid);
    this.byAccount.delete(acct);
    return { room, closed: false, seat, gone: [seat] };
  }

  close(room) {
    for (const s of room.seats.values()) this.byAccount.delete(s.acct);
    this.byCode.delete(room.code);
    this.rooms.delete(room.id);
    return {};
  }

  /** A connection dropped: the seat waits out the grace period before it is freed. */
  drop(acct) {
    const room = this.roomOf(acct);
    const seat = room && this.seatOf(room, acct);
    if (!seat) return null;
    seat.online = false;
    seat.offlineAt = this.now();
    return { room, seat };
  }

  /** The same account came back before the grace period ended. */
  resume(acct) {
    const room = this.roomOf(acct);
    const seat = room && this.seatOf(room, acct);
    if (!seat) return null;
    seat.online = true;
    seat.offlineAt = 0;
    return { room, seat };
  }

  /** Free seats that stayed offline too long and close rooms whose host did. Returns what happened, for the relay to announce. */
  sweep() {
    const out = [];
    for (const room of [...this.rooms.values()]) {
      const host = room.seats.get(1);
      if (!host.online && this.now() - host.offlineAt >= this.graceMs) {
        out.push({ room, closed: true, gone: [...room.seats.values()] });
        this.close(room);
        continue;
      }
      for (const s of [...room.seats.values()]) {
        if (s.pid !== 1 && !s.online && this.now() - s.offlineAt >= this.graceMs) {
          room.seats.delete(s.pid);
          this.byAccount.delete(s.acct);
          out.push({ room, closed: false, gone: [s] });
        }
      }
    }
    return out;
  }
}
