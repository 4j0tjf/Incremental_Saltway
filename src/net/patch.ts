// Changes between two states, small enough to send every tick (docs/requests/01-prototype.md, 01-2).
// The host keeps the last state it told everyone, works out what differs from the new one and sends only that;
// a guest applies it to the full record it got on entry. Works on any JSON-shaped state, so new fields in the sim
// travel without touching this file.
//
//   [0, value]                          replace
//   [1, { key: patch }, [removed]?]     object: changed keys, and keys that are gone
//   [2, length, [i, v, i, v …], [[i, patch] …]?]   array: new length, changed plain values, changed nested values
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type Patch = [0, Json] | [1, { [k: string]: Patch }, string[]?] | [2, number, Json[], PatchAt[]?];
export interface PatchAt extends Array<number | Patch> {
  0: number;
  1: Patch;
}

/** Numbers go over the wire to three places: what a guest sees is what the host last told, never a longer tail. */
const round = (_k: string, v: unknown) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v);

/** A copy of the state as it travels: plain JSON, numbers rounded. */
export function wire<T>(state: T): T {
  return JSON.parse(JSON.stringify(state, round)) as T;
}

const isObj = (v: unknown): v is Record<string, Json> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isPlain = (v: unknown) => typeof v !== 'object' || v === null;

/** What turns `a` into `b`, or undefined when they are the same. */
export function diff(a: Json, b: Json): Patch | undefined {
  if (a === b) return undefined;
  if (Array.isArray(a) && Array.isArray(b)) {
    const flat: Json[] = [];
    const deep: PatchAt[] = [];
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) {
      if (a[i] === b[i]) continue;
      if (isPlain(b[i]) || isPlain(a[i])) {
        flat.push(i, b[i]);
        continue;
      }
      const p = diff(a[i], b[i]);
      if (p) deep.push([i, p] as PatchAt);
    }
    for (let i = n; i < b.length; i++) {
      if (isPlain(b[i])) flat.push(i, b[i]);
      else deep.push([i, [0, b[i]]] as PatchAt);
    }
    if (!flat.length && !deep.length && a.length === b.length) return undefined;
    return deep.length ? [2, b.length, flat, deep] : [2, b.length, flat];
  }
  if (isObj(a) && isObj(b)) {
    const set: Record<string, Patch> = {};
    let any = false;
    for (const k of Object.keys(b)) {
      if (!(k in a)) {
        set[k] = [0, b[k]];
        any = true;
        continue;
      }
      const p = diff(a[k], b[k]);
      if (p) {
        set[k] = p;
        any = true;
      }
    }
    const gone = Object.keys(a).filter((k) => !(k in b));
    if (!any && !gone.length) return undefined;
    return gone.length ? [1, set, gone] : [1, set];
  }
  return [0, b];
}

/** Apply a patch in place where it can; returns the new value, which is the same object unless it was replaced. */
export function apply(a: Json, p: Patch): Json {
  switch (p[0]) {
    case 0:
      return p[1];
    case 1: {
      if (!isObj(a)) throw new Error('patch: not an object');
      for (const [k, sub] of Object.entries(p[1])) a[k] = k in a ? apply(a[k], sub) : apply(null, sub);
      if (p[2]) for (const k of p[2]) delete a[k];
      return a;
    }
    case 2: {
      if (!Array.isArray(a)) throw new Error('patch: not an array');
      a.length = p[1];
      const flat = p[2];
      for (let i = 0; i < flat.length; i += 2) a[flat[i] as number] = flat[i + 1];
      if (p[3]) for (const at of p[3]) a[at[0]] = apply(a[at[0]] ?? null, at[1]);
      return a;
    }
    default:
      throw new Error('patch: unknown');
  }
}

/** The top-level keys a patch touches, so a guest knows whether the map or the buildings changed. */
export function touched(p: Patch): Set<string> {
  return p[0] === 1 ? new Set(Object.keys(p[1]).concat(p[2] ?? [])) : new Set();
}
