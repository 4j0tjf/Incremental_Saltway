// A small WebSocket server (RFC 6455) so the game server keeps needing nothing beyond Node 20.
// Text frames only. It checks the handshake (path, version, key, Origin), unmasks client frames,
// joins fragments up to a size limit, answers ping and close, and drops slow or rude connections.
import { createHash } from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export const acceptKey = (key) => createHash('sha1').update(key + GUID).digest('base64');

/** Encode one unmasked server frame. */
export function frame(opcode, payload = Buffer.alloc(0)) {
  const n = payload.length;
  let head;
  if (n < 126) head = Buffer.from([0x80 | opcode, n]);
  else if (n < 65536) head = Buffer.from([0x80 | opcode, 126, n >> 8, n & 255]);
  else {
    head = Buffer.alloc(10);
    head[0] = 0x80 | opcode;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(n), 2);
  }
  return Buffer.concat([head, payload]);
}

const closeFrame = (code, reason = '') => {
  const body = Buffer.alloc(2 + Buffer.byteLength(reason));
  body.writeUInt16BE(code, 0);
  body.write(reason, 2);
  return frame(0x8, body);
};

/** One connection. `onmessage(text)` and `onclose()` are set by whoever accepts it. */
class Conn {
  constructor(socket, maxPayload, registry) {
    this.socket = socket;
    this.registry = registry;
    this.maxPayload = maxPayload;
    this.buf = Buffer.alloc(0);
    this.parts = [];
    this.partLen = 0;
    this.open = true;
    this.lastSeen = Date.now();
    this.onmessage = () => {};
    this.onclose = () => {};
    this.onpong = () => {};
    socket.on('data', (d) => this.feed(d));
    socket.on('close', () => this.finish());
    socket.on('error', () => this.terminate());
    socket.setNoDelay(true);
  }

  send(text) {
    if (!this.open) return false;
    // A client that does not read must not make the server hold its backlog in memory.
    if (this.socket.writableLength > 8 * 1024 * 1024) {
      this.close(1008, 'slow');
      return false;
    }
    this.socket.write(frame(0x1, Buffer.from(text, 'utf8')));
    return true;
  }

  ping() {
    if (this.open) this.socket.write(frame(0x9));
  }

  close(code = 1000, reason = '') {
    if (!this.open) return;
    this.open = false;
    try {
      this.socket.end(closeFrame(code, reason));
    } catch {
      /* already gone */
    }
    // The peer should finish the closing handshake; give it a moment, then cut it.
    setTimeout(() => this.socket.destroy(), 2000).unref();
    this.fire();
  }

  terminate() {
    this.open = false;
    this.socket.destroy();
    this.fire();
  }

  finish() {
    this.open = false;
    this.fire();
  }

  fire() {
    if (this.fired) return;
    this.fired = true;
    this.registry.delete(this);
    this.onclose();
  }

  fail(code, reason) {
    this.close(code, reason);
  }

  feed(chunk) {
    if (!this.open) return;
    this.lastSeen = Date.now();
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    // Never hold more than one frame of this connection's limit plus its header.
    if (this.buf.length > this.maxPayload + 16) return this.fail(1009, 'too big');
    for (;;) {
      if (this.buf.length < 2) return;
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      if ((b0 & 0x70) !== 0) return this.fail(1002, 'reserved bits');
      if ((b1 & 0x80) === 0) return this.fail(1002, 'client frames are masked');
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        const big = this.buf.readBigUInt64BE(2);
        if (big > BigInt(this.maxPayload)) return this.fail(1009, 'too big');
        len = Number(big);
        off = 10;
      }
      if (len > this.maxPayload) return this.fail(1009, 'too big');
      if (this.buf.length < off + 4 + len) return;
      const mask = this.buf.subarray(off, off + 4);
      const data = Buffer.from(this.buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
      this.buf = this.buf.subarray(off + 4 + len);
      if (opcode >= 0x8) {
        if (!fin || len > 125) return this.fail(1002, 'bad control frame');
        if (opcode === 0x8) {
          this.close(1000);
          return;
        }
        if (opcode === 0x9) this.socket.write(frame(0xa, data));
        else if (opcode === 0xa) this.onpong();
        else return this.fail(1002, 'unknown opcode');
        continue;
      }
      if (opcode === 0x2) return this.fail(1003, 'text only');
      if (opcode === 0x1) {
        if (this.parts.length) return this.fail(1002, 'unfinished message');
      } else if (opcode !== 0x0 || !this.parts.length) return this.fail(1002, 'unexpected continuation');
      this.parts.push(data);
      this.partLen += len;
      if (this.partLen > this.maxPayload) return this.fail(1009, 'too big');
      if (fin) {
        const text = Buffer.concat(this.parts).toString('utf8');
        this.parts = [];
        this.partLen = 0;
        this.onmessage(text);
        if (!this.open) return;
      }
    }
  }
}

const reject = (socket, status, text) => {
  socket.end(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
};

/**
 * Take over `upgrade` requests for one path. `admit(req)` returns whatever identifies the person
 * (or null to refuse: no session, no nickname); `accept(conn, who)` is then called with the open connection.
 */
export function attachWebSocket(server, { path = '/ws', admit, accept, maxPayload = 1024 * 1024 }) {
  const conns = new Set();
  server.on('upgrade', (req, socket) => {
    socket.on('error', () => socket.destroy());
    const url = new URL(req.url ?? '/', 'http://local');
    if (url.pathname !== path) return reject(socket, 404, 'Not Found');
    if (req.method !== 'GET' || String(req.headers.upgrade ?? '').toLowerCase() !== 'websocket' || req.headers['sec-websocket-version'] !== '13') {
      return reject(socket, 400, 'Bad Request');
    }
    const key = String(req.headers['sec-websocket-key'] ?? '');
    if (Buffer.from(key, 'base64').length !== 16) return reject(socket, 400, 'Bad Request');
    // A page on another site could open this socket with the visitor's cookie (cross-site WebSocket hijacking):
    // a browser always sends Origin, and it has to be this server's own address.
    const origin = req.headers.origin;
    if (origin !== undefined) {
      let host = '';
      try {
        host = new URL(origin).host;
      } catch {
        /* not a URL */
      }
      if (host !== req.headers.host) return reject(socket, 403, 'Forbidden');
    }
    const who = admit(req);
    if (!who) return reject(socket, 401, 'Unauthorized');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acceptKey(key)}\r\n\r\n`);
    const conn = new Conn(socket, maxPayload, conns);
    conns.add(conn);
    accept(conn, who);
  });
  return { conns };
}
