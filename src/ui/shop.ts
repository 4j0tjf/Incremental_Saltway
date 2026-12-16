// The wharf shop and the field shop U (boards 39–49): four tabs, ↑↓ items, E buys (GDD 37, 38).

import {
  absorbRadius, HIT_TIME, hitInterval, PRICE, reachOf, saltPay, saltTenths, scrapeWidth, UPGRADE_ORDER, UPGRADE_STAT, UPGRADES, upgradeCost, upgradeLock, upgradeStat,
  walkSpeed, yieldPerTile, type UpgradeKey,
} from '../sim/data';
import {
  AREA_MAX, hireCost, KEEP_PRESETS, MOD_COST, MOD_LINES, MODS, ROLE_INFO, ROLES, roleCount, SALE_TIERS, salePeriod, sellableSalt, WORKER_MAX,
  type ModLine, type Role,
} from '../sim/market';
import type { Command } from '../sim/step';
import type { Player, World } from '../sim/types';
import { capacity } from '../sim/world';
import { keycap, set, won } from './hud';

export type ShopTab = 'up' | 'sale' | 'crew' | 'mod';
export const SHOP_TABS: ShopTab[] = ['up', 'sale', 'crew', 'mod'];
const TAB_NAME: Record<ShopTab, string> = { up: '기본 강화', sale: '자동 판매', crew: '염전 일꾼', mod: '갈퀴 개조' };

/** What the last walk into the dock sold, shown above the upgrades (board 39). */
export interface DockSale {
  amount: number;
  salt: number;
  brick: number;
  /** Bricks handed in for the public delivery before the rest was sold. */
  gave: number;
}

export interface ShopState {
  tab: ShopTab;
  /** Index into this tab's items. */
  sel: number;
  /** E at the dock, or U anywhere after the first sale. */
  from: 'dock' | 'field';
  /** Hire one or five at a time (board 42). */
  batch: 1 | 5;
  /** The role −1 / +1 work on, and the rake line the buttons work on. */
  role: Role;
  line: ModLine;
  /** Digits typed for 직접 입력, or null when not typing (board 41). */
  typing: string | null;
  sale: DockSale | null;
}

export function newShop(from: ShopState['from'], sale: DockSale | null = null): ShopState {
  return { tab: 'up', sel: 0, from, batch: 1, role: 'collect', line: 'rush', typing: null, sale };
}

type Item = string;

/** Items in reading order: ↑↓ walk this list. */
export function shopItems(st: ShopState): Item[] {
  switch (st.tab) {
    case 'up': return [...UPGRADE_ORDER];
    case 'sale': return ['buy', 'toggle', ...KEEP_PRESETS.map((n) => `keep${n}`), 'keepX'];
    case 'crew': return ['n1', 'n5', 'hire', ...ROLES, 'minus', 'plus', 'area', 'auto'];
    case 'mod': return [...MOD_LINES, 'equip', 'buy'];
  }
}

/** Move the focus within a tab; role and line cards also become what the buttons act on. */
export function shopMove(st: ShopState, delta: number) {
  const items = shopItems(st);
  st.sel = (st.sel + delta + items.length) % items.length;
  const it = items[st.sel];
  if ((ROLES as string[]).includes(it)) st.role = it as Role;
  if ((MOD_LINES as string[]).includes(it)) st.line = it as ModLine;
}

export function shopTab(st: ShopState, delta: number) {
  const i = SHOP_TABS.indexOf(st.tab);
  st.tab = SHOP_TABS[(i + delta + SHOP_TABS.length) % SHOP_TABS.length];
  st.sel = 0;
  st.typing = null;
  // Land on what the player most likely wants on this tab.
  const items = shopItems(st);
  if (st.tab === 'mod') st.sel = items.indexOf(st.line);
}

/** The first card worth buying when the shop opens (GDD 22): the first upgrade not owned, else the first that can still go up. */
export function recommendedUpgrade(w: World, from = 0): number {
  const u = w.s.upgrades;
  const n = UPGRADE_ORDER.length;
  const order = Array.from({ length: n }, (_, i) => (from + i) % n);
  const ok = (i: number) => u[UPGRADE_ORDER[i]] < UPGRADES[UPGRADE_ORDER[i]].max && !upgradeLock(u, UPGRADE_ORDER[i]);
  return order.find((i) => ok(i) && !u[UPGRADE_ORDER[i]]) ?? order.find(ok) ?? 0;
}

export type ShopResult = { cmd: Command } | { area: true } | { typing: true } | { error: true } | null;

/** E on the focused item. */
export function shopPress(w: World, st: ShopState, p: Player): ShopResult {
  const { s } = w;
  const pid = p.id;
  const it = shopItems(st)[st.sel];
  switch (st.tab) {
    case 'up': {
      const key = it as UpgradeKey;
      if (s.upgrades[key] >= UPGRADES[key].max || upgradeLock(s.upgrades, key)) return { error: true };
      return { cmd: { t: 'buy', pid, key } };
    }
    case 'sale': {
      if (it === 'buy') return s.market.sale >= SALE_TIERS.length ? { error: true } : { cmd: { t: 'saleBuy', pid } };
      if (it === 'toggle') return s.market.sale ? { cmd: { t: 'saleToggle', pid } } : { error: true };
      if (it === 'keepX') {
        st.typing = '';
        return { typing: true };
      }
      return { cmd: { t: 'saleKeep', pid, n: Number(it.slice(4)) } };
    }
    case 'crew': {
      if (it === 'n1' || it === 'n5') {
        st.batch = it === 'n1' ? 1 : 5;
        return null;
      }
      if (it === 'hire') return s.market.workers.length >= WORKER_MAX ? { error: true } : { cmd: { t: 'hire', pid, count: st.batch } };
      if (it === 'minus') return { cmd: { t: 'role', pid, role: st.role, delta: -1 } };
      if (it === 'plus' || (ROLES as string[]).includes(it)) return { cmd: { t: 'role', pid, role: st.role, delta: 1 } };
      if (it === 'area') return { area: true };
      if (it === 'auto') return s.market.area ? { cmd: { t: 'areaAuto', pid } } : { error: true };
      return null;
    }
    case 'mod': {
      const line = st.line;
      const tier = s.market.mods[line];
      const canBuy = tier < MOD_COST.length;
      if (it === 'equip') return tier && p.mod !== line ? { cmd: { t: 'modEquip', pid, line } } : { error: true };
      if (it === 'buy') return canBuy ? { cmd: { t: 'modBuy', pid, line } } : { error: true };
      // A line card: buy its next tier, or put it on when there is nothing left to buy (GDD 38).
      if (canBuy) return { cmd: { t: 'modBuy', pid, line } };
      return tier && p.mod !== line ? { cmd: { t: 'modEquip', pid, line } } : { error: true };
    }
  }
}

// ── mouse (GDD 37: the shop works without the keyboard) ──

/** On-screen digits for 남길 소금: no keyboard needed, the estimate shown before saving (board 58). */
function keypad(w: World, st: ShopState, p: Player): string {
  const cap = capacity(w.s);
  const n = Number(st.typing || '0');
  const over = n > cap;
  const sell = Math.max(0, p.inv.salt - n);
  const est = saltPay(w.s.upgrades, sell, w.s.market.carry).won;
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => `<i data-pad="${d}">${d}</i>`).join('');
  return `<div class="keypad"><div class="kv"><span>남길 ${n}개 → 팔 수 있는 소금</span><b>${over ? `최대 ${cap}개` : `${sell}개 · ${won(est)}`}</b></div>
    <div class="pad">${digits}<i data-pad="back">←</i><i data-pad="clear">지우기</i></div>
    <div class="padfoot"><i data-pad="cancel">취소</i><i data-pad="save" class="${over ? 'off' : 'go'}">저장</i></div></div>`;
}

export type ShopClick = ShopResult | { close: true } | { tab: true };

/** A click inside the shop: tabs and cards only select; a button or chip carries out its action (GDD 37). */
export function shopClick(w: World, st: ShopState, p: Player, el: Element): ShopClick {
  const hit = (sel: string) => el.closest<HTMLElement>(sel);
  if (hit('[data-x]')) return { close: true };
  const pad = hit('[data-pad]')?.dataset.pad;
  if (pad && st.typing !== null) {
    if (pad === 'cancel') st.typing = null;
    else if (pad === 'save') {
      if (Number(st.typing || '0') > capacity(w.s)) return { error: true };
      const n = Number(st.typing || '0');
      st.typing = null;
      return { cmd: { t: 'saleKeep', pid: p.id, n } };
    } else if (pad === 'clear') st.typing = '';
    else if (pad === 'back') st.typing = st.typing.slice(0, -1);
    else if (st.typing.length < 3) st.typing = (st.typing === '0' ? '' : st.typing) + pad;
    return { typing: true };
  }
  const tab = hit('[data-tab]')?.dataset.tab as ShopTab | undefined;
  if (tab && SHOP_TABS.includes(tab)) {
    if (tab !== st.tab) {
      st.tab = tab;
      st.sel = tab === 'mod' ? shopItems(st).indexOf(st.line) : 0;
      st.typing = null;
    }
    return { tab: true };
  }
  const row = hit('[data-it]');
  if (!row || st.typing !== null) return null;
  const at = shopItems(st).indexOf(row.dataset.it!);
  if (at < 0) return null;
  const was = st.sel;
  st.sel = at;
  const it = row.dataset.it!;
  if ((ROLES as string[]).includes(it)) st.role = it as Role;
  if ((MOD_LINES as string[]).includes(it)) st.line = it as ModLine;
  // A card only selects; a button runs. Up on a card keeps the choice when the pointer merely passes (no hover logic).
  if (!row.dataset.act) return was === at ? null : { tab: true };
  return shopPress(w, st, p);
}

// ── drawing ──

const UP_ART: Record<UpgradeKey, string> = {
  speed: 'up-speed', range: 'up-width', belt: 'up-belt', blade: 'up-blade', boots: 'up-stride', magnet: 'up-net', pole: 'up-pole', sort: 'up-sort', value: 'up-value',
};
const UP_DESC: Record<UpgradeKey, string> = {
  speed: '같은 시간에 소금을 더 자주 긁습니다.',
  range: '한 번에 옆 칸까지 함께 긁습니다. V로 한 칸씩 팔 수도 있어요.',
  belt: '한 번 왕복에 더 많이 나릅니다.',
  blade: '두 칸마다 소금 1개를 더 얻습니다.',
  boots: '강화할 때마다 기본 걷는 속도가 20%씩 빨라집니다. 뗏목과 일꾼은 그대로예요.',
  magnet: '멀리서 부서진 소금도 바로 짐에 들어옵니다.',
  pole: '앞쪽의 가장 가까운 소금 칸까지 닿습니다. 건물 너머는 닿지 않아요.',
  sort: '직접 깬 칸마다 소금 1개를 더 얻습니다.',
  value: '부두·정기 판매·일꾼이 파는 소금에 적용됩니다. 소금벽돌은 기존처럼 한 장에 6원입니다.',
};
/** One salt's price as text: "2.2원" (GDD 39). */
export const unitWon = (u: World['s']['upgrades']) => `${(saltTenths(u) / 10).toFixed(1)}원`;
const art = (name: string, cls = '') => `<img class="${cls}" src="art/${name}.svg" alt="">`;
/** One 48 × 48 frame of the salt doll sheet: column, row (stand, carry, rake, mixed, rest, sell). */
export const ling = (col: number, row: number, size = 48) =>
  `<i class="ling" style="width:${size}px;height:${size}px;background-size:${4 * size}px ${6 * size}px;background-position:${-col * size}px ${-row * size}px"></i>`;
const ROLE_ROW: Record<Role, number> = { collect: 1, dig: 2, mixed: 3, idle: 4 };
const MOD_TONE: Record<ModLine, string> = { rush: 'rush', crush: 'crush', prism: 'prism', echo: 'echo' };

/** Tiles for the detail preview: the player and the cells the upgrade reaches, on a 7 × 3 patch of salt. */
function preview(w: World, k: UpgradeKey, level: number): string {
  const u = { ...w.s.upgrades, [k]: level };
  let me = -1;
  const lit = new Set<number>();
  if (k === 'range') for (let i = 0; i < scrapeWidth(u); i++) lit.add(7 + 3 - (scrapeWidth(u) - 1) / 2 + i);
  else if (k === 'pole') {
    me = 7;
    lit.add(7 + reachOf(u));
  } else if (k === 'magnet') {
    me = 10;
    for (let i = 0; i < 21; i++) if (i !== me && Math.hypot((i % 7) - 3, Math.floor(i / 7) - 1) <= absorbRadius(u) + 1e-9) lit.add(i);
  } else return '';
  const cells = Array.from({ length: 21 }, (_, i) => `<i class="${lit.has(i) ? 'lit' : ''}">${i === me ? '<img src="art/player-1.svg" alt="">' : ''}</i>`);
  return `<div class="tiles">${cells.join('')}</div>`;
}

/** "1칸" → "3칸" reads "1 → 3칸", "초당 4칸" → "초당 4.4칸" reads "초당 4 → 4.4칸" (board 37). */
export function statChange(now: string, after: string): string {
  const re = /^(.*?)(\d+(?:\.\d+)?)(.*)$/;
  const a = re.exec(now);
  const b = re.exec(after);
  if (!a || !b || a[1] !== b[1] || a[3] !== b[3]) return `${now} → ${after}`;
  return `${a[1]}${a[2]} → ${b[2]}${a[3]}`;
}

const kv = (k: string, v: string, cls = '') => `<div class="kv ${cls}"><span>${k}</span><b>${v}</b></div>`;
/** The green button, or a dimmed one that says why not. */
function button(text: string, ok: boolean, focused: boolean, cls = '', it = '') {
  return `<div class="btn go ${ok ? '' : 'off'} ${focused ? 'sel' : ''} ${cls}" ${it ? `data-it="${it}" data-act="1"` : ''}>${ok ? keycap('E') : ''}${text}</div>`;
}
function costButton(w: World, cost: number, what: string, focused: boolean, it = '') {
  const { s } = w;
  if (s.money < cost) return button(`${won(cost)}에 ${what} · ${won(cost - s.money)} 모자라요`, false, focused, '', it);
  return button(`${won(cost)}에 ${what}`, true, focused, '', it);
}

/** Pips for a level out of its limit: bought ones filled, the next one lit (boards 51, 53). */
const tierLine = (limit: number, level: number) =>
  `<div class="tierline">${Array.from({ length: limit }, (_, i) => `<i class="${i < level ? 'done' : i === level ? 'next' : ''}"></i>`).join('')}</div>`;

/** 소금 단가 and 장화 show their effect as a before → after number and the full ladder of levels (boards 51, 52). */
function ladder(w: World, k: 'value' | 'boots', lv: number, max: boolean): string {
  const cap = UPGRADES[k].max;
  const at = (n: number) => ({ ...w.s.upgrades, [k]: n });
  // Examples start with nothing carried (board 51).
  const forty = (n: number) => won(Math.floor((40 * saltTenths(at(n))) / 10));
  const walk = (n: number) => `${(24 / walkSpeed(at(n))).toFixed(2)}초`;
  const show = k === 'value' ? forty : walk;
  const pair = max ? show(lv) : `${show(lv)} → ${show(lv + 1)}`;
  const steps = Array.from({ length: cap + 1 }, (_, n) => {
    const v = k === 'value' ? unitWon(at(n)) : `${walkSpeed(at(n)).toFixed(1)}칸`;
    return `<div class="${n === lv ? 'now' : n === lv + 1 ? 'soon' : ''}"><small>${n ? `${n}단계` : '기본'}</small><b>${v}</b></div>`;
  }).join('');
  return `<div class="showcase ${k === 'value' ? 'gold' : 'wind'}">${art(UP_ART[k])}<div><small>${k === 'value' ? '소금 40개 판매' : '평지 24칸 이동'}</small><b>${pair}</b></div></div>
    <div class="steps">${steps}</div>`;
}

function upTab(w: World, st: ShopState): string {
  const { s } = w;
  const sel = st.sel;
  const done = UPGRADE_ORDER.filter((k) => s.upgrades[k] >= UPGRADES[k].max).length;
  let strip: string;
  if (st.from === 'dock' && st.sale && (st.sale.amount || st.sale.gave)) {
    // The dock shop right after a walk in: what it paid (board 39). Otherwise the count of finished upgrades (board 51).
    const parts: string[] = [];
    if (st.sale.salt) parts.push(`소금 ${st.sale.salt}개 × ${unitWon(s.upgrades)}`);
    if (st.sale.brick) parts.push(`벽돌 ${st.sale.brick}장 × ${PRICE.brick}원`);
    if (st.sale.gave) parts.push(`벽돌 ${st.sale.gave}장 공공 납품`);
    strip = `<div class="sold"><img src="icons/coin.svg" alt=""><b>부두 판매　+${won(st.sale.amount)}</b><small>${parts.join(' · ')}</small></div>`;
  } else {
    strip = `<div class="sold"><img src="icons/gear.svg" alt=""><b>강화 완료　${done} / ${UPGRADE_ORDER.length}종</b><small>공용 · 항목별 횟수 제한</small></div>`;
  }
  const cards = UPGRADE_ORDER.map((k, i) => {
    const d = UPGRADES[k];
    const lv = s.upgrades[k];
    const max = lv >= d.max;
    const lock = upgradeLock(s.upgrades, k);
    const cost = upgradeCost(k, lv);
    const price = max ? '✓ 최대' : lock ? '잠김' : won(cost);
    const cls = [i === sel ? 'on' : '', max ? 'max' : '', lock ? 'off' : ''].join(' ');
    return `<div data-it="${k}" class="${cls}"><span class="name">${art(UP_ART[k])}<b>${d.name}</b></span>${tierLine(d.max, lv)}
      <span class="foot"><small>${lv} / ${d.max}</small><b class="price ${max || lock || s.money >= cost ? '' : 'poor'}">${price}</b></span></div>`;
  }).join('');
  const k = UPGRADE_ORDER[Math.max(0, Math.min(sel, UPGRADE_ORDER.length - 1))];
  const d = UPGRADES[k];
  const lv = s.upgrades[k];
  const max = lv >= d.max;
  const cost = upgradeCost(k, lv);
  const lock = upgradeLock(s.upgrades, k);
  const next = max ? lv : lv + 1;
  const now = upgradeStat(k, s.upgrades, lv);
  const change = max ? now : statChange(now, upgradeStat(k, s.upgrades, next));
  const pic = k === 'value' || k === 'boots' ? ladder(w, k, lv, max) : `<div class="art">${preview(w, k, next) || art(UP_ART[k], 'big')}</div>`;
  let btn: string;
  // At the limit the price gives way to a finished mark and nothing can be charged (GDD 11, board 53).
  if (max) btn = `<div class="btn capped sel" data-it="${k}" data-act="1">✓　최대 단계 도달</div>`;
  else if (lock) btn = button(`${UPGRADES[d.needs!].name} 필요`, false, true, '', k);
  else btn = costButton(w, cost, '구입', true, k);
  const money = max ? kv('남은 강화 횟수', '0회') : lock ? kv('구입 후 잔액', '-') : s.money >= cost ? kv('구입 후 잔액', won(s.money - cost)) : kv('부족 금액', won(cost - s.money));
  return `<div class="ups3"><div class="left">${strip}<div class="cards">${cards}</div></div>
    <div class="panel detail"><h3>${d.name}　${lv} / ${d.max}<span class="pill">${max ? '강화 완료' : `${d.max - lv}회 남음`}</span></h3>${pic}
    <p>${lock ? `${lock}.` : UP_DESC[k]}</p>
    <div class="rows">${kv(UPGRADE_STAT[k], change, 'go')}${money}</div>
    ${btn}</div></div>`;
}

function saleTab(w: World, st: ShopState, p: Player): string {
  const { s } = w;
  const tier = s.market.sale;
  const it = shopItems(st)[st.sel];
  const max = tier >= SALE_TIERS.length;
  const cost = max ? 0 : SALE_TIERS[tier].cost;
  const segs = SALE_TIERS.map((_, i) => `<i class="${i < tier ? 'done' : ''}"></i>`).join('');
  const per = (n: number) => `${n}초`;
  const change = tier === 0 ? `부두 진입만 → ${per(SALE_TIERS[0].period)}` : max ? per(salePeriod(tier)) : `${per(salePeriod(tier))} → ${per(SALE_TIERS[tier].period)}`;
  let btn: string;
  if (max) btn = button('직통 운송 · 최대 단계', false, it === 'buy', '', 'buy');
  else btn = costButton(w, cost, tier === 0 ? '정기 판매 시작' : '주기 단축', it === 'buy', 'buy');
  const left = `<div class="panel"><h3>정기 판매<span class="pill">${tier ? `${tier} / ${SALE_TIERS.length}단계` : '미구입'}</span></h3>
    <div class="art"><i class="bell"></i></div>
    ${kv('판매 주기', change, 'go')}<div class="segs">${segs}</div>
    <p>어디서든 내 짐의 소금을 개당 ${unitWon(s.upgrades)}에 팝니다. 부두에 들어가면 주기와 관계없이 즉시 정산합니다.</p>
    <div class="rows">${kv('구입 후 잔액', max ? '-' : s.money >= cost ? won(s.money - cost) : '-')}</div>${btn}</div>`;
  const on = tier > 0 && p.sell.on;
  const bag = p.inv.salt;
  const keep = p.sell.keep;
  const n = sellableSalt(p);
  const chips = KEEP_PRESETS.map((v) => `<span data-it="keep${v}" data-act="1" class="${keep === v ? 'on' : ''} ${it === `keep${v}` ? 'sel' : ''}">${v}개</span>`).join('');
  const custom = !KEEP_PRESETS.includes(keep);
  const typed = st.typing !== null ? `${st.typing || '0'}개_` : custom ? `${keep}개` : '직접 입력';
  const left2 = tier ? (p.sell.on ? `다음 판매까지 ${Math.max(0, Math.ceil(p.sell.left - 1e-6))}초` : '정기 판매 꺼짐') : '정기 판매 미구입';
  const right = `<div class="panel"><h3>내 판매 설정<span data-it="toggle" data-act="1" class="pill toggle ${on ? '' : 'paper'} ${it === 'toggle' ? 'sel' : ''}">${on ? '켜짐' : '꺼짐'}</span></h3>
    <div class="rows">${kv('내 짐 · 소금', `${bag} / ${capacity(w.s)}개`, 'go')}${kv('예약된 소금', '0개')}</div>
    <div class="keephead"><b>남길 소금</b><small>개인 설정</small></div>
    <div class="chips">${chips}<span data-it="keepX" data-act="1" class="${custom ? 'on' : ''} ${it === 'keepX' ? 'sel' : ''} ${st.typing !== null ? 'typing' : ''}">${typed}</span></div>${st.typing !== null ? keypad(w, st, p) : ''}
    ${st.typing !== null ? '' : `<div class="rows">${kv('판매 가능', `${bag} − 0 − ${keep} = ${n}개`, 'go')}</div>
    <div class="kv hl"><span>다음 예상액</span><b>${won(on ? saltPay(s.upgrades, n, s.market.carry).won : 0)}</b></div>
    <div class="note">${left2} · 소금벽돌, 공장 창고와 회수함은 정기 판매에서 제외됩니다.</div>`}</div>`;
  return `<div class="halves">${left}${right}</div>`;
}

function crewTab(w: World, st: ShopState): string {
  const { s } = w;
  const m = s.market;
  const it = shopItems(st)[st.sel];
  const have = m.workers.length;
  const full = have >= WORKER_MAX;
  const q = hireCost(have, st.batch);
  let btn: string;
  if (full) btn = `<div data-it="hire" data-act="1" class="btn done ${it === 'hire' ? 'sel' : ''}">${keycap('E')}고용 완료　${have} / ${WORKER_MAX}</div>`;
  else if (s.money < q.cost) btn = button(`${q.n}마리 고용 · ${won(q.cost)} · ${won(q.cost - s.money)} 모자라요`, false, it === 'hire', '', 'hire');
  else btn = button(`${q.n}마리 고용　·　${won(q.cost)}`, true, it === 'hire', '', 'hire');
  const left = `<div class="panel"><h3>소금 인형 고용<span class="pill">${have} / ${WORKER_MAX}마리</span></h3>
    <div class="art lings">${ling(1, 1, 72)}${ling(0, 0, 112)}${ling(2, 2, 72)}</div>
    <p>떨어진 소금을 먼저 줍고, 없으면 가까운 소금층을 캐서 팔아요. 고용만 하면 구역을 정하지 않아도 바로 일합니다. 유지비는 없어요.</p>
    <div class="chips two"><span data-it="n1" data-act="1" class="${st.batch === 1 ? 'on' : ''} ${it === 'n1' ? 'sel' : ''}">1마리씩</span><span data-it="n5" data-act="1" class="${st.batch === 5 ? 'on' : ''} ${it === 'n5' ? 'sel' : ''}">5마리씩</span></div>
    <div class="rows">${full ? kv('군도 고용 한도', `${WORKER_MAX}마리`, 'go') : kv('고용 후 잔액', s.money >= q.cost ? won(s.money - q.cost) : '-', 'go')}</div>${btn}</div>`;
  const roles = ROLES.map((r) => `<div data-it="${r}" class="${st.role === r ? 'on' : ''} ${it === r ? 'sel' : ''}">${ling(0, ROLE_ROW[r], 44)}<b>${ROLE_INFO[r].name}</b><b class="n">${roleCount(s, r)}마리</b><small>${ROLE_INFO[r].desc}</small></div>`).join('');
  const other = st.role === 'idle' ? '혼합' : '대기';
  const area = m.area ? `구역 다시 지정　·　지금 ${m.area.w} × ${m.area.h}칸` : `구역 지정 (선택)　·　최대 ${AREA_MAX} × ${AREA_MAX}칸`;
  const mode = m.area ? (m.dry ? '지정 구역을 다 캤어요 · 구역 밖은 파지 않아요' : '지정 작업 · 구역 안만 채취해요') : '자동 탐색 · 가까운 소금층부터 채취해요';
  const right = `<div class="panel"><h3>역할 배정<small class="free">역할 변경 무료</small></h3>
    <div class="roles">${roles}</div>
    <div class="shift"><span data-it="minus" data-act="1" class="${it === 'minus' ? 'sel' : ''}">− 1</span><small>${ROLE_INFO[st.role].name} ↔ ${other}</small><span data-it="plus" data-act="1" class="${it === 'plus' ? 'sel' : ''}">+ 1</span></div>
    <div class="kv"><span>작업 방식</span><b>${mode}</b></div>
    <div class="btn go ${it === 'area' ? 'sel' : ''}" data-it="area" data-act="1">${keycap('E')}<img src="icons/chart.svg" alt="">${area}</div>
    <div class="btn ${m.area ? 'go' : 'off'} ${it === 'auto' ? 'sel' : ''}" data-it="auto" data-act="1">${m.area ? keycap('E') : ''}자동으로 전환${m.area ? '' : ' · 이미 자동 탐색 중'}</div></div>`;
  return `<div class="halves">${left}${right}</div>`;
}

/** The line under a rake's name: what it does at the player's current speed, and how far the next trigger is (GDD 38). */
function modNote(w: World, p: Player, line: ModLine): string {
  const { s } = w;
  const r = p.rake;
  const u = s.upgrades;
  const edge = s.post.gear.includes('edge') ? 0.1 : 0;
  const rate = (extra: number, surge = 1) => (1 / hitInterval(u, edge + extra, surge)).toFixed(2).replace(/0$/, '');
  const tier = s.market.mods[line];
  switch (line) {
    case 'rush': return `속도 ${u.speed}단계 기준 · 초당 ${rate(0)}회 → 10중첩 ${rate(0.5)}회 · 물살 발동 시 ${rate(0.5, 1.5)}회`;
    case 'crush': return `경도 3 칸 · 속도 ${u.speed}단계 기준 ${(3 * HIT_TIME / (1 + 0.2 * u.speed + edge)).toFixed(1)}초 → ${(2 * HIT_TIME / (1 + 0.2 * u.speed + edge)).toFixed(1)}초${tier >= 2 ? ` · 축력까지 ${3 - (r.count.crush % 3)}회` : ''}`;
    case 'prism': {
      const base = yieldPerTile(u);
      return `기본 칸당 ${base}개 · 20칸이면 ${base * 20} → ${base * 20 + 4 + 2 * base}개 · 다음 정제까지 ${5 - (r.count.prism % 5)}칸`;
    }
    case 'echo': return `반경 2칸 · V 한 칸 모드에서는 비활성화 · 다음 메아리까지 ${(tier >= 3 ? 2 : 4) - (r.count.echo % (tier >= 3 ? 2 : 4))}회`;
  }
}

function modTab(w: World, st: ShopState, p: Player): string {
  const { s } = w;
  const it = shopItems(st)[st.sel];
  const lines = MOD_LINES.map((l) => `<div data-it="${l}" class="${st.line === l ? 'on' : ''} ${it === l ? 'sel' : ''}">${art(`rake-${l}`)}<span><b>${MODS[l].name}　${s.market.mods[l]} / 3${p.mod === l ? '<em>장착</em>' : ''}</b><small>${MODS[l].sub}</small></span></div>`).join('');
  const line = st.line;
  const def = MODS[line];
  const tier = s.market.mods[line];
  const tiers = def.tiers.map(([name, text], i) => {
    const owned = i < tier;
    const next = i === tier;
    return `<div class="${owned ? 'own' : next ? 'next' : ''}"><i>0${i + 1}</i><span><b>${name}</b><small>${text}</small></span><b class="price">${owned ? '보유' : won(MOD_COST[i])}</b></div>`;
  }).join('');
  const worn = p.mod === line;
  const equip = `<div data-it="equip" data-act="1" class="btn ${tier && !worn ? 'go' : 'off'} ${it === 'equip' ? 'sel' : ''} free">${worn ? '장착 중' : '무료 장착'}</div>`;
  let buy: string;
  if (tier >= MOD_COST.length) buy = button(`${def.final} · 최종 형태 완성`, false, it === 'buy', '', 'buy');
  else {
    const cost = MOD_COST[tier];
    buy = s.money < cost ? button(`${won(cost)}에 개조 · ${won(cost - s.money)} 모자라요`, false, it === 'buy', '', 'buy') : button(`${won(cost)}에 개조 · 잔액 ${won(s.money - cost)}`, true, it === 'buy', '', 'buy');
  }
  return `<div class="mods"><div class="lines">${lines}</div>
    <div class="panel"><div class="hero ${MOD_TONE[line]}">${art(`rake-${line}`)}<span><b>${def.final}<em>최종 형태</em></b><small>${def.pitch}</small><u>${modNote(w, p, line)}</u></span></div>
    <div class="tiers">${tiers}</div><div class="buy">${equip}${buy}</div></div></div>`;
}

const TAB_ICON: Record<ShopTab, string> = {
  up: '<img src="icons/gear.svg" alt="">', sale: '<img src="icons/coin.svg" alt="">', crew: ling(0, 0, 30), mod: '<img src="icons/rake.svg" alt="">',
};

export function renderShop(w: World, st: ShopState, p: Player) {
  const field = st.from === 'field';
  const tabs = SHOP_TABS.map((t) => `<span data-tab="${t}" class="${t === st.tab ? 'on' : ''}">${TAB_ICON[t]}${TAB_NAME[t]}</span>`).join('');
  let body = '';
  if (st.tab === 'up') body = upTab(w, st);
  if (st.tab === 'sale') body = saleTab(w, st, p);
  if (st.tab === 'crew') body = crewTab(w, st);
  if (st.tab === 'mod') body = modTab(w, st, p);
  set('modal', `<h2><img src="icons/anchor.svg" alt="">흰부두 ${field ? '현장 상점' : '장비 상점'}<span class="tag">${field ? 'U 현장 구매' : '부두'}</span>
    <span class="fund"><img src="icons/coin.svg" alt="">보유 자금 <b>${won(w.s.money)}</b></span><span class="x" data-x="1" title="닫기">✕</span></h2>
    <div class="stabs">${tabs}</div>${body}`);
}
