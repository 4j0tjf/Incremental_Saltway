// Nickname rules from GDD 23 (login). The server PC checks the same rules in server/rules.mjs;
// this copy only lets the screen answer before the request goes out.

export const NICK_MIN = 2;
export const NICK_MAX = 12;

/** Names that could pass for staff or the game itself, compared without case: anywhere in the name, or the whole name. */
export const RESERVED_PART = ['운영자', '관리자', '운영팀', '관리팀', 'admin', 'operator', 'moderator', 'staff'];
export const RESERVED_WHOLE = ['gm', 'mod', 'system', '시스템', '소금길', 'saltway'];

/** Trim the ends and compose Hangul (NFC), so the same name always has one spelling. */
export const normalizeNickname = (raw: string) => raw.normalize('NFC').trim();

/** Length in characters as a person counts them. */
export const nickLength = (name: string) => [...name.normalize('NFC')].length;

/** Key for uniqueness: Latin letters compare without case. */
export const nickKey = (name: string) => normalizeNickname(name).toLowerCase();

export type NickCheck = { ok: true; name: string } | { ok: false; reason: string };

export function checkNickname(raw: string): NickCheck {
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
