// The DOM side of 00: paints what fold.ts decided. Nothing here keeps state of its own.
import type { FoldView, TabView } from './fold';
import { $ } from './hud';

const TAB = {
  quest: { el: 'questfold', title: '퀘스트', key: '[', icon: '<img src="icons/flag.svg" alt="">' },
  guide: { el: 'guidefold', title: '키 안내', key: ']', icon: '<i class="keyboard" aria-hidden="true"></i>' },
} as const;

/** The button's content is its own: hud.ts and post.ts rewrite the cards, never this (00-3). */
function paintTab(id: keyof typeof TAB, view: TabView, unread: boolean) {
  const t = TAB[id];
  const el = $(t.el);
  const sig = `${view}|${unread}`;
  if (el.dataset.k === sig) return;
  el.dataset.k = sig;
  el.classList.toggle('hidden', view === 'none');
  if (view === 'none') return;
  const open = view === 'open';
  const label = `${t.title} ${open ? '접기' : '펼치기'}　${t.key}`;
  el.setAttribute('aria-expanded', String(open));
  el.setAttribute('aria-label', label + (!open && unread ? '　의뢰 갱신' : ''));
  el.title = label;
  el.innerHTML = '<i class="arrow" aria-hidden="true"></i>' + (open ? '' : `${t.icon}${t.title}${unread ? '<span class="update">갱신</span>' : ''}`);
}

export function paintFold(v: FoldView, unread: boolean, lead: string | null) {
  $('cards').classList.toggle('hidden', v.cardsHidden);
  for (const id of ['goal', 'track', 'ledger']) $(id).classList.toggle('lead', id === lead);
  $('keys').classList.toggle('hidden', !v.strip);
  $('bottom').classList.toggle('foldable', v.guide === 'open');
  paintTab('quest', v.quest, unread);
  paintTab('guide', v.guide, false);
}

/** Which of the three right cards are drawn now, and the first of them (it carries the arrow). */
export function visibleCards(isle: boolean): { any: boolean; lead: string | null } {
  // 물때섬 shows its own mission and none of the goal card (style.css).
  const on = { goal: !isle, track: !$('track').classList.contains('hidden'), ledger: !$('ledger').classList.contains('hidden') };
  const lead = (['goal', 'track', 'ledger'] as const).find((k) => on[k]) ?? null;
  return { any: lead !== null, lead };
}

/** A focused field is never a shortcut target. */
export const typingTarget = (t: EventTarget | null) => t instanceof Element && t.matches('input, textarea, select, [contenteditable]');
