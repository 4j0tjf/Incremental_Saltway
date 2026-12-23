// The server PC for 소금길 (GDD 23): serves the built game from dist/ and answers the login API.
// No dependencies beyond Node 20. Run `npm run build` once, add accounts with `npm run account`,
// then `npm run server`. Players open http://<this PC>:8080 on the same network.
//
//   GET  /api/status    is the server answering
//   GET  /api/me        the signed-in account, from the session cookie
//   POST /api/login     { id, password }   same answer for a wrong id or a wrong password
//   POST /api/nickname  { nickname }       once per account; the first to save a name keeps it
//   POST /api/logout
import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.mjs';
import { Relay } from './relay.mjs';
import { Rooms } from './rooms.mjs';
import { attachWebSocket } from './ws.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(process.env.SALTWAY_DIST ?? join(HERE, '..', 'dist'));
const DATA = resolve(process.env.SALTWAY_DATA ?? join(HERE, 'data', 'accounts.json'));
const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '0.0.0.0';

const SESSION_COOKIE = 'saltway_session';
const SESSION_MS = 7 * 24 * 3600 * 1000;
const MAX_BODY = 4096;
// After 5 wrong tries for one id from one address, wait a minute.
const FAIL_LIMIT = 5;
const FAIL_WINDOW_MS = 10 * 60 * 1000;
const LOCK_MS = 60 * 1000;
// A connection that answers neither the browser's automatic pong nor the game's own ping for this long is cut, which
// starts the seat's 30 s grace. Was 60 s: a pulled cable then held the seat for 90 s.
const DEAD_MS = 20 * 1000;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8',
};

/**
 * True when this request reached the server over TLS: either directly, or through a reverse proxy the operator said to trust.
 * A client-supplied X-Forwarded-Proto is never believed unless SALTWAY_TRUST_PROXY=1 (issue: 서버 PC 전송 보안).
 */
export const isSecure = (req, trustProxy) => {
  if (req.socket && req.socket.encrypted) return true;
  if (!trustProxy) return false;
  const v = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim().toLowerCase();
  return v === 'https';
};

export function createApp({ store, root = ROOT, now = () => Date.now(), trustProxy = process.env.SALTWAY_TRUST_PROXY === '1' } = {}) {
  /** token → { id, expires } */
  const sessions = new Map();
  /** Start a session for an account and return its cookie header. */
  const newSession = (id, req) => {
    const token = randomBytes(32).toString('base64url');
    sessions.set(token, { id, expires: now() + SESSION_MS });
    return setCookie(token, SESSION_MS / 1000, req);
  };
  /** `${ip}|${id}` → { count, first, lockedUntil } */
  const fails = new Map();

  const json = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(status === 204 ? undefined : JSON.stringify(body));
  };

  const cookieOf = (req) => {
    const m = /(?:^|;\s*)saltway_session=([A-Za-z0-9_-]{20,})/.exec(req.headers.cookie ?? '');
    return m ? m[1] : null;
  };

  const sessionOf = (req) => {
    const token = cookieOf(req);
    const s = token ? sessions.get(token) : undefined;
    if (!s) return null;
    if (s.expires < now()) {
      sessions.delete(token);
      return null;
    }
    return { token, ...s };
  };

  // Secure only when the page itself came over HTTPS, so a plain LAN server still works.
  const setCookie = (token, maxAge, req) => `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${isSecure(req, trustProxy) ? '; Secure' : ''}`;

  const readBody = (req) => new Promise((ok, fail) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        fail(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        ok(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        fail(new Error('bad json'));
      }
    });
    req.on('error', fail);
  });

  const view = (a) => ({ id: a.id, nickname: a.nickname });

  async function api(req, res, path) {
    if (path === 'status' && req.method === 'GET') return json(res, 200, { ok: true });
    if (path === 'me' && req.method === 'GET') {
      const s = sessionOf(req);
      const a = s && store.get(s.id);
      return a ? json(res, 200, view(a)) : json(res, 401, { error: 'unauthorized' });
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'method' });
    // A request from a page on another site cannot add this header without our permission (CSRF).
    if (req.headers['x-saltway'] !== '1' || !(req.headers['content-type'] ?? '').startsWith('application/json')) return json(res, 403, { error: 'forbidden' });
    let body;
    try {
      body = await readBody(req);
    } catch {
      return json(res, 400, { error: 'rule', message: '요청을 읽을 수 없어요.' });
    }

    if (path === 'login') {
      const id = String(body.id ?? '').trim().toLowerCase().slice(0, 40);
      const key = `${req.socket.remoteAddress}|${id}`;
      const f = fails.get(key);
      if (f && f.lockedUntil > now()) {
        const sec = Math.ceil((f.lockedUntil - now()) / 1000);
        return json(res, 429, { error: 'limited', message: `로그인 시도가 많아요. ${sec}초 뒤에 다시 시도하세요.` });
      }
      const a = store.check(id, String(body.password ?? '').slice(0, 200));
      if (!a) {
        const g = f && now() - f.first < FAIL_WINDOW_MS ? f : { count: 0, first: now(), lockedUntil: 0 };
        g.count++;
        if (g.count >= FAIL_LIMIT) {
          g.lockedUntil = now() + LOCK_MS;
          g.count = 0;
          g.first = now();
        }
        fails.set(key, g);
        return json(res, 401, { error: 'invalid' });
      }
      fails.delete(key);
      const old = sessionOf(req);
      if (old) sessions.delete(old.token);
      return json(res, 200, view(a), { 'Set-Cookie': newSession(a.id, req) });
    }

    const s = sessionOf(req);
    if (path === 'logout') {
      if (s) sessions.delete(s.token);
      return json(res, 204, null, { 'Set-Cookie': setCookie('', 0, req) });
    }
    if (path === 'nickname') {
      if (!s) return json(res, 401, { error: 'unauthorized' });
      const r = store.setNickname(s.id, body.nickname);
      // A saved name ends the registration session: swap it for a fresh one (GDD 23).
      if (r.ok) {
        sessions.delete(s.token);
        return json(res, 200, view(r.account), { 'Set-Cookie': newSession(s.id, req) });
      }
      if (r.code === 'taken') return json(res, 409, { error: 'taken' });
      return json(res, 400, { error: 'rule', message: r.reason });
    }
    return json(res, 404, { error: 'not found' });
  }

  function serveFile(req, res, urlPath) {
    let rel;
    try {
      rel = decodeURIComponent(urlPath);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (rel.endsWith('/')) rel += 'index.html';
    const file = resolve(root, normalize(`.${sep}${rel}`));
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end();
      return;
    }
    if (!existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end(existsSync(join(root, 'index.html')) ? 'Not found' : 'dist/ 가 없습니다. 먼저 npm run build 를 실행하세요.');
      return;
    }
    const type = MIME[extname(file).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': type.startsWith('text/html') ? 'no-cache' : 'public, max-age=3600' });
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).pipe(res);
  }

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://local');
    if (url.pathname.startsWith('/api/')) {
      api(req, res, url.pathname.slice(5)).catch(() => json(res, 500, { error: 'server' }));
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end();
      return;
    }
    serveFile(req, res, url.pathname);
  });

  // Co-op: the same session cookie opens /ws, but only for an account that has a nickname (01-1).
  const rooms = new Rooms({ now });
  const relay = new Relay({ rooms, now });
  const sockets = attachWebSocket(server, {
    path: '/ws',
    admit: (req) => {
      const s = sessionOf(req);
      const a = s && store.get(s.id);
      return a && a.nickname ? view(a) : null;
    },
    accept: (conn, account) => relay.accept(conn, account),
  });
  // Seats and rooms whose grace period ended; connections that stopped answering are cut.
  const timer = setInterval(() => {
    relay.sweep();
    for (const c of sockets.conns) {
      if (Date.now() - c.lastSeen > DEAD_MS) c.terminate();
      else c.ping();
    }
  }, 5000);
  timer.unref();
  server.on('close', () => clearInterval(timer));
  server.coop = { rooms, relay };
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const store = new Store(DATA);
  const app = createApp({ store });
  app.listen(PORT, HOST, () => {
    const n = store.list().length;
    console.log(`소금길 서버 PC · http://localhost:${PORT} (같은 네트워크에서는 이 PC의 주소로 접속)`);
    console.log(`계정 ${n}개 · ${DATA}`);
    if (process.env.SALTWAY_TRUST_PROXY === '1') console.log('프록시 신뢰 켜짐 · X-Forwarded-Proto: https 인 요청에만 쿠키에 Secure 를 붙입니다.');
    else if (!['127.0.0.1', 'localhost', '::1'].includes(HOST)) {
      console.log('주의: 지금은 HTTP 입니다. 같은 네트워크의 다른 사람이 비밀번호와 협동 메시지를 볼 수 있어요.');
      console.log('      믿을 수 있는 사설망에서만 쓰거나, README 의 "HTTPS 로 열기" 대로 프록시를 앞에 두세요.');
    }
    if (!n) console.log('계정이 없습니다. npm run account -- add <아이디> 로 먼저 발급하세요.');
    if (!existsSync(join(ROOT, 'index.html'))) console.log('dist/ 가 없습니다. npm run build 를 먼저 실행하세요.');
  });
}
