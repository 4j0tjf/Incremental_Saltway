// Accounts on the server PC: one JSON file, written whole and renamed into place so a crash
// never leaves half a file. Passwords are kept only as scrypt hashes with their own salt.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { checkNickname, ID_RULE, nickKey, normalizeId, PASSWORD_MIN } from './rules.mjs';

const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 64;

export function hashPassword(password, salt = randomBytes(16)) {
  const hash = scryptSync(String(password).normalize('NFC'), salt, KEYLEN, SCRYPT);
  return { salt: salt.toString('base64'), hash: hash.toString('base64') };
}

export function verifyPassword(password, rec) {
  const hash = scryptSync(String(password).normalize('NFC'), Buffer.from(rec.salt, 'base64'), KEYLEN, SCRYPT);
  const want = Buffer.from(rec.hash, 'base64');
  return want.length === hash.length && timingSafeEqual(want, hash);
}

// Checked when an id does not exist, so a wrong id takes as long as a wrong password.
const DUMMY = hashPassword('not-a-real-password');

export class Store {
  constructor(file) {
    this.file = file;
    this.data = { accounts: {} };
    if (existsSync(file)) this.data = JSON.parse(readFileSync(file, 'utf8'));
    this.data.accounts ??= {};
  }

  save() {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
  }

  get(id) {
    return this.data.accounts[normalizeId(id)] ?? null;
  }

  list() {
    return Object.values(this.data.accounts);
  }

  /** The administrator issues accounts ahead of time (GDD 23); players never create one. */
  add(rawId, password) {
    const id = normalizeId(rawId);
    if (!ID_RULE.test(id)) throw new Error('아이디는 영문 소문자, 숫자, _ - 로 3~20자입니다.');
    if (this.data.accounts[id]) throw new Error(`이미 있는 아이디입니다: ${id}`);
    if (String(password).length < PASSWORD_MIN) throw new Error(`비밀번호는 ${PASSWORD_MIN}자 이상이어야 합니다.`);
    this.data.accounts[id] = { id, ...hashPassword(password), nickname: null, created: new Date().toISOString() };
    this.save();
    return this.data.accounts[id];
  }

  setPassword(rawId, password) {
    const a = this.get(rawId);
    if (!a) throw new Error('없는 아이디입니다.');
    if (String(password).length < PASSWORD_MIN) throw new Error(`비밀번호는 ${PASSWORD_MIN}자 이상이어야 합니다.`);
    Object.assign(a, hashPassword(password));
    this.save();
  }

  remove(rawId) {
    const id = normalizeId(rawId);
    if (!this.data.accounts[id]) throw new Error('없는 아이디입니다.');
    delete this.data.accounts[id];
    this.save();
  }

  clearNickname(rawId) {
    const a = this.get(rawId);
    if (!a) throw new Error('없는 아이디입니다.');
    a.nickname = null;
    this.save();
  }

  /** The account if the password matches; null for a wrong password or an unknown id alike. */
  check(rawId, password) {
    const a = this.get(rawId);
    if (!a) {
      verifyPassword(password, DUMMY);
      return null;
    }
    return verifyPassword(password, a) ? a : null;
  }

  /**
   * Give an account its nickname, once. Node runs this start to finish without interruption,
   * so of two people asking for the same name at once the first one saved wins (GDD 23).
   * @returns {{ ok: true, account } | { ok: false, code: 'rule' | 'taken', reason?: string }}
   */
  setNickname(rawId, raw) {
    const a = this.get(rawId);
    if (!a) return { ok: false, code: 'rule', reason: '없는 계정입니다.' };
    if (a.nickname) return { ok: true, account: a };
    const c = checkNickname(raw);
    if (!c.ok) return { ok: false, code: 'rule', reason: c.reason };
    const key = nickKey(c.name);
    if (this.list().some((o) => o.nickname && nickKey(o.nickname) === key)) return { ok: false, code: 'taken' };
    a.nickname = c.name;
    this.save();
    return { ok: true, account: a };
  }
}
