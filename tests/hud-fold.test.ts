// 00 Folding the quest cards and the key guide: the choices, the keys, the stored copy and the 갱신 mark.
// H01–H06 in docs/requests/acceptance.md are run in a browser; these cover the rules behind them.
import { describe, expect, it } from 'vitest';
import { FOLD_DEFAULT, foldKey, foldKeyOf, foldView, HudFold, parseFold, questChanged, questSig, type FoldContext, type FoldState, type KeyLike } from '../src/ui/fold';
import { createWorld } from '../src/sim/world';

const key = (code: string, extra: Partial<KeyLike> = {}): KeyLike => ({ code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...extra });
const ctx = (mode = 'play', extra: Partial<FoldContext> = {}): FoldContext => ({ mode, hints: true, hasCards: true, ...extra });

/** A Storage that remembers, can break, and can be handed a corrupt value. */
function memory(fail = false) {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => {
      if (fail) throw new Error('quota');
      m.set(k, v);
    },
  };
}

describe('00-3 stored choice', () => {
  it('starts open when nothing is stored, or the record is broken', () => {
    expect(parseFold(null)).toEqual(FOLD_DEFAULT);
    expect(parseFold('')).toEqual(FOLD_DEFAULT);
    expect(parseFold('{oops')).toEqual(FOLD_DEFAULT);
    expect(parseFold('[]')).toEqual(FOLD_DEFAULT);
    expect(parseFold('{"quest":true}')).toEqual(FOLD_DEFAULT);
    expect(parseFold('{"quest":"no","guide":false}')).toEqual(FOLD_DEFAULT);
    expect(parseFold('{"quest":0,"guide":1}')).toEqual(FOLD_DEFAULT);
  });
  it('reads a good record and ignores extra fields', () => {
    expect(parseFold('{"quest":false,"guide":true,"x":9}')).toEqual({ quest: false, guide: true });
  });
  it('keeps one key per account, apart from the older key-guide setting', () => {
    expect(foldKey('yeoul01')).toBe('saltway.hud.v1.yeoul01');
    expect(foldKey(null)).toBe('saltway.hud.v1.guest');
    expect(foldKey('yeoul01')).not.toBe('saltway.keys.yeoul01');
  });
  it('writes at once and restores per account', () => {
    const st = memory();
    const a = new HudFold(st);
    a.load('A');
    a.toggle('quest', 'A');
    expect(JSON.parse(st.m.get('saltway.hud.v1.A')!)).toEqual({ quest: false, guide: true });
    // another run of the game, same account
    const again = new HudFold(st);
    again.load('A');
    expect(again.state).toEqual({ quest: false, guide: true });
    // the same device, another account: its own value, here the default
    again.load('B');
    expect(again.state).toEqual(FOLD_DEFAULT);
    expect(st.m.has('saltway.hud.v1.B')).toBe(false);
    again.load('A');
    expect(again.state.quest).toBe(false);
  });
  it('two presses end where they began', () => {
    const f = new HudFold(memory());
    f.load('A');
    f.toggle('guide', 'A');
    expect(f.state).toEqual({ quest: true, guide: false });
    f.toggle('guide', 'A');
    expect(f.state).toEqual(FOLD_DEFAULT);
  });
  it('keeps the choice for the session when the write fails, and says so', () => {
    const f = new HudFold(memory(true));
    f.load('A');
    expect(f.toggle('quest', 'A')).toBe(false);
    expect(f.state.quest).toBe(false);
    expect(f.toggle('guide', 'A')).toBe(false);
    expect(f.state).toEqual({ quest: false, guide: false });
  });
  it('works with no storage at all', () => {
    const f = new HudFold(null);
    f.load('A');
    expect(f.toggle('quest', 'A')).toBe(true);
    expect(f.state.quest).toBe(false);
  });
  it('a storage that throws on read starts open', () => {
    const f = new HudFold({ getItem: () => { throw new Error('denied'); }, setItem: () => undefined });
    f.load('A');
    expect(f.state).toEqual(FOLD_DEFAULT);
  });
});

describe('00-1 keys', () => {
  it('[ folds the quest cards on the map and ] the key guide', () => {
    expect(foldKeyOf(key('BracketLeft'), ctx())).toBe('quest');
    expect(foldKeyOf(key('BracketRight'), ctx())).toBe('guide');
    expect(foldKeyOf(key('KeyE'), ctx())).toBeNull();
    expect(foldKeyOf(key('Tab'), ctx())).toBeNull();
    expect(foldKeyOf(key('Space'), ctx())).toBeNull();
  });
  it('only the first press of a plain key counts', () => {
    expect(foldKeyOf(key('BracketLeft', { repeat: true }), ctx())).toBeNull();
    expect(foldKeyOf(key('BracketRight', { repeat: true }), ctx())).toBeNull();
    for (const mod of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey'] as const) {
      expect(foldKeyOf(key('BracketLeft', { [mod]: true }), ctx())).toBeNull();
      expect(foldKeyOf(key('BracketRight', { [mod]: true }), ctx())).toBeNull();
    }
    expect(foldKeyOf(key('BracketLeft', { isComposing: true }), ctx())).toBeNull();
    expect(foldKeyOf(key('BracketRight', { typing: true }), ctx())).toBeNull();
  });
  it('windows keep their own keys: nothing folds under a shop, a menu or the room window', () => {
    for (const mode of ['shop', 'factory', 'pause', 'guide', 'chart', 'notebook', 'isles', 'gear', 'coop', 'rebuild', 'complete', 'login']) {
      expect(foldKeyOf(key('BracketLeft'), ctx(mode))).toBeNull();
      expect(foldKeyOf(key('BracketRight'), ctx(mode))).toBeNull();
    }
  });
  it('building and picking an area share the bottom state but the right side is out of reach', () => {
    for (const mode of ['build', 'area']) {
      expect(foldKeyOf(key('BracketRight'), ctx(mode))).toBe('guide');
      expect(foldKeyOf(key('BracketLeft'), ctx(mode))).toBeNull();
    }
  });
  it('with the key guide switched off ] is ignored, and [ with no card on show too', () => {
    expect(foldKeyOf(key('BracketRight'), ctx('play', { hints: false }))).toBeNull();
    expect(foldKeyOf(key('BracketLeft'), ctx('play', { hints: false }))).toBe('quest');
    expect(foldKeyOf(key('BracketLeft'), ctx('play', { hasCards: false }))).toBeNull();
  });
});

describe('00-1/00-2 what is on screen', () => {
  const both = (st: FoldState, c = ctx()) => foldView(st, c);
  it('H01 states: open → right folded → both → bottom only → open', () => {
    expect(both({ quest: true, guide: true })).toEqual({ quest: 'open', cardsHidden: false, guide: 'open', strip: true });
    expect(both({ quest: false, guide: true })).toEqual({ quest: 'folded', cardsHidden: true, guide: 'open', strip: true });
    expect(both({ quest: false, guide: false })).toEqual({ quest: 'folded', cardsHidden: true, guide: 'folded', strip: false });
    expect(both({ quest: true, guide: false })).toEqual({ quest: 'open', cardsHidden: false, guide: 'folded', strip: false });
  });
  it('H02 guide off: bar and tab both gone, whatever was folded; the pause menu keeps its keys', () => {
    for (const guide of [true, false]) {
      const v = both({ quest: true, guide }, ctx('play', { hints: false }));
      expect(v.guide).toBe('none');
      expect(v.strip).toBe(false);
    }
    expect(both({ quest: true, guide: false }, ctx('pause', { hints: false })).strip).toBe(true);
    expect(both({ quest: true, guide: false }, ctx('shop', { hints: false })).strip).toBe(false);
  });
  it('H02 switched on again: the folded tab comes back, not the open bar', () => {
    const st = { quest: true, guide: false };
    expect(both(st, ctx('play', { hints: false })).guide).toBe('none');
    expect(both(st, ctx('play', { hints: true }))).toMatchObject({ guide: 'folded', strip: false });
  });
  it('H04 a window brings its own keys even with the guide folded, then the choice returns', () => {
    const st = { quest: false, guide: false };
    for (const mode of ['shop', 'notebook', 'factory', 'chart', 'pause']) {
      const v = both(st, ctx(mode));
      expect(v.strip).toBe(true);
      expect(v.guide).toBe('none');
      expect(v.quest).toBe('none');
    }
    expect(both(st, ctx('build'))).toMatchObject({ guide: 'folded', strip: false, quest: 'none' });
    expect(both(st, ctx('area'))).toMatchObject({ guide: 'folded', strip: false });
    expect(both(st, ctx('play'))).toMatchObject({ guide: 'folded', quest: 'folded' });
  });
  it('no card to fold means no tab and no arrow', () => {
    expect(both({ quest: false, guide: true }, ctx('play', { hasCards: false })).quest).toBe('none');
    expect(both({ quest: false, guide: true }, ctx('play', { hasCards: false })).cardsHidden).toBe(false);
  });
});

describe('00-2 the 갱신 mark', () => {
  const me = (w: ReturnType<typeof createWorld>) => w.s.players[0];

  it('a number moving, a sale or the ledger never counts', () => {
    const w = createWorld();
    w.s.goal = 3;
    const a = questSig(w, me(w));
    w.s.money += 40;
    w.s.stats.removed += 30;
    w.s.market.sale = 1;
    expect(questChanged(a, questSig(w, me(w)))).toBe(false);
  });
  it('a new goal counts', () => {
    const w = createWorld();
    w.s.goal = 3;
    const a = questSig(w, me(w));
    w.s.goal = 4;
    expect(questChanged(a, questSig(w, me(w)))).toBe(true);
  });
  it('the first goals count when their step moves (collect → sell)', () => {
    const w = createWorld();
    const a = questSig(w, me(w));
    expect(a.goal).toContain('collect');
    me(w).inv.salt = 10;
    const b = questSig(w, me(w));
    expect(b.goal).toContain('sell');
    expect(questChanged(a, b)).toBe(true);
  });
  it('the followed letter moving a step counts; choosing another letter does not', () => {
    const w = createWorld();
    w.s.goal = 3;
    me(w).track = 1;
    const a = questSig(w, me(w));
    expect(a.shown).toBe(1);
    w.s.post.envelope = true;
    const b = questSig(w, me(w));
    expect(b.step).toBe(a.step + 1);
    expect(questChanged(a, b)).toBe(true);
    // the player follows letter 2 from the notebook: their own doing
    me(w).track = 2;
    expect(questChanged(b, questSig(w, me(w)))).toBe(false);
  });
  it('finishing a mission counts, and so does the next island mission showing up', () => {
    const w = createWorld();
    w.s.goal = 3;
    me(w).track = 1;
    const a = questSig(w, me(w));
    w.s.post.done.push(1);
    const b = questSig(w, me(w));
    expect(b.shown).toBe(0);
    expect(questChanged(a, b)).toBe(true);
    // on 물때섬 mission 25 delivered, 26 takes its place on the card
    me(w).at = 'tide';
    const c = questSig(w, me(w));
    expect(c.shown).toBe(25);
    w.s.post.done.push(25);
    const d = questSig(w, me(w));
    expect(d.shown).toBe(26);
    expect(questChanged(c, d)).toBe(true);
  });

  it('the mark stays until the cards are opened, and appears once however much happens', () => {
    const st = memory();
    const f = new HudFold(st);
    f.load('A');
    const w = createWorld();
    w.s.goal = 2;
    f.watch(w, me(w));
    f.toggle('quest', 'A'); // folded
    f.watch(w, me(w));
    expect(f.unread).toBe(false);
    w.s.goal = 3;
    f.watch(w, me(w));
    expect(f.unread).toBe(true);
    w.s.goal = 4;
    w.s.goal = 5;
    f.watch(w, me(w));
    expect(f.unread).toBe(true);
    f.toggle('quest', 'A'); // opened
    expect(f.unread).toBe(false);
    f.watch(w, me(w));
    expect(f.unread).toBe(false);
  });
  it('never marks while the cards are open', () => {
    const f = new HudFold(null);
    f.load('A');
    const w = createWorld();
    w.s.goal = 2;
    f.watch(w, me(w));
    w.s.goal = 3;
    f.watch(w, me(w));
    expect(f.unread).toBe(false);
  });
  it('a different world (login, room, resync) starts a fresh baseline and is not news', () => {
    const f = new HudFold(null);
    f.load('A');
    f.toggle('quest', 'A');
    const w1 = createWorld();
    w1.s.goal = 2;
    f.watch(w1, me(w1));
    const w2 = createWorld();
    w2.s.goal = 6;
    f.watch(w2, me(w2));
    expect(f.unread).toBe(false);
    w2.s.goal = 7;
    f.watch(w2, me(w2));
    expect(f.unread).toBe(true);
    // another account on the same device starts clean
    f.load('B');
    expect(f.unread).toBe(false);
  });
});
