import {
  BUILD, BUILD_ORDER, FLOW_INTERVAL, GOAL_BRICKS, GOAL_REMOVE, GOALS, INTAKE_CAP, ITEM_NAME, PRESS_OUT_CAP, UPGRADE_ORDER, UPGRADES, upgradeCost,
  type BuildKind,
} from '../sim/data';
import type { Building, World } from '../sim/types';
import { capacity, invTotal, priceOf, traceSegment } from '../sim/world';
import type { BuildCursor } from '../render/renderer';

const $ = (id: string) => document.getElementById(id)!;
const won = (n: number) => `${Math.floor(n).toLocaleString('ko-KR')}원`;
const cache = new Map<string, string>();
function set(id: string, html: string, prop: 'innerHTML' | 'textContent' = 'innerHTML') {
  if (cache.get(id) === html) return;
  cache.set(id, html);
  $(id)[prop] = html;
}

export type Mode = 'menu' | 'play' | 'build' | 'factory' | 'dock' | 'pause';

const ICON: Record<string, string> = { intake: 'pump', wheel: 'gear', press: 'press', buoy: 'buoy', shipper: 'dock', dock: 'anchor' };
const DIR_NAME = ['↑ 북쪽', '→ 동쪽', '↓ 남쪽', '← 서쪽'];

export function factoryStatus(w: World): { cls: string; text: string } {
  const { s } = w;
  const machines = s.buildings.filter((b) => b.kind !== 'dock' && b.kind !== 'buoy');
  if (!machines.length) return { cls: 'idle', text: '공장 없음' };
  if (Object.values(s.flows).some((f) => f.blocked) || machines.some((b) => b.status === 'blocked' || b.status === 'full')) return { cls: 'stop', text: '운송 중단' };
  if (s.power.ratio < 1) return { cls: 'stop', text: '전력 부족' };
  if (machines.some((b) => (b.kind === 'press' || b.kind === 'shipper') && b.status === 'ok')) return { cls: 'ok', text: '공장 가동 중' };
  return { cls: 'idle', text: '공장 대기' };
}

const bar = (v: number, max: number, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, (100 * v) / max)).toFixed(1)}%"></i></div>`;

function goalHtml(w: World): string {
  const { s } = w;
  const g = s.goal;
  const head = (t: string) => `<h3><img src="icons/flag.svg" alt="">${t}</h3>`;
  const money = (target: number, hint: string) =>
    `${head(GOALS[g])}<div class="line"><span>목표 금액</span><b>${s.money.toLocaleString('ko-KR')} / ${won(target)}</b></div>${bar(s.money, target)}<div class="hint">${hint}</div>`;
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

const KEYS: Record<Mode, [string, string][]> = {
  menu: [['↑↓', '선택'], ['E', '확인']],
  play: [['WASD', '이동'], ['F', '긁기'], ['E', '상호작용'], ['B', '건설'], ['Q', '공장'], ['Space', '정지']],
  build: [['WASD', '위치'], ['← →', '건물'], ['R', '회전'], ['E', '설치'], ['X', '철거'], ['Esc', '닫기']],
  factory: [['← →', '설비 선택'], ['E', '위치 표시'], ['Esc', '닫기']],
  dock: [['↑↓', '선택'], ['E', '구입'], ['Esc', '닫기']],
  pause: [['Space', '계속'], ['M', '소리']],
};

export function renderKeys(mode: Mode, scraping: boolean) {
  set('keys', KEYS[mode].map(([k, t]) => `<span class="${k === 'F' && scraping ? 'on' : ''}"><span class="key">${k}</span>${t}</span>`).join(''));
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

export function renderSheet(w: World, c: BuildCursor, reason: string, cost: number) {
  const def = BUILD[c.kind];
  const tabs = BUILD_ORDER.map((k, i) => `<span class="${k === c.kind ? 'on' : ''}">${i + 1} ${BUILD[k].name.split(' ').pop()}</span>`).join('');
  const rows: [string, string][] = [['크기', `${def.w} × ${def.h}칸`]];
  if (def.power > 0) rows.push(['사용 전력', `${def.power}kW`]);
  if (def.power < 0) rows.push(['만드는 전력', `${-def.power}kW`]);
  if (c.kind === 'buoy') {
    rows.push(['배치 방향', DIR_NAME[c.dir]], ['운송 용량', `초당 ${1 / FLOW_INTERVAL}개`], ['연결 거리', '최대 8칸']);
    if (c.ok || reason.includes('자금')) {
      const seg = traceSegment(w, c.x, c.y, c.dir, -1);
      const t = seg.target ? w.d.byId.get(seg.target.id) : undefined;
      rows.push(['도착', t ? (t.kind === 'buoy' ? '다음 부표' : BUILD[t.kind as BuildKind]?.name ?? '부두') : '없음 · 화물이 멈춤']);
    }
  }
  const after = w.s.money - cost;
  const body = rows.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');
  set('sheet', `<h2><img src="icons/hammer.svg" alt="" width="28" height="28">${def.name}<span class="pill ${c.ok ? '' : 'red'}">${c.ok ? '설치 가능' : '설치 불가'}</span></h2>
    <div class="tabs">${tabs}</div>
    <div class="figure"><img src="icons/${ICON[c.kind]}.svg" alt=""></div>
    ${body}<div class="rule"></div>
    <div class="kv"><span>건설 비용</span><b>${won(cost)}</b></div>
    <div class="kv"><span>설치 후 잔액</span><b>${after >= 0 ? won(after) : '-'}</b></div>
    <div class="note ${c.ok ? '' : 'err'}">${c.ok ? def.desc : reason}</div>
    <div class="btn ${c.ok ? '' : 'off'}"><span class="key">E</span>설치 확정</div>`);
}

function statusLine(w: World, b: Building): { text: string; cls: string } {
  switch (b.status) {
    case 'full': return { text: b.kind === 'intake' ? `저장 ${b.out.salt} / ${INTAKE_CAP} · 출구 없음` : `벽돌 ${b.out.brick} / ${PRESS_OUT_CAP} · 출구 없음`, cls: 'stop' };
    case 'blocked': return { text: '운송 중단', cls: 'stop' };
    case 'power': return { text: '전력 부족', cls: 'stop' };
    case 'input': return { text: '소금 투입 대기', cls: '' };
    case 'idle': return { text: '제품 대기', cls: '' };
  }
  if (b.kind === 'intake') return { text: `소금 30개 / 분 · 저장 ${b.out.salt}`, cls: 'ok' };
  if (b.kind === 'press') return { text: '벽돌 15장 / 분', cls: 'ok' };
  if (b.kind === 'shipper') return { text: w.s.stats.delivered < GOAL_BRICKS ? '납품 우선' : '판매 중', cls: 'ok' };
  if (b.kind === 'wheel') return { text: '전력 10kW', cls: 'ok' };
  return { text: '', cls: '' };
}

export function machines(w: World) {
  return w.s.buildings.filter((b) => b.kind !== 'dock' && b.kind !== 'buoy');
}

export function renderFactory(w: World, sel: number) {
  const { s } = w;
  const list = machines(w);
  if (!list.length) {
    set('modal', `<h2><img src="icons/factory.svg" alt="" width="28" height="28">흰부두 공장</h2><div class="note">아직 설비가 없어요. B로 건설을 열어 취수기부터 놓으세요.</div>`);
    return;
  }
  const i = Math.max(0, Math.min(sel, list.length - 1));
  const b = list[i];
  const cards = list
    .map((m, j) => {
      const st = statusLine(w, m);
      return `<div class="${j === i ? 'on' : ''}"><img src="icons/${ICON[m.kind]}.svg" alt=""><b>${BUILD[m.kind as BuildKind].name}</b><div class="st ${st.cls}">${st.text}</div></div>`;
    })
    .join('');
  const fs = factoryStatus(w);
  const blocked = Object.values(s.flows).some((f) => f.blocked);
  let note = BUILD[b.kind as BuildKind].desc;
  if (b.status === 'full') note = '출력을 내보낼 부표가 없어요. 옆 물길에 부표를 놓되, 이 설비 쪽을 향하지 않게 하세요. E로 직접 받을 수도 있어요.';
  else if (b.status === 'blocked' || blocked) note = '부표 줄의 끝에서 화물이 멈췄어요. 빨간 × 자리를 확인하세요. 끝에 받을 설비가 없거나, 부표가 반대 방향을 향하고 있을 수 있어요.';
  else if (b.status === 'power') note = '전력이 모자라 느리게 돌아요. 물레를 하나 더 놓으세요.';
  else if (b.status === 'input') note = '소금이 들어오지 않아요. 취수기에서 오는 부표 줄의 끝이 이 압축기에 닿는지 확인하세요.';
  set('modal', `<h2><img src="icons/factory.svg" alt="" width="28" height="28">흰부두 자동화 공장<span class="pill ${fs.cls === 'ok' ? '' : fs.cls === 'stop' ? 'red' : 'paper'}">${fs.text}</span></h2>
    <div class="stages">${cards}</div>
    <div class="note ${b.status === 'blocked' || b.status === 'full' || b.status === 'power' ? 'err' : ''}">${note}</div>
    <div class="kv"><span><img src="icons/bolt.svg" alt="" width="22" height="22"> 사용 전력</span><b>${s.power.demand} / ${s.power.supply} kW</b></div>${bar(s.power.demand, Math.max(1, s.power.supply), 'green')}
    <div class="kv" style="margin-top:8px"><span><img src="icons/brick.svg" alt="" width="22" height="22"> 공공 납품 벽돌</span><b>${s.stats.delivered} / ${GOAL_BRICKS}장</b></div>${bar(s.stats.delivered, GOAL_BRICKS)}
    <div class="btn" style="margin-top:14px"><span class="key">E</span>${BUILD[b.kind as BuildKind].name} 위치 표시</div>`);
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
