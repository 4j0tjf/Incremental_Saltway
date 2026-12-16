// Login against the server PC (GDD 23, boards 21–26). The server decides who someone is and whether
// they already have a nickname; the browser keeps nothing but the session cookie the server sets.
//
// Two backends share one interface:
//   server: the real one, server/index.mjs on the PC that hosts the game.
//   demo:   for the static build with no server PC behind it (vite build --mode demo). It keeps
//           made-up accounts in this browser only, says so on screen, and is never used otherwise.
import { checkNickname, nickKey } from './nickname';

export interface Account {
  id: string;
  nickname: string | null;
}

export type Fail = 'invalid' | 'offline' | 'taken' | 'rule' | 'unauthorized' | 'limited';
export type Result<T> = { ok: true; data: T } | { ok: false; code: Fail; message?: string };

export interface AuthApi {
  readonly kind: 'server' | 'demo';
  /** Whether the server PC answers at all. */
  status(): Promise<boolean>;
  /** The signed-in account, if the session cookie is still good. */
  me(): Promise<Result<Account>>;
  login(id: string, password: string): Promise<Result<Account>>;
  setNickname(name: string): Promise<Result<Account>>;
  logout(): Promise<void>;
}

const TIMEOUT_MS = 6000;

/** Only accept an account the server actually described. */
function account(r: Result<Account>): Result<Account> {
  if (!r.ok) return r;
  const d = r.data as Partial<Account>;
  if (typeof d.id !== 'string' || !(d.nickname === null || typeof d.nickname === 'string')) return { ok: false, code: 'offline' };
  return { ok: true, data: { id: d.id, nickname: d.nickname } };
}

class ServerAuth implements AuthApi {
  readonly kind = 'server';

  private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Result<T>> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(`api/${path}`, {
        method,
        credentials: 'same-origin',
        // The custom header keeps other sites from posting a plain form here (CSRF).
        headers: body === undefined ? { 'X-Saltway': '1' } : { 'Content-Type': 'application/json', 'X-Saltway': '1' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctl.signal,
      });
      // Anything but JSON from our own API means no server PC is answering (a plain web host, for example).
      const json = (res.headers.get('content-type') ?? '').includes('application/json');
      if (res.status >= 500 || res.status === 404 || (res.status !== 204 && !json)) return { ok: false, code: 'offline' };
      const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
      if (res.ok) return { ok: true, data: data as T };
      const code = (data as { error?: Fail }).error;
      if (res.status === 401) return { ok: false, code: code === 'invalid' ? 'invalid' : 'unauthorized' };
      if (res.status === 429) return { ok: false, code: 'limited', message: (data as { message?: string }).message };
      if (res.status === 409) return { ok: false, code: 'taken' };
      return { ok: false, code: code ?? 'rule', message: (data as { message?: string }).message };
    } catch {
      return { ok: false, code: 'offline' };
    } finally {
      clearTimeout(timer);
    }
  }

  async status() {
    const r = await this.call<{ ok: boolean }>('GET', 'status');
    return r.ok && r.data.ok === true;
  }
  me() {
    return this.call<Account>('GET', 'me').then(account);
  }
  login(id: string, password: string) {
    return this.call<Account>('POST', 'login', { id, password }).then(account);
  }
  setNickname(nickname: string) {
    return this.call<Account>('POST', 'nickname', { nickname }).then(account);
  }
  async logout() {
    await this.call('POST', 'logout', {});
  }
}

/** Accounts for the static demo build only, kept in this browser. The crew names on the boards are taken. */
export const DEMO_ACCOUNT = { id: 'saltway07', password: 'saltway' };
const DEMO_KEY = 'saltway.demo.accounts';
const DEMO_SESSION = 'saltway.demo.session';

class DemoAuth implements AuthApi {
  readonly kind = 'demo';

  private load(): Record<string, { password: string; nickname: string | null }> {
    try {
      const raw = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null');
      if (raw && typeof raw === 'object') return raw;
    } catch {
      /* fall through to the seed */
    }
    return {
      [DEMO_ACCOUNT.id]: { password: DEMO_ACCOUNT.password, nickname: null },
      crew2: { password: '-', nickname: '보리' },
      crew3: { password: '-', nickname: '노을' },
      crew4: { password: '-', nickname: '솔' },
    };
  }
  private save(a: ReturnType<DemoAuth['load']>) {
    try {
      localStorage.setItem(DEMO_KEY, JSON.stringify(a));
    } catch {
      /* private mode: the demo still works for this visit */
    }
  }
  private session(): string | null {
    try {
      return sessionStorage.getItem(DEMO_SESSION);
    } catch {
      return null;
    }
  }

  async status() {
    return true;
  }
  async me(): Promise<Result<Account>> {
    const id = this.session();
    const a = id ? this.load()[id] : undefined;
    return a && id ? { ok: true, data: { id, nickname: a.nickname } } : { ok: false, code: 'unauthorized' };
  }
  async login(id: string, password: string): Promise<Result<Account>> {
    const key = id.trim().toLowerCase();
    const a = this.load()[key];
    await new Promise((r) => setTimeout(r, 250));
    if (!a || a.password !== password || a.password === '-') return { ok: false, code: 'invalid' };
    try {
      sessionStorage.setItem(DEMO_SESSION, key);
    } catch {
      /* ignore */
    }
    return { ok: true, data: { id: key, nickname: a.nickname } };
  }
  async setNickname(raw: string): Promise<Result<Account>> {
    const id = this.session();
    const all = this.load();
    if (!id || !all[id]) return { ok: false, code: 'unauthorized' };
    if (all[id].nickname) return { ok: true, data: { id, nickname: all[id].nickname } };
    const c = checkNickname(raw);
    if (!c.ok) return { ok: false, code: 'rule', message: c.reason };
    if (Object.values(all).some((a) => a.nickname && nickKey(a.nickname) === nickKey(c.name))) return { ok: false, code: 'taken' };
    all[id].nickname = c.name;
    this.save(all);
    return { ok: true, data: { id, nickname: c.name } };
  }
  async logout() {
    try {
      sessionStorage.removeItem(DEMO_SESSION);
    } catch {
      /* ignore */
    }
  }
}

export function createAuth(): AuthApi {
  return import.meta.env.VITE_AUTH === 'demo' ? new DemoAuth() : new ServerAuth();
}
