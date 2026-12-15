import {
  BUILD, BUILD_ORDER, FLOW_INTERVAL, GOAL_BRICKS, GOAL_REMOVE, GOALS, INTAKE_CAP, ITEM_NAME, PRESS_OUT_CAP, UPGRADE_ORDER, UPGRADES, upgradeCost,
  type BuildKind,
} from '../sim/data';
import { DX, DY, type Building, type World } from '../sim/types';
import { buildingAt, capacity, diagnose, intakeRate, invTotal, josa, priceOf, traceSegment, utilization } from '../sim/world';
import type { BuildCursor } from '../render/renderer';

const $ = (id: string) => document.getElementById(id)!;
const won = (n: number) => `${Math.floor(n).toLocaleString('ko-KR')}원`;
const cache = new Map<string, string>();
function set(id: string, html: string, prop: 'innerHTML' | 'textContent' = 'innerHTML') {
  if (cache.get(id) === html) return;
  cache.set(id, html);
  $(id)[prop] = html;
}

export type Mode = 'menu' | 'play' | 'build' | 'factory' | 'dock' | 'pause' | 'chart';

const ICON: Record<string, string> = { intake: 'pump', wheel: 'gear', press: 'press', buoy: 'buoy', shipper: 'dock', dock: 'anchor' };
const DIR_NAME = ['↑ 북쪽', '→ 동쪽', '↓ 남쪽', '← 서쪽'];

export function factoryStatus(w: World): { cls: string; text: string } {
  const { s } = w;
  const machines = s.buildings.filter((b) => b.kind !== 'dock' && b.kind !== 'buoy');
  if (!machines.length) return { cls: 'idle', text: '공장 없음' };
  const problem = diagnose(w);
  if (problem) return { cls: 'stop', text: problem.title === '전력이 부족해요' ? '전력 부족' : '운송 중단' };
  if (machines.some((b) => (b.kind === 'press' || b.kind === 'shipper') && b.status === 'ok')) return { cls: 'ok', text: '공장 가동 중' };
  return { cls: 'idle', text: '공장 대기' };
}

const bar = (v: number, max: number, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, (100 * v) / max)).toFixed(1)}%"></i></div>`;

function goalHtml(w: World): string {
  const { s } = w;
  const g = s.goal;
  const head = (t: string) => `<h3><img src="icons/flag.svg" alt="">${t}</h3>`;
  const money = (target: number, hint: string) =>
    `${head(GOALS[g])}<div class="line"><span><img src="icons/coin.svg" alt="" width="20" height="20" style="vertical-align:-4px"> 목표 금액</span><b>${s.money.toLocaleString('ko-KR')} / ${won(target)}</b></div>${bar(s.money, target)}<div class="hint">${hint}</div>`;
  switch (g) {
    case 0: return money(upgradeCost('blade', 0), '소금을 긁어 부두에서 E로 팔고, 넓은 날을 산다.');
    case 1: return money(upgradeCost('boots', 0), '푸른 균열을 따라가면 단단한 층을 피할 수 있다.');
    case 2: return money(priceOf(w, 'intake'), '푸른 균열 끝의 염천까지 물길을 내고 B로 취수기를 놓는다.');
    case 3: return money(priceOf(w, 'wheel'), '물가 2칸 이상에 붙여 놓는다. 압축기와 선적대에 전력이 필요하다.');
    case 4: return money(priceOf(w, 'press'), '물길 옆 땅에 놓는다. 소금 2개로 벽돌 1장을 만든다.');
    case 5: return `${head(GOALS[g])}<div class="hint">취수기 옆 물길에 부표를 놓고 R로 방향을 맞춘다. 부표 줄의 끝이 압축기에 닿으면 소금이 흘러간다.</div>`;
    case 6: return money(priceOf(w, 'shipper'), '압축기 옆에 부표를 하나 더 놓아 벽돌을 선적대로 보낸다.');
    case 7: return `${head(GOALS[g])}<div class="line"><span>소금층 제거</span><b>${Math.min(s.stats.removed, GOAL_REMOVE).toLocaleString('ko-KR')} / ${GOAL_REMOVE.toLocaleString('ko-KR')}</b></div>${bar(s.stats.removed, GOAL_REMOVE, 'green')}<div class="line"><span>벽돌 납품</span><b>${s.stats.delivered} / ${GOAL_BRICKS}</b></div>${bar(s.stats.delivered, GOAL_BRICKS)}`;
    default: return `${head('흰부두 복구 완료')}<div class="hint">갈대만 수문이 열렸다. 프로토타입은 여기까지다. 공장은 계속 돌아간다.</div>`;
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
  menu: [['↑↓', '선택'], ['E', '확인']],
  play: [['WASD', '이동'], ['F', '긁기', 'rake'], ['E', '상호작용'], ['B', '건설', 'hammer'], ['Q', '공장', 'factory'], ['Tab', '해도', 'chart'], ['Space', '정지']],
  build: [['WASD', '위치 이동'], ['← →', '건물'], ['R', '회전'], ['E', '설치'], ['X', '철거'], ['Esc', '취소']],
  factory: [['← →', '설비 선택'], ['E', '위치 표시'], ['Esc', '닫기']],
  dock: [['↑↓', '선택'], ['E', '구입'], ['Esc', '닫기']],
  pause: [['Space', '계속'], ['M', '소리']],
  chart: [['Tab', '닫기'], ['Esc', '닫기']],
};

export function renderKeys(mode: Mode, scraping: boolean) {
  set('keys', KEYS[mode].map(([k, t, icon]) => `<span class="${k === 'F' && scraping ? 'on' : ''}"><span class="key">${k}</span>${icon ? `<img src="icons/${icon}.svg" alt="">` : ''}${t}</span>`).join(''));
}

export function toast(text: string, cls = '') {
  const box = $('toast');
  const d = document.createElement('div');
  d.className = `frame ${cls}`;
  d.textContent = text;
  box.prepend(d);
  while (box.children.length > 3) box.lastChild!.remove();
  setTimeout(() => d.remove(), 2700);
}

export function show(id: 'sheet' | 'modal' | 'pausebox' | 'menu' | 'goal', on: boolean) {
  $(id).classList.toggle('hidden', !on);
}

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

/** Board 04: where the cargo will go, in one sentence. */
function buoyNote(w: World, c: BuildCursor): { text: string; warn: boolean } {
  const seg = traceSegment(w, c.x, c.y, c.dir, -1);
  const t = seg.target ? w.d.byId.get(seg.target.id) : undefined;
  const cargo = josa(cargoAt(w, c), '이', '가');
  if (!t) return { text: `이 방향 끝에는 받을 설비가 없어요. 화물이 멈추니 R로 방향을 바꾸세요.`, warn: true };
  if (t.kind === 'buoy') return { text: `이 수로에 배치할 수 있어요. ${cargo} ${SIDE[c.dir]} 다음 부표로 이어집니다.`, warn: false };
  const name = t.kind === 'dock' ? '부두' : BUILD[t.kind as BuildKind].name;
  return { text: `이 수로에 배치할 수 있어요. ${cargo} ${SIDE[c.dir]} ${josa(name, '으로', '로')} 이동합니다.`, warn: false };
}

export function renderSheet(w: World, c: BuildCursor, reason: string, cost: number) {
  const def = BUILD[c.kind];
  const tabs = BUILD_ORDER.map((k, i) => `<span class="${k === c.kind ? 'on' : ''}">${i + 1} ${BUILD[k].name.split(' ').pop()}</span>`).join('');
  const rows: [string, string][] = [];
  if (c.kind !== 'buoy') rows.push(['크기', `${def.w} × ${def.h}칸`]);
  if (def.power > 0) rows.push(['사용 전력', `${def.power}kW`]);
  if (def.power < 0) rows.push(['만드는 전력', `${-def.power}kW`]);
  let note = { text: c.ok ? def.desc : reason, warn: !c.ok };
  if (c.kind === 'buoy') {
    rows.push(['배치 방향', DIR_NAME[c.dir]], ['운송 용량', `초당 ${1 / FLOW_INTERVAL}개`], ['연결 거리', '최대 8칸']);
    if (c.ok) note = buoyNote(w, c);
  }
  const after = w.s.money - cost;
  const body = rows.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');
  set('sheet', `<h2><img src="icons/hammer.svg" alt="" width="28" height="28">${def.name}<span class="pill ${c.ok ? '' : 'red'}">${c.ok ? '설치 가능' : '설치 불가'}</span></h2>
    <div class="tabs">${tabs}</div>
    <div class="figure"><img src="icons/${ICON[c.kind]}.svg" alt=""></div>
    ${body}<div class="rule"></div>
    <div class="kv"><span><img src="icons/coin.svg" alt="" width="20" height="20"> 건설 비용</span><b>${won(cost)}</b></div>
    <div class="kv"><span>설치 후 잔액</span><b>${after >= 0 ? won(after) : '-'}</b></div>
    <div class="note ${note.warn ? 'err' : ''}">${note.text}</div>
    <div class="btn ${c.ok ? '' : 'off'}"><span class="key">E</span>설치 확정</div>`);
}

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
    set('modal', `<h2><img src="icons/factory.svg" alt="" width="28" height="28">흰부두 공장</h2><div class="note">아직 설비가 없어요. B로 건설을 열어 취수기부터 놓으세요.</div>`);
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
    const card = `<div class="${j === i ? 'on' : ''} ${list.length ? '' : 'none'}"><img src="icons/${ICON[k]}.svg" alt=""><b>${name}</b><div class="st ${st.cls}">${st.text}</div></div>`;
    if (j === LINE.length - 1) return card;
    // Between two stages: an arrow, or × where the cargo stops (board 06).
    const cut = problem?.link === j;
    return `${card}<span class="link ${cut ? 'cut' : ''}">${cut ? '×' : '→'}</span>`;
  }).join('');
  const sel1 = of(kind);
  const util = sel1.length ? Math.round((100 * sel1.reduce((a, b) => a + utilization(w, b), 0)) / sel1.length) : 0;
  const name = BUILD[kind].name;
  const utilRow = `<div class="kv util"><span><img src="icons/clock.svg" alt="" width="22" height="22"> ${name} · 최근 60초 가동률</span><b>${sel1.length ? `${util}%` : '-'}</b></div>`;
  let note = `<div class="note">${BUILD[kind].desc}</div>`;
  let rows = `<div class="kv"><span><img src="icons/bolt.svg" alt="" width="22" height="22"> 사용 전력</span><b>${s.power.demand} / ${s.power.supply} kW</b></div>${bar(s.power.demand, Math.max(1, s.power.supply), 'green')}
    <div class="kv" style="margin-top:8px"><span><img src="icons/brick.svg" alt="" width="22" height="22"> 공공 납품 벽돌</span><b>${s.stats.delivered} / ${GOAL_BRICKS}장</b></div>${bar(s.stats.delivered, GOAL_BRICKS)}`;
  let btn = `${name} 위치 표시`;
  if (problem) {
    const icon = problem.title.startsWith('전력') ? 'bolt' : 'buoy';
    note = `<div class="note err warn"><img src="icons/${icon}.svg" alt="" width="30" height="30"><div><b>${problem.title}</b><br>${problem.text}</div></div>`;
    // The two numbers that say whether the cut link is moving again.
    const to = problem.link === 1 ? of('shipper') : of('press');
    const toName = BUILD[problem.link === 1 ? 'shipper' : 'press'].name;
    const held = problem.link === 1 ? to.reduce((a, b) => a + b.inp.salt + b.inp.brick, 0) : to.reduce((a, b) => a + b.inp.salt, 0);
    const cap = problem.link === 1 ? 20 * to.length : 12 * to.length;
    const rate = to.reduce((a, b) => a + intakeRate(w, b), 0);
    if (problem.link !== null) {
      rows = `<div class="kv"><span><img src="icons/${problem.link === 1 ? 'brick' : 'salt'}.svg" alt="" width="22" height="22"> ${toName} ${problem.link === 1 ? '적재' : '원료'}</span><b>${held} / ${cap}개</b></div>
        <div class="kv"><span><img src="icons/wave.svg" alt="" width="22" height="22"> 수로 유량</span><b>초당 ${rate.toFixed(rate % 1 ? 1 : 0)}개 / 최대 ${1 / FLOW_INTERVAL}개</b></div>`;
    }
    const marked = w.d.byId.get(problem.mark);
    btn = marked?.kind === 'buoy' ? '멈춘 부표 위치 표시' : `${marked && marked.kind !== 'dock' ? BUILD[marked.kind as BuildKind].name : name} 위치 표시`;
  }
  set('modal', `<h2><img src="icons/factory.svg" alt="" width="28" height="28">${problem ? '생산 라인 점검' : '흰부두 자동화 공장'}<span class="pill ${fs.cls === 'ok' ? '' : fs.cls === 'stop' ? 'red' : 'paper'}">${fs.text === '공장 가동 중' ? '가동 중' : fs.text}</span></h2>
    <div class="stages line">${cards}</div>
    ${utilRow}
    ${note}
    ${rows}
    <div class="btn" style="margin-top:14px"><span class="key">E</span>${btn}</div>`);
}

export function renderDock(w: World, sel: number, summary: string) {
  const { s } = w;
  const rows = UPGRADE_ORDER.map((k, i) => {
    const d = UPGRADES[k];
    const lv = s.upgrades[k];
    const max = lv >= d.max;
    const cost = upgradeCost(k, lv);
    return `<div class="${i === sel ? 'on' : ''}"><span><b>${d.name}</b> · ${d.per}</span><span>${lv} / ${d.max}단계</span><b class="${max ? 'max' : s.money < cost ? 'poor' : ''}">${max ? '최대' : won(cost)}</b><span>${max ? '' : s.money >= cost ? '구입 가능' : '자금 부족'}</span></div>`;
  }).join('');
  set('modal', `<h2><img src="icons/anchor.svg" alt="" width="28" height="28">흰부두 하역 부두<span class="pill">${won(s.money)}</span></h2>
    <div class="note">${summary}</div>
    <div class="ups">${rows}</div>
    <div class="btn"><span class="key">E</span>선택한 장비 구입</div>`);
}

export interface MenuItem {
  id: string;
  title: string;
  sub: string;
  icon: string;
  off?: boolean;
}

export function renderMenu(items: MenuItem[], sel: number, msg: string) {
  set('menu', `<div class="box"><h1>소금길</h1><div class="tagline">우리가 파낸 길에 배가 뜬다</div>
    ${items.map((m, i) => `<div class="frame opt ${i === sel ? 'on' : ''} ${m.off ? 'off' : ''}"><img src="icons/${m.icon}.svg" alt=""><div><b>${m.title}</b><small>${m.sub}</small></div></div>`).join('')}
    <div class="foot">${msg || '화면을 한 번 클릭한 뒤 키보드로 플레이 · ↑↓ 선택 · E 확인'}</div></div>`);
}

export { ITEM_NAME };
