// 00 Folding the right quest cards and the bottom key guide (GDD 23, boards 208–213).
// Everything here is pure: what is folded, what each mode shows, which key does what, and when the folded
// quest tab earns its "갱신" mark. main.ts reads this and touches the DOM; tests/hud-fold.test.ts runs it bare.
import { ISLE_MISSIONS, isDone, LETTERS, missionSteps, trackedMission } from '../sim/post';
import type { Player, World } from '../sim/types';
import { goalStep } from '../sim/world';

/** True means open. Both start open; each is kept per account on this device, never sent to a room (00-3). */
export interface FoldState {
  quest: boolean;
  guide: boolean;
}
export const FOLD_DEFAULT: FoldState = { quest: true, guide: true };
export const foldKey = (account: string | null | undefined) => `saltway.hud.v1.${account ?? 'guest'}`;

/** A missing, unreadable or half-valid record starts from the defaults rather than guessing (00-3). */
export function parseFold(raw: string | null | undefined): FoldState {
  try {
    const v = JSON.parse(raw ?? 'null');
    if (v && typeof v === 'object' && typeof v.quest === 'boolean' && typeof v.guide === 'boolean') return { quest: v.quest, guide: v.guide };
  } catch {
    /* fall through */
  }
  return { ...FOLD_DEFAULT };
}

/** The key bar can be folded where the map is the screen: walking, building, picking an area (00-2). */
export const GUIDE_FOLDABLE = (mode: string) => mode === 'play' || mode === 'build' || mode === 'area';

export interface FoldContext {
  mode: string;
  /** The older setting in the pause menu: the whole bottom guide on or off. */
  hints: boolean;
  /** At least one of the three right cards would be drawn right now. */
  hasCards: boolean;
}

export type TabView = 'none' | 'open' | 'folded';
export interface FoldView {
  /** The corner arrow when open, the tab when folded, nothing when there is nothing to fold. */
  quest: TabView;
  cardsHidden: boolean;
  guide: TabView;
  /** The key bar itself (a window's own keys, or the folded-open bar). */
  strip: boolean;
}

export function foldView(st: FoldState, c: FoldContext): FoldView {
  const quest: TabView = c.mode === 'play' && c.hasCards ? (st.quest ? 'open' : 'folded') : 'none';
  if (GUIDE_FOLDABLE(c.mode)) {
    // Guide switched off in the menu: bar and tab are both gone (board 213).
    if (!c.hints) return { quest, cardsHidden: quest === 'folded', guide: 'none', strip: false };
    return { quest, cardsHidden: quest === 'folded', guide: st.guide ? 'open' : 'folded', strip: st.guide };
  }
  // A window owns the bottom bar with its own keys; the fold choice waits and comes back with the map.
  return { quest, cardsHidden: quest === 'folded', guide: 'none', strip: c.hints || c.mode === 'pause' };
}

export interface KeyLike {
  code: string;
  repeat: boolean;
  isComposing?: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  /** The element that has focus: typing in a field is never a shortcut. */
  typing?: boolean;
}

/** `[` folds the quest cards, `]` the key guide. Only the first press of a plain key counts (00-1). */
export function foldKeyOf(e: KeyLike, c: FoldContext): 'quest' | 'guide' | null {
  if (e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.typing) return null;
  if (e.code === 'BracketLeft') return c.mode === 'play' && c.hasCards ? 'quest' : null;
  if (e.code === 'BracketRight') return GUIDE_FOLDABLE(c.mode) && c.hints ? 'guide' : null;
  return null;
}

/**
 * What the folded quest tab watches: a new goal step, or a letter or mission finishing, or the followed
 * mission moving on a step. A number going up, a sale line or the ledger never counts (00-2).
 */
export interface QuestSig {
  goal: string;
  /** The mission the tracker shows, and how far along it is. */
  shown: number;
  step: number;
  /** How many missions are delivered. */
  done: number;
}

export function questSig(w: World, me: Player): QuestSig {
  const { s } = w;
  const st = goalStep(w, me);
  const id = trackedMission(w, me);
  return {
    goal: `${s.goal}:${st ? `${st.stage}:${st.key}` : ''}`,
    shown: id ?? 0,
    step: id ? missionSteps(s, id).findIndex((x) => x.have < x.need) : -1,
    done: [...LETTERS, ...ISLE_MISSIONS].filter((m) => isDone(s, m)).length,
  };
}

/** True when going from `a` to `b` is something the player should be told about. */
export function questChanged(a: QuestSig, b: QuestSig): boolean {
  if (a.goal !== b.goal || b.done > a.done) return true;
  // Choosing another letter in the notebook is the player's own doing; moving along the same one is news.
  return b.shown !== 0 && a.shown === b.shown && a.step !== b.step;
}

/** Remembers the fold choice, the quest mark, and the last signature it saw. No DOM, no storage of its own. */
export class HudFold {
  state: FoldState = { ...FOLD_DEFAULT };
  /** A step moved while the quest cards were folded. Session only. */
  unread = false;
  private world: World | null = null;
  private sig: QuestSig | null = null;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null = null) {}

  /** Read this account's choice again (login, account switch). The mark starts clean. */
  load(account: string | null | undefined) {
    let raw: string | null = null;
    try {
      raw = this.storage?.getItem(foldKey(account)) ?? null;
    } catch {
      /* private mode: start open */
    }
    this.state = parseFold(raw);
    this.unread = false;
    this.world = null;
    this.sig = null;
  }

  /** Flip one side, write it down at once, and keep the choice for this session if the write fails (00-3). */
  toggle(id: 'quest' | 'guide', account: string | null | undefined): boolean {
    this.state = { ...this.state, [id]: !this.state[id] };
    if (id === 'quest' && this.state.quest) this.unread = false;
    try {
      this.storage?.setItem(foldKey(account), JSON.stringify(this.state));
      return true;
    } catch {
      return false;
    }
  }

  /** Call every frame. A different world object (a new archipelago, a room, a resync) starts a fresh baseline. */
  watch(w: World, me: Player) {
    const sig = questSig(w, me);
    if (this.world !== w || !this.sig) {
      this.world = w;
      this.sig = sig;
      return;
    }
    if (!this.state.quest && questChanged(this.sig, sig)) this.unread = true;
    this.sig = sig;
    if (this.state.quest) this.unread = false;
  }

  view(c: FoldContext): FoldView {
    return foldView(this.state, c);
  }
}
