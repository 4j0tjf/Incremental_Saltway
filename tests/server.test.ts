/// <reference types="node" />
// The server PC login API (GDD 23, boards 21–26), run against a real HTTP server on a free port.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain ES module without types
import { createApp, isSecure } from '../server/index.mjs';
// @ts-expect-error plain ES module without types
import { Store } from '../server/store.mjs';
// @ts-expect-error plain ES module without types
import * as serverRules from '../server/rules.mjs';
import { checkNickname } from '../src/net/nickname';

let dir: string;
let server: Server;
let base: string;
let clock = 1_000_000;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'saltway-'));
  const store = new Store(join(dir, 'accounts.json'));
  store.add('saltway07', 'correct-horse');
  store.add('bori', 'barley-field');
  store.add('noeul', 'sunset-sky');
  server = createApp({ store, root: dir, now: () => clock });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const addr = server.address();
  base = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
});
afterAll(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

const post = (path: string, body: unknown, cookie = '') =>
  fetch(`${base}/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Saltway': '1', cookie }, body: JSON.stringify(body) });
const get = (path: string, cookie = '') => fetch(`${base}/api/${path}`, { headers: { cookie } });
const cookieOf = (r: Response) => (r.headers.get('set-cookie') ?? '').split(';')[0];

describe('server PC login', () => {
  it('answers status', async () => {
    expect(await (await get('status')).json()).toEqual({ ok: true });
  });

  it('gives the same answer for a wrong password and an unknown id (board 24)', async () => {
    const a = await post('login', { id: 'saltway07', password: 'nope' });
    const b = await post('login', { id: 'nobody', password: 'nope' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(await a.json()).toEqual(await b.json());
  });

  it('first login has no nickname, saves one, then goes straight in (21 → 22 → 23, 21 → 23)', async () => {
    const r = await post('login', { id: 'SaltWay07', password: 'correct-horse' });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ id: 'saltway07', nickname: null });
    const c = cookieOf(r);
    expect(r.headers.get('set-cookie')).toMatch(/HttpOnly; SameSite=Strict/);
    const n = await post('nickname', { nickname: ' 여울 ' }, c);
    expect(await n.json()).toEqual({ id: 'saltway07', nickname: '여울' });
    // Saving the name swaps the registration session for a new one.
    const c2 = cookieOf(n);
    expect(c2).not.toBe(c);
    expect((await get('me', c)).status).toBe(401);
    // Asking again keeps the first name: a retry after a dropped line reads the saved result.
    const again = await post('nickname', { nickname: '다른이름' }, c2);
    expect((await again.json()).nickname).toBe('여울');
    const me = await (await get('me', cookieOf(again))).json();
    expect(me.nickname).toBe('여울');
    const r2 = await post('login', { id: 'saltway07', password: 'correct-horse' });
    expect((await r2.json()).nickname).toBe('여울');
  });

  it('keeps a name for whoever saved it first, ignoring case (board 26)', async () => {
    const bori = cookieOf(await post('login', { id: 'bori', password: 'barley-field' }));
    const noeul = cookieOf(await post('login', { id: 'noeul', password: 'sunset-sky' }));
    const [a, b] = await Promise.all([post('nickname', { nickname: 'Bori' }, bori), post('nickname', { nickname: 'bori' }, noeul)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const bad = await post('nickname', { nickname: '운영자' }, noeul);
    expect(bad.status).toBe(400);
  });

  it('refuses the nickname step without a session, and forgets a session on logout', async () => {
    expect((await post('nickname', { nickname: '아무개' })).status).toBe(401);
    const c = cookieOf(await post('login', { id: 'saltway07', password: 'correct-horse' }));
    expect((await get('me', c)).status).toBe(200);
    await post('logout', {}, c);
    expect((await get('me', c)).status).toBe(401);
  });

  it('expires sessions after a week', async () => {
    const c = cookieOf(await post('login', { id: 'saltway07', password: 'correct-horse' }));
    clock += 8 * 24 * 3600 * 1000;
    expect((await get('me', c)).status).toBe(401);
  });

  it('slows down repeated wrong passwords', async () => {
    for (let i = 0; i < 5; i++) await post('login', { id: 'bori', password: 'x' });
    const r = await post('login', { id: 'bori', password: 'barley-field' });
    expect(r.status).toBe(429);
    clock += 61_000;
    expect((await post('login', { id: 'bori', password: 'barley-field' })).status).toBe(200);
  });

  it('rejects posts without the game header (another site posting a form)', async () => {
    const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'id=bori&password=barley-field' });
    expect(r.status).toBe(403);
  });

  it('does not serve files outside dist', async () => {
    const r = await fetch(`${base}/..%2F..%2Fetc%2Fpasswd`);
    expect([403, 404]).toContain(r.status);
  });

  it('sees accounts the admin command changes while it runs', async () => {
    const admin = new Store(join(dir, 'accounts.json'));
    admin.add('sol', 'green-hat-4');
    const r = await post('login', { id: 'sol', password: 'green-hat-4' });
    expect(r.status).toBe(200);
    expect((await post('nickname', { nickname: '솔바람' }, cookieOf(r))).status).toBe(200);
    new Store(join(dir, 'accounts.json')).clearNickname('sol');
    expect((await (await post('login', { id: 'sol', password: 'green-hat-4' })).json()).nickname).toBeNull();
  });

  it('keeps only password hashes on disk', async () => {
    const text = JSON.stringify(new Store(join(dir, 'accounts.json')).list());
    expect(text).not.toContain('correct-horse');
  });
});

describe('nickname rules', () => {
  const cases = ['여울', ' 보리 ', 'a', '가나다라마바사아자차카타파', '공백 있음', 'ㄱㄴ', 'Salt07', 'Admin1', 'gm', 'gmail', '소금★', '한'.repeat(12)];
  it('screen and server agree', () => {
    for (const c of cases) expect(checkNickname(c)).toEqual(serverRules.checkNickname(c));
  });
  it('allows complete Hangul, Latin and digits, 2 to 12 characters', () => {
    expect(checkNickname(' 여울 ')).toEqual({ ok: true, name: '여울' });
    expect(checkNickname('Salt07').ok).toBe(true);
    expect(checkNickname('gmail').ok).toBe(true);
    expect(checkNickname('a').ok).toBe(false);
    expect(checkNickname('공백 있음').ok).toBe(false);
    expect(checkNickname('ㄱㄴ').ok).toBe(false);
    expect(checkNickname('한'.repeat(13)).ok).toBe(false);
    expect(checkNickname('Admin1').ok).toBe(false);
    // Decomposed Hangul is composed first, so it counts as two syllables.
    expect(checkNickname('여울'.normalize('NFD'))).toEqual({ ok: true, name: '여울' });
  });
});

describe('session cookie: Secure only over HTTPS (전송 보안)', () => {
  const login = async (url: string, headers: Record<string, string> = {}) => {
    const r = await fetch(`${url}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Saltway': '1', ...headers }, body: JSON.stringify({ id: 'bori', password: 'barley-field' }) });
    return r.headers.get('set-cookie') ?? '';
  };
  const open = async (trustProxy: boolean) => {
    const store = new Store(join(dir, `a-${trustProxy}.json`));
    store.add('bori', 'barley-field');
    const s: Server = createApp({ store, root: dir, trustProxy });
    await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
    const addr = s.address();
    return { s, url: `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}` };
  };

  it('plain HTTP on a LAN keeps working: no Secure, and a forged X-Forwarded-Proto is not believed', async () => {
    const { s, url } = await open(false);
    expect(await login(url)).not.toMatch(/Secure/);
    expect(await login(url, { 'X-Forwarded-Proto': 'https' })).not.toMatch(/Secure/);
    s.close();
  });

  it('behind a trusted proxy, https requests get Secure and plain ones do not; the other flags stay', async () => {
    const { s, url } = await open(true);
    const secure = await login(url, { 'X-Forwarded-Proto': 'https' });
    expect(secure).toMatch(/; Secure$/);
    expect(secure).toMatch(/HttpOnly; SameSite=Strict; Path=\//);
    expect(await login(url, { 'X-Forwarded-Proto': 'http' })).not.toMatch(/Secure/);
    expect(await login(url)).not.toMatch(/Secure/);
    expect(await login(url, { 'X-Forwarded-Proto': 'https, http' })).toMatch(/; Secure$/); // the first hop is the client's
    s.close();
  });

  it('isSecure: a TLS socket counts, a header only when the proxy is trusted', () => {
    expect(isSecure({ socket: { encrypted: true }, headers: {} }, false)).toBe(true);
    expect(isSecure({ socket: {}, headers: { 'x-forwarded-proto': 'https' } }, false)).toBe(false);
    expect(isSecure({ socket: {}, headers: { 'x-forwarded-proto': 'HTTPS' } }, true)).toBe(true);
    expect(isSecure({ socket: {}, headers: {} }, true)).toBe(false);
  });
});
