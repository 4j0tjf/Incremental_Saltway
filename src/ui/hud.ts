import {
  BUILD, BUILD_ORDER, FLOW_INTERVAL, GOAL_BRICKS, GOAL_REMOVE, GOALS, INTAKE_CAP, PRESS_OUT_CAP, UPGRADE_ORDER, UPGRADES, upgradeCost,
  absorbRadius, reachOf, scrapeWidth, UPGRADE_STAT, upgradeLock, upgradeStat, type BuildKind, type UpgradeKey,
} from '../sim/data';
import { DX, DY, type Building, type World } from '../sim/types';
import { buildingAt, capacity, diagnose, goalStep, intakeRate, invTotal, josa, priceOf, traceSegment, utilization } from '../sim/world';
import type { BuildCursor } from '../render/renderer';
import { CHART } from '../render/minimap';

export const $ = (id: string) => document.getElementById(id)!;
export const won = (n: number) => `${Math.floor(n).toLocaleString('ko-KR')}원`;
const num = (n: number) => Math.floor(n).toLocaleString('ko-KR');
export const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cache = new Map<string, string>();
export function set(id: string, html: string, prop: 'innerHTML' | 'textContent' = 'innerHTML') {
  if (cache.get(id) === html) return;
  cache.set(id, html);
  $(id)[prop] = html;
}
export const icon = (name: string, size = 28) => `<img src="icons/${name}.svg" alt="" width="${size}" height="${size}">`;
export const keycap = (k: string) => `<span class="key">${k}</span>`;

export type Mode = 'login' | 'play' | 'build' | 'factory' | 'dock' | 'pause' | 'guide' | 'chart' | 'complete' | 'notebook' | 'isles' | 'rebuild' | 'gear';

const ICON: Record<string, string> = { intake: 'pump', wheel: 'gear', press: 'press', buoy: 'buoy', shipper: 'dock', dock: 'anchor' };
const DIR_NAME = ['↑ 북쪽', '→ 동쪽', '↓ 남쪽', '← 서쪽'];

export function factoryStatus(w: World): { cls: string; text: string } {
  const { s } = w;
  const machines = s.buildings.filter((b) => b.kind !== 'dock' && b.kind !== 'buoy');
  if (!machines.length) return { cls: 'idle', text: '공장 없음' };
  const problem = diagnose(w);
  if (problem) return { cls: 'stop', text: problem.notice.title };
  if (machines.some((b) => (b.kind === 'press' || b.kind === 'shipper') && b.status === 'ok')) return { cls: 'ok', text: '공장 가동 중' };
  return { cls: 'idle', text: '공장 대기' };
}

export const bar = (v: number, max: number, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, (100 * v) / max)).toFixed(1)}%"></i></div>`;

function goalHtml(w: World): string {
  const { s } = w;
  const g = s.goal;
  const head = (t: string) => `<h3>${icon('flag', 26)}${t}</h3>`;
  const money = (target: number, hint: string) =>
    `${head(GOALS[g])}<div class="line"><span>${icon('coin', 20)} 목표 금액</span><b>${num(s.money)} / ${won(target)}</b></div>${bar(s.money, target)}<div class="hint">${hint}</div>`;
  switch (g) {
    case 0:
    case 1: return firstGoals(w, head(GOALS[g]));
    case 2: return money(priceOf(w, 'intake'), '푸른 균열 끝의 염천까지 물길을 내고 B로 취수기를 놓는다.');
    case 3: return money(priceOf(w, 'wheel'), '물가 2칸 이상에 붙여 놓는다. 압축기와 선적대에 전력이 필요하다.');
    case 4: return money(priceOf(w, 'press'), '물길 옆 땅에 놓는다. 소금 2개로 벽돌 1장을 만든다.');
    case 5: return `${head(GOALS[g])}<div class="hint">취수기 옆 물길에 부표를 놓고 R로 방향을 맞춘다. 부표 줄의 끝이 압축기에 닿으면 소금이 흘러간다.</div>`;
    case 6: return money(priceOf(w, 'shipper'), '압축기 옆에 부표를 하나 더 놓아 벽돌을 선적대로 보낸다.');
    case 7: return `${head(GOALS[g])}<div class="line"><span>${icon('salt', 20)} 소금층 제거</span><b>${num(Math.min(s.stats.removed, GOAL_REMOVE))} / ${num(GOAL_REMOVE)}</b></div>${bar(s.stats.removed, GOAL_REMOVE, 'green')}<div class="line"><span>${icon('brick', 20)} 벽돌 납품</span><b>${s.stats.delivered} / ${GOAL_BRICKS}</b></div>${bar(s.stats.delivered, GOAL_BRICKS)}`;
    default: return `${head('흰부두 개척 완료')}<div class="hint">갈대만 항로가 열렸다. 프로토타입은 여기까지다. 공장은 계속 돌아간다.</div>`;
  }
}

/** Goals 1 and 2 in three steps: collect, sell at the dock, buy (GDD 8, 22). Placeholder until the #6 mockup. */
function firstGoals(w: World, head: string): string {
  const st = goalStep(w, w.s.players[0]);
  if (!st) return head;
  const steps = ['모으기', '판매', '구입'];
  const at = ['collect', 'sell', 'buy'].indexOf(st.stage);
  const chips = `<div class="steps">${steps.map((t, i) => `<i class="${i < at ? 'done' : i === at ? 'on' : ''}">${i + 1} ${t}</i>`).join('')}</div>`;
  const name = `${UPGRADES[st.key].name} ${w.s.upgrades[st.key] + 1}단계`;
  switch (st.stage) {
    case 'collect': return `${head}${chips}<div class="line"><span>${icon('salt', 20)} 소금 ${st.need}개 모으기</span><b>${st.have} / ${st.need}</b></div>${bar(st.have, st.need, 'green')}<div class="hint">부두 옆 무른 소금층을 F로 길게 긁는다. 다 모으면 ${name} · ${won(st.cost)}.</div>`;
    case 'sell': return `${head}${chips}<div class="line"><span>${icon('anchor', 20)} 부두에서 E로 판매</span><b>예상 ${won(st.have)}</b></div><div class="hint">부두에 다가가 E를 누르면 짐을 한 번에 판다.</div>`;
    case 'buy': return `${head}${chips}<div class="line"><span>${icon('coin', 20)} ${name}</span><b>${won(st.cost)}</b></div><div class="hint">부두에서 E로 상점을 열고 ${name}을 고른다.</div>`;
  }
}

export function updateHud(w: World, incomePerMin: number) {
  const { s } = w;
  const p = s.players[0];
  const st = factoryStatus(w);
  set('status', st.text, 'textContent');
  const el = $('status');
  if (!el.classList.contains(st.cls)) el.className = `frame ${st.cls}`;
  set('money', won(s.money), 'textContent');
  set('bag', `${invTotal(p.inv)} / ${capacity(s)}`, 'textContent');
  const rate = s.stats.removedTimes.length;
  set('rate', `분당 소금층 ${rate}칸${incomePerMin > 0 ? ` · 분당 +${won(incomePerMin)}` : ''}`, 'textContent');
  const rec = s.recovery.salt + s.recovery.brick;
  set('carry', `소금 ${p.inv.salt} · 벽돌 ${p.inv.brick}${rec ? ` · 회수함 ${rec}` : ''}`, 'textContent');
  set('goal', goalHtml(w));
}

/** Key, label, optional icon. The bar shows only what the current task can use (GDD 9). */
const KEYS: Record<Mode, [string, string, string?][]> = {
  login: [],
  play: [['WASD', '이동'], ['F', '긁기', 'rake'], ['V', '폭'], ['E', '상호작용'], ['B', '건설', 'hammer'], ['Q', '공장', 'factory'], ['Tab', '해도', 'chart'], ['Space', '정지']],
  build: [['1~5', '설비'], ['WASD', '이동'], ['R', '회전'], ['E', '설치'], ['X', '철거'], ['Esc', '취소']],
  factory: [['← →', '설비 선택'], ['E', '위치 표시'], ['Esc', '닫기']],
  dock: [['방향키', '선택'], ['E', '구입'], ['Esc', '닫기']],
  pause: [['↑↓', '선택'], ['E', '확인'], ['Space', '계속하기']],
  guide: [['Esc', '돌아가기']],
  chart: [['Tab', '해도 닫기'], ['Esc', '돌아가기']],
  complete: [['Esc', '흰부두에 머물기']],
  notebook: [['↑↓', '편지 선택'], ['E', '추적'], ['Esc', '닫기']],
  isles: [['방향키', '섬 선택'], ['E', '출항'], ['Tab', '본항 해도'], ['Esc', '닫기']],
  rebuild: [['E', '장비 보기'], ['Esc', '돌아가기']],
  gear: [['방향키', '장비 선택'], ['E', '장착'], ['Esc', '닫기']],
};
/** On 물때섬 there is nothing to scrape or build: move, work the gates, read, sail (board 30). */
const ISLE_KEYS: [string, string, string?][] = [['WASD', '이동'], ['E', '수문 조작'], ['J', '우편 수첩'], ['Tab', '해도', 'chart'], ['Space', '정지']];

export interface KeyContext {
  /** The notebook is open: J joins the bar (GDD 33). */
  notebook: boolean;
  /** The player is on 물때섬. */
  isle: boolean;
  /** The 물때섬 route is open: Tab in the chart goes on to the side islands. */
  route: boolean;
}

/** In play the bar is paper; over a window it turns dark like the boards' key guide (boards 11, 12, 18). */
/** `width` is the V label ("넓게 3칸" / "한 칸"), or null before the range upgrade, when V does nothing. */
export function renderKeys(mode: Mode, scraping: boolean, width: string | null, c: KeyContext) {
  const keys = $('keys');
  const dark = mode !== 'play' && mode !== 'build';
  if (keys.classList.contains('dark') !== dark) keys.classList.toggle('dark', dark);
  let base = KEYS[mode];
  if (mode === 'play' && c.isle) base = ISLE_KEYS;
  else if (mode === 'play' && c.notebook) base = [...base.slice(0, 4), ['J', '수첩'], ...base.slice(4)];
  if (mode === 'chart' && c.route) base = [['Tab', '곁섬 해도'], ['Esc', '닫기']];
  if (mode === 'isles' && c.isle) base = [['방향키', '섬 선택'], ['E', '흰부두로 귀항'], ['Tab', '본항 해도'], ['Esc', '닫기']];
  const list = base.filter(([k]) => k !== 'V' || width).map(([k, t, ic]): [string, string, string?] => (k === 'V' ? [k, width!, ic] : [k, t, ic]));
  set('keys', list.map(([k, t, ic]) => `<span class="${k === 'F' && scraping ? 'on' : ''}">${keycap(k)}${ic ? `<img src="icons/${ic}.svg" alt="">` : ''}${t}</span>`).join(''));
}

// ── notices (board 20) ──

export type NoticeKind = 'info' | 'ok' | 'warn';
interface Notice {
  kind: NoticeKind;
  title: string;
  text: string;
  icon: string;
  key?: string;
  until: number;
  el: HTMLElement;
}
const notices: Notice[] = [];
const RANK: Record<NoticeKind, number> = { warn: 0, ok: 1, info: 2 };
const NOTICE_ICON: Record<NoticeKind, string> = { info: 'wave', ok: 'flag', warn: 'blocked' };

/**
 * A banner at the top: information, success or warning, told apart by colour, icon and words.
 * Warnings come first, then goals, then information; the same banner again only renews its time.
 */
export function notice(kind: NoticeKind, title: string, text = '', opts: { icon?: string; key?: string; ms?: number } = {}) {
  const now = performance.now();
  const ms = opts.ms ?? (kind === 'warn' ? 5000 : 3200);
  const same = notices.find((n) => n.kind === kind && n.title === title && n.text === text);
  if (same) {
    same.until = now + ms;
    return;
  }
  const el = document.createElement('div');
  el.className = `notice ${kind}`;
  const ic = opts.icon ?? NOTICE_ICON[kind];
  const src = ic === 'blocked' ? 'art/blocked.svg' : ic.includes('/') ? ic : `icons/${ic}.svg`;
  el.innerHTML = `<img src="${src}" alt=""><b>${esc(title)}</b><span>${esc(text)}</span>${opts.key ? keycap(opts.key) : ''}`;
  notices.push({ kind, title, text, icon: ic, key: opts.key, until: now + ms, el });
  layoutNotices();
}

/** Drop finished banners and keep at most three, most important first. */
export function tickNotices() {
  const now = performance.now();
  let changed = false;
  for (let i = notices.length - 1; i >= 0; i--) {
    if (notices[i].until < now) {
      notices[i].el.remove();
      notices.splice(i, 1);
      changed = true;
    }
  }
  if (changed) layoutNotices();
}

function layoutNotices() {
  notices.sort((a, b) => RANK[a.kind] - RANK[b.kind]);
  while (notices.length > 3) notices.pop()!.el.remove();
  const box = $('toast');
  notices.forEach((n, i) => {
    if (box.children[i] !== n.el) box.insertBefore(n.el, box.children[i] ?? null);
  });
}

export function clearNotices() {
  for (const n of notices) n.el.remove();
  notices.length = 0;
}

export function show(id: 'sheet' | 'modal' | 'goal' | 'side', on: boolean) {
  $(id).classList.toggle('hidden', !on);
}

// ── build sheet (boards 13–17) ──

const SIDE = ['위쪽', '오른쪽', '아래쪽', '왼쪽'];

/** What a buoy at the cursor would carry: output of a machine it sits beside, if any. */
function cargoAt(w: World, c: BuildCursor): string {
  for (let d = 0; d < 4; d++) {
    const b = buildingAt(w, c.x + DX[d], c.y + DY[d]);
    if (!b || (b.kind !== 'intake' && b.kind !== 'press')) continue;
    // A buoy pointing back into the machine is not its outlet.
    if (buildingAt(w, c.x + DX[c.dir], c.y + DY[c.dir])?.id === b.id) continue;
    return b.kind === 'intake' ? '소금' : '소금벽돌';
  }
  return '화물';
}

/** Board 04 and 16: where the cargo will go, in one sentence. */
function buoyNote(w: World, c: BuildCursor): { text: string; warn: boolean } {
  const seg = traceSegment(w, c.x, c.y, c.dir, -1);
  const t = seg.target ? w.d.byId.get(seg.target.id) : undefined;
  const cargo = josa(cargoAt(w, c), '이', '가');
  if (!t) return { text: `${josa(SIDE[c.dir], '으로', '로')} 보내면 끝에 받을 설비가 없어요. 화물이 멈추니 R로 방향을 바꾸세요.`, warn: true };
  if (t.kind === 'buoy') return { text: `${josa(SIDE[c.dir], '으로', '로')} 화물을 보냅니다. ${cargo} 다음 부표로 이어집니다.`, warn: false };
  const name = t.kind === 'dock' ? '부두' : BUILD[t.kind as BuildKind].name;
  return { text: `${josa(SIDE[c.dir], '으로', '로')} 화물을 보냅니다. ${cargo} ${josa(name, '으로', '로')} 이동합니다.`, warn: false };
}

/** The line each board gives once the building fits (boards 13–17). */
const FITS: Record<BuildKind, string> = {
  intake: '염천이 밑면 안에 있어요. 소금이 2초마다 1개씩 쌓입니다.',
  wheel: '물가 두 칸이 닿아 있어요. 연결된 공장에 전력을 공급합니다.',
  press: '소금 2개를 4초 동안 눌러 소금벽돌 1장을 만듭니다.',
  buoy: '직선으로 최대 8칸까지 연결됩니다.',
  shipper: '들어온 벽돌은 공공 납품을 우선하고, 남는 수량을 판매합니다.',
};

/** The figure in the sheet: the machine's own sprite, or the buoy facing the camera. */
function figure(kind: BuildKind): string {
  if (kind === 'buoy') return `<i class="sprite buoy"></i>`;
  const sheet = { intake: 'unit-pump', wheel: 'unit-wheel', press: 'unit-press', shipper: 'unit-dock' }[kind];
  return `<img class="sprite" src="art/${sheet}.svg" alt="">`;
}

export function renderSheet(w: World, c: BuildCursor, cost: number) {
  const def = BUILD[c.kind];
  const tabs = BUILD_ORDER.map((k, i) => `<span class="${k === c.kind ? 'on' : ''}" title="${BUILD[k].name}">${icon(ICON[k], 30)}<small>${i + 1}</small></span>`).join('');
  const rows: [string, string][] = [['밑면', `${def.w} × ${def.h}칸`]];
  if (c.kind === 'intake') rows.push(['저장 한도', `${INTAKE_CAP}개`]);
  if (c.kind === 'buoy') rows.push(['운송 용량', `초당 ${1 / FLOW_INTERVAL}개`]);
  if (def.power > 0) rows.push(['사용 전력', `${def.power} kW`]);
  if (def.power < 0) rows.push(['공급 전력', `${-def.power} kW`]);
  let note = { text: c.ok ? FITS[c.kind] : c.reason, warn: !c.ok };
  if (c.kind === 'buoy') {
    rows.push(['배치 방향', DIR_NAME[c.dir]]);
    if (c.ok) {
      const b = buoyNote(w, c);
      note = { text: b.warn ? b.text : `${b.text} ${FITS.buoy}`, warn: b.warn };
    }
  }
  const after = w.s.money - cost;
  const body = rows.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');
  set('sheet', `<h2>${icon('hammer')}${def.name}<span class="pill ${c.ok ? '' : 'red'}">${c.ok ? '설치 가능' : '설치 불가'}</span></h2>
    <div class="tabs">${tabs}</div>
    <div class="figure"><i class="dash"></i>${figure(c.kind)}<i class="dash"></i></div>
    ${body}
    <div class="kv"><span>${icon('coin', 22)} 건설 비용</span><b>${won(cost)}</b></div>
    <div class="kv"><span>설치 후 잔액</span><b>${after >= 0 ? won(after) : '-'}</b></div>
    <div class="note ${note.warn ? 'err' : ''}">${note.text}</div>
    <div class="btn go ${c.ok ? '' : 'off'}">${keycap('E')}설치 확정</div>`);
}

// ── factory window (boards 05, 06) ──

/** The production line shown in the factory window, in order. */
export const LINE: BuildKind[] = ['intake', 'press', 'shipper'];

function cardLine(w: World, kind: BuildKind, list: Building[]): { text: string; cls: string } {
  const { s } = w;
  const n = list.length;
  if (!n) return { text: '아직 없음 · B로 건설', cls: 'dim' };
  const sum = (f: (b: Building) => number) => list.reduce((a, b) => a + f(b), 0);
  if (kind === 'intake') {
    if (list.some((b) => b.status === 'full' || b.status === 'blocked')) return { text: `저장 ${sum((b) => b.out.salt)} / ${INTAKE_CAP * n}개`, cls: 'stop' };
    return { text: `소금 ${30 * n}개 / 분`, cls: 'ok' };
  }
  if (kind === 'press') {
    if (list.some((b) => b.status === 'power')) return { text: '전력 부족', cls: 'stop' };
    if (list.every((b) => b.status === 'input')) return { text: '○ 투입 부족', cls: 'stop' };
    if (list.some((b) => b.status === 'full' || b.status === 'blocked')) return { text: `벽돌 ${sum((b) => b.out.brick)} / ${PRESS_OUT_CAP * n}장`, cls: 'stop' };
    return { text: `벽돌 ${15 * n}장 / 분`, cls: 'ok' };
  }
  if (list.every((b) => b.status === 'idle')) return { text: '벽돌 대기', cls: '' };
  if (list.some((b) => b.status === 'power')) return { text: '전력 부족', cls: 'stop' };
  return { text: s.stats.delivered < GOAL_BRICKS ? '납품 우선' : '판매 중', cls: 'ok' };
}

export function renderFactory(w: World, sel: number) {
  const { s } = w;
  const any = s.buildings.some((b) => b.kind !== 'dock' && b.kind !== 'buoy');
  if (!any) {
    set('modal', `<h2>${icon('factory')}흰부두 공장</h2><div class="note">아직 설비가 없어요. B로 건설을 열어 취수기부터 놓으세요.</div>`);
    return;
  }
  const problem = diagnose(w);
  const fs = factoryStatus(w);
  const i = Math.max(0, Math.min(sel, LINE.length - 1));
  const kind = LINE[i];
  const of = (k: BuildKind) => s.buildings.filter((b) => b.kind === k);
  const cards = LINE.map((k, j) => {
    const list = of(k);
    const st = cardLine(w, k, list);
    const name = BUILD[k].name + (list.length > 1 ? ` ${list.length}대` : '');
    const card = `<div class="${j === i ? 'on' : ''} ${list.length ? '' : 'none'}">${icon(ICON[k], 48)}<b>${name}</b><div class="st ${st.cls}">${st.text}</div></div>`;
    if (j === LINE.length - 1) return card;
    // Between two stages: an arrow, or × where the cargo stops (board 06).
    const cut = problem?.link === j;
    return `${card}<span class="link ${cut ? 'cut' : ''}">${cut ? '×' : '→'}</span>`;
  }).join('');
  const sel1 = of(kind);
  const util = sel1.length ? Math.round((100 * sel1.reduce((a, b) => a + utilization(w, b), 0)) / sel1.length) : 0;
  const name = BUILD[kind].name;
  const utilRow = `<div class="kv util"><span>${icon('clock', 22)} ${name} · 최근 60초 가동률</span><b>${sel1.length ? `${util}%` : '-'}</b></div>`;
  let note = `<div class="note">${BUILD[kind].desc}</div>`;
  let rows = `<div class="kv"><span>${icon('bolt', 22)} 사용 전력</span><b>${s.power.demand} / ${s.power.supply} kW</b></div>${bar(s.power.demand, Math.max(1, s.power.supply), 'green')}
    <div class="kv" style="margin-top:8px"><span>${icon('brick', 22)} 공공 납품 벽돌</span><b>${s.stats.delivered} / ${GOAL_BRICKS}장</b></div>${bar(s.stats.delivered, GOAL_BRICKS)}`;
  let btn = `${name} 위치 표시`;
  if (problem) {
    const ic = problem.title.startsWith('전력') ? 'bolt' : 'buoy';
    note = `<div class="note err warn">${icon(ic, 30)}<div><b>${problem.title}</b><br>${problem.text}</div></div>`;
    // The two numbers that say whether the cut link is moving again.
    const to = problem.link === 1 ? of('shipper') : of('press');
    const toName = BUILD[problem.link === 1 ? 'shipper' : 'press'].name;
    const held = problem.link === 1 ? to.reduce((a, b) => a + b.inp.salt + b.inp.brick, 0) : to.reduce((a, b) => a + b.inp.salt, 0);
    const cap = problem.link === 1 ? 20 * to.length : 12 * to.length;
    const rate = to.reduce((a, b) => a + intakeRate(w, b), 0);
    if (problem.link !== null) {
      rows = `<div class="kv"><span>${icon(problem.link === 1 ? 'brick' : 'salt', 22)} ${toName} ${problem.link === 1 ? '적재' : '원료'}</span><b>${held} / ${cap}개</b></div>
        <div class="kv"><span>${icon('wave', 22)} 수로 유량</span><b>초당 ${rate.toFixed(rate % 1 ? 1 : 0)}개 / 최대 ${1 / FLOW_INTERVAL}개</b></div>`;
    }
    const marked = w.d.byId.get(problem.mark);
    btn = marked?.kind === 'buoy' ? '멈춘 부표 위치 표시' : `${marked && marked.kind !== 'dock' ? BUILD[marked.kind as BuildKind].name : name} 위치 표시`;
  }
  set('modal', `<h2>${icon('factory')}${problem ? '생산 라인 점검' : '흰부두 자동화 공장'}<span class="pill ${fs.cls === 'ok' ? '' : fs.cls === 'stop' ? 'red' : 'paper'}">${fs.text === '공장 가동 중' ? '가동 중' : fs.text}</span></h2>
    <div class="stages line">${cards}</div>
    ${utilRow}
    ${note}
    ${rows}
    <div class="btn go" style="margin-top:14px">${keycap('E')}${btn}</div>`);
}

// ── wharf (board 11) ──

export interface DockSale {
  amount: number;
  salt: number;
  brick: number;
  /** Bricks handed in for the public delivery before the rest was sold. */
  gave: number;
}

// Icons as on board 37; the salt-crystal sprite stands for sorting.
const UP_ICON: Record<UpgradeKey, string> = {
  speed: 'icons/clock.svg', range: 'icons/rake.svg', belt: 'icons/box.svg', blade: 'icons/salt.svg',
  boots: 'icons/wave.svg', magnet: 'icons/gear.svg', pole: 'icons/rake.svg', sort: 'art/crystals.svg',
};
const UP_HINT: Record<UpgradeKey, string> = {
  speed: '같은 시간에 더 많이 긁어요.',
  range: 'V로 한 칸씩 팔 수도 있어요.',
  belt: '한 번 왕복에 더 많이 날라요.',
  blade: '두 칸마다 소금 1개를 더 얻어요.',
  boots: '부두와 작업지를 더 빨리 오가요.',
  magnet: '멀리서 부서진 소금도 바로 가방에 들어와요.',
  pole: '앞쪽의 가장 가까운 소금 칸까지 닿아요. 건물 너머는 닿지 않아요.',
  sort: '직접 깬 칸마다 소금 1개를 더 얻어요.',
};

/** "1칸" → "3칸" reads "1 → 3칸", "초당 4칸" → "초당 4.4칸" reads "초당 4 → 4.4칸" (board 37). */
export function statChange(now: string, after: string): string {
  const re = /^(.*?)(\d+(?:\.\d+)?)(.*)$/;
  const a = re.exec(now);
  const b = re.exec(after);
  if (!a || !b || a[1] !== b[1] || a[3] !== b[3]) return `${now} → ${after}`;
  return `${a[1]}${a[2]} → ${b[2]}${a[3]}`;
}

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

export function renderDock(w: World, sel: number, sale: DockSale) {
  const { s } = w;
  // Header: what the trip sold, then the money (board 37 "판매 후 잔액").
  const sold: string[] = [];
  if (sale.salt) sold.push(`소금 ${sale.salt}개`);
  if (sale.brick) sold.push(`소금벽돌 ${sale.brick}장`);
  const parts: string[] = [];
  if (sold.length) parts.push(`${sold.join(' · ')} 판매 +${won(sale.amount)}`);
  if (sale.gave) parts.push(`벽돌 ${sale.gave}장 공공 납품`);
  const head = parts.length ? `${parts.join(' · ')}　판매 후 잔액 ${won(s.money)}` : `보유 자금 ${won(s.money)}`;
  const cards = UPGRADE_ORDER.map((k, i) => {
    const d = UPGRADES[k];
    const lv = s.upgrades[k];
    const max = lv >= d.max;
    const lock = upgradeLock(s.upgrades, k);
    const cost = upgradeCost(k, lv);
    const sub = lock ? `${UPGRADES[d.needs!].name} 필요` : `${lv} / ${d.max}`;
    const price = max ? '최대' : won(cost);
    return `<div class="${i === sel ? 'on' : ''} ${max ? 'max' : ''} ${lock ? 'off' : ''}"><img src="${UP_ICON[k]}" alt=""><span><b>${d.name}</b><small>${sub}</small></span><b class="price ${max || lock ? '' : s.money < cost ? 'poor' : ''}">${price}</b></div>`;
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
  const pic = preview(w, k, next) || `<div class="big">${change}</div>`;
  const detail = `<div class="detail"><h3>${d.name}　${max ? '최대 단계' : `${next}단계`}</h3><div class="pic">${pic}</div>
    <div class="stat"><img src="${UP_ICON[k]}" alt="">${UPGRADE_STAT[k]}<b>${change}</b></div><p>${lock ? `${lock}.` : UP_HINT[k]}</p></div>`;
  let btn: string;
  if (max) btn = `<div class="btn go off">${d.name} · 최대 단계</div>`;
  else if (lock) btn = `<div class="btn go off">${d.name} · ${lock}</div>`;
  else if (s.money < cost) btn = `<div class="btn go off">${won(cost)}에 구입 · ${won(cost - s.money)} 모자라요</div>`;
  else btn = `<div class="btn go">${keycap('E')}${won(cost)}에 구입 · 잔액 ${won(s.money - cost)}</div>`;
  set('modal', `<h2>${icon('anchor')}흰부두 장비 상점<span class="note">${head}</span></h2>
    <div class="shop"><div class="cards">${cards}</div>${detail}</div>
    ${btn}`);
}

// ── sea chart (board 12) ──

export interface CrewRow {
  name: string;
  where: string;
}

export function renderChart(w: World, crew: CrewRow[], solo: boolean) {
  const legend: [string, string][] = [
    [CHART.salt, '소금층'], [CHART.flat, '개척한 평지'], [CHART.sand, '섬과 모래길'], [CHART.canal, '연결된 수로'], [CHART.sea, '바다'],
  ];
  const removed = num(w.s.stats.removed);
  set('modal', `<h2>${icon('chart')}흰부두 해도<span class="pill">${solo ? '혼자 하기' : `원정대 ${crew.length} / 4`}</span></h2>
    <div class="chartbody">
      <canvas id="minimap" width="896" height="560"></canvas>
      <div class="maplist">
        <h3>흰부두 · ${w.s.w} × ${w.s.h}칸</h3>
        ${legend.map(([c, t]) => `<div><i style="background:${c}"></i>${t}</div>`).join('')}
        <div>${icon('flag', 24)}갈대만 수문</div>
        <div>${icon('factory', 24)}가동 설비</div>
        <hr>
        ${crew.map((c, i) => `<b><img src="art/player-${i + 1}.svg" alt="" class="hat"><span class="num n${i + 1}">${i + 1}</span>${esc(c.name)}<u>${c.where}</u></b>`).join('')}
        <p class="mapnote">걷어 낸 소금층 ${removed}칸</p>
      </div>
    </div>`);
}

// ── pause (board 18) ──

export interface PauseRow {
  id: 'resume' | 'guide' | 'sound' | 'keys' | 'quit';
  title: string;
  sub: string;
  right: string;
  icon: string;
  off?: boolean;
}

export function renderPause(rows: PauseRow[], sel: number, solo: boolean) {
  set('modal', `<h2>${icon('gear')}일시정지<span class="tag">${solo ? '혼자 하기' : '협동'}</span></h2>
    <div class="ups menu">${rows.map((r, i) => `<div class="${i === sel ? 'on' : ''} ${r.off ? 'off' : ''}">${icon(r.icon, 34)}<span><b>${r.title}</b><small>${r.sub}</small></span><span class="right">${r.right}</span></div>`).join('')}</div>`);
}

const GUIDE: [string, string][] = [
  ['WASD · 방향키', '이동'], ['F (길게)', '앞 소금층 긁기 · 떼도 진행 유지'], ['V', '한 칸 · 넓게 긁기 전환'], ['E', '상호작용 · 부두에서 하역'], ['J', '우편 수첩 · 편지 추적'], ['B', '건설 열기'],
  ['1~5', '건설할 설비 고르기'], ['R', '부표 방향 돌리기'], ['X', '건설 중 철거'], ['Q', '공장 점검'],
  ['Tab', '해도'], ['Space', '일시정지'], ['M', '소리 켜기 · 끄기'], ['Esc', '창 닫기'],
];

export function renderGuide() {
  set('modal', `<h2>${icon('chart')}키 안내<span class="tag">기본 키 배치</span></h2>
    <div class="guidelist">${GUIDE.map(([k, t]) => `<div>${keycap(k)}<span>${t}</span></div>`).join('')}</div>`);
}

// ── district complete (board 19) ──

export function renderComplete(w: World, crew: number) {
  const { s } = w;
  const hats = Array.from({ length: crew }, (_, i) => `<img src="art/player-${i + 1}.svg" alt="">`);
  hats.splice(Math.ceil(crew / 2), 0, `<img class="flag" src="icons/flag.svg" alt="">`);
  set('modal', `<h2>${icon('anchor')}흰부두 개척 완료<span class="pill">목표 ${GOALS.length} / ${GOALS.length}</span></h2>
    <div class="crew">${hats.join('')}</div>
    <div class="banner">갈대만 수문 개방!</div>
    <div class="kv"><span>${icon('salt', 22)} 소금층 제거</span><b>${num(Math.min(s.stats.removed, GOAL_REMOVE))} / ${num(GOAL_REMOVE)}칸</b></div>${bar(s.stats.removed, GOAL_REMOVE, 'green')}
    <div class="kv" style="margin-top:8px"><span>${icon('brick', 22)} 공공 납품</span><b>${s.stats.delivered} / ${GOAL_BRICKS}장</b></div>${bar(s.stats.delivered, GOAL_BRICKS)}
    <div class="sale"><b>다음 목적지 · 갈대만</b><span>해도에 새 항로가 열렸어요. 흰부두 공장은 계속 가동됩니다.</span></div>
    <div class="btn go">${keycap('Tab')}해도에서 새 항로 보기</div>`);
}
