// Account and nickname rules for the server PC (GDD 23). The game screen keeps a copy of the
// nickname rules in src/net/nickname.ts so it can answer before asking; this file is the authority.

export const NICK_MIN = 2;
export const NICK_MAX = 12;
export const RESERVED_PART = ['운영자', '관리자', '운영팀', '관리팀', 'admin', 'operator', 'moderator', 'staff'];
export const RESERVED_WHOLE = ['gm', 'mod', 'system', '시스템', '소금길', 'saltway'];

export const normalizeNickname = (raw) => String(raw ?? '').normalize('NFC').trim();
export const nickLength = (name) => [...String(name).normalize('NFC')].length;
export const nickKey = (name) => normalizeNickname(name).toLowerCase();

/** @returns {{ ok: true, name: string } | { ok: false, reason: string }} */
export function checkNickname(raw) {
  const name = normalizeNickname(raw);
  const n = nickLength(name);
  if (n < NICK_MIN) return { ok: false, reason: `${NICK_MIN}자 이상 입력하세요.` };
  if (n > NICK_MAX) return { ok: false, reason: `${NICK_MAX}자까지 입력할 수 있어요.` };
  if (/\s/u.test(name)) return { ok: false, reason: '띄어쓰기 없이 입력하세요.' };
  if (!/^[가-힣A-Za-z0-9]+$/u.test(name)) return { ok: false, reason: '한글 완성형, 영문, 숫자만 쓸 수 있어요.' };
  const key = name.toLowerCase();
  if (RESERVED_PART.some((r) => key.includes(r)) || RESERVED_WHOLE.includes(key)) return { ok: false, reason: '운영자로 보일 수 있는 이름은 쓸 수 없어요.' };
  return { ok: true, name };
}

/** Login ids: 3–20 of a–z, 0–9, _ and -, compared without case. */
export const ID_RULE = /^[a-z0-9_-]{3,20}$/;
export const normalizeId = (raw) => String(raw ?? '').trim().toLowerCase();
export const PASSWORD_MIN = 8;
