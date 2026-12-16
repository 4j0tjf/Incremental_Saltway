// Post office screens (GDD 33–36, boards 27–30, 34, 35): the notebook, the tracker, the side-island chart,
// the post office reveal and the workshop. Placeholder layout follows the boards; numbers come from the sim.
import { hitInterval } from '../sim/data';
import {
  GEAR, GEAR_LIST, gearSlots, ISLE_MISSIONS, isDone, isleMission, LETTERS, MILESTONES, missionBar, missionHint, missionLock, MISSIONS, missionSteps,
  notebookOpen, routeOpen, STAMP_TOTAL, stamps, type MissionId,
} from '../sim/post';
import type { Player, World } from '../sim/types';
import { capacity } from '../sim/world';
import { $, bar, esc, icon, keycap, set } from './hud';

const img = (src: string, size = 28, cls = '') => `<img src="${src}" alt="" width="${size}" height="${size}"${cls ? ` class="${cls}"` : ''}>`;

/** What the notebook lists: the three 흰부두 letters, then 물때섬's missions once its route is open. */
export function notebookEntries(w: World): MissionId[] {
  return routeOpen(w.s) ? [...LETTERS, ...ISLE_MISSIONS] : [...LETTERS];
}

/** The line under a title in the list (board 27). */
function entrySub(w: World, id: MissionId, me: Player): string {
  const { s } = w;
  if (isDone(s, id)) return MISSIONS[id].at === 'main' ? '배달 완료 · 소인 받음' : '완료 · 소인 받음';
  const lock = missionLock(s, id);
  if (lock) return lock;
  if (me.track === id) return '추적 중';
  return id === 1 ? `바로 시작 · ${MISSIONS[id].time}` : MISSIONS[id].time;
}

/** Board 27: the letters on the left, the chosen one open on the right with its steps and reward. */
export function renderNotebook(w: World, sel: number, me: Player) {
  const { s } = w;
  const list = notebookEntries(w);
  const at = Math.max(0, Math.min(sel, list.length - 1));
  const row = (id: MissionId, i: number) =>
    `<div class="${i === at ? 'on' : ''} ${isDone(s, id) ? 'done' : ''} ${missionLock(s, id) ? 'off' : ''}">${img(MISSIONS[id].icon, 34)}<span><b>${MISSIONS[id].title}</b><small>${entrySub(w, id, me)}</small></span>${me.track === id ? '<i class="pin"></i>' : ''}</div>`;
  let rows = `<div class="group">흰부두　/　주민 편지 ${LETTERS.length}통</div>`;
  rows += LETTERS.map((id) => row(id, list.indexOf(id))).join('');
  if (list.length > LETTERS.length) {
    rows += `<div class="group">물때섬　/　곁섬 의뢰 ${ISLE_MISSIONS.length}건</div>`;
    rows += ISLE_MISSIONS.map((id) => row(id, list.indexOf(id))).join('');
  }
  const id = list[at];
  const m = MISSIONS[id];
  const done = isDone(s, id);
  const lock = missionLock(s, id);
  const steps = missionSteps(s, id)
    .map((st) => `<div class="step">${img(st.icon, 24)}<span>${st.label}</span><b>${st.have} / ${st.need}</b></div>`)
    .join('');
  const who = id === 1 ? img('art/post-gull.svg', 96, 'who') : img(m.icon, 72, 'who');
  let btn: string;
  if (done) btn = `<div class="btn go off">${m.at === 'main' ? '배달 완료' : '의뢰 완료'} · 소인 받음</div>`;
  else if (lock) btn = `<div class="btn go off">${lock} 열려요</div>`;
  else if (me.track === id) btn = `<div class="btn go">${keycap('E')}추적 그만하기</div>`;
  else btn = `<div class="btn go">${keycap('E')}의뢰 추적하기</div>`;
  set('modal', `<h2>${img('art/post-mail.svg', 34)}우편 수첩<span class="note">받은 소인　${stamps(s)} / ${STAMP_TOTAL}</span></h2>
    <div class="book">
      <div class="list">${rows}</div>
      <div class="letter">
        <div class="from">${m.from}</div>
        <h3>${m.title}</h3>
        ${who}
        <p>${esc(m.body)}</p>
        <hr>
        ${steps}
        <div class="step">${img('art/post-stamp.svg', 24)}<span>첫 보상</span><b>소인 1개 · ${m.reward}</b></div>
        ${btn}
      </div>
    </div>`);
}

/** The mission the tracker shows: the island's while on it, else the one this player follows. */
export function trackedMission(w: World, me: Player): MissionId | null {
  if (me.at === 'tide') return isleMission(w.s);
  const id = me.track as MissionId;
  return id && !isDone(w.s, id) ? id : null;
}

/**
 * The HUD pieces the post office adds: the stamp count (top right), the tracker (boards 28, 30),
 * the tide on 물때섬 (board 30) and the place name.
 */
export function updatePostHud(w: World, me: Player) {
  const { s } = w;
  const onIsle = me.at === 'tide';
  set('locname', onIsle ? '물때섬' : '흰부두', 'textContent');
  $('stage').classList.toggle('isle', onIsle);
  $('stamps').classList.toggle('hidden', !notebookOpen(s));
  set('stamps', `${img('art/post-stamp.svg', 30)}소인 <b>${stamps(s)} / ${STAMP_TOTAL}</b>`);
  const i = s.post.isle;
  set('tide', `${icon('clock', 24)}${i.tide === 'low' ? '썰물　·　밀물까지' : '밀물　·　썰물까지'} ${Math.ceil(i.left)}초`);
  const id = trackedMission(w, me);
  $('track').classList.toggle('hidden', !id);
  if (!id) return;
  const m = MISSIONS[id];
  const b = missionBar(s, id);
  const away = m.at !== me.at;
  const hint = away ? 'Tab 해도에서 곁섬 해도로 넘어가 물때섬으로 출항하세요.' : missionHint(s, id);
  set('track', `<h3>${img(m.icon, 26)}${m.title}</h3><div class="hint">${hint}</div>
    <div class="line"><span>${b.label}</span><b>${b.have} / ${b.need}</b></div>${bar(b.have, b.need, 'green')}`);
}

// ── side-island chart (board 29) ──

export const ISLES = [
  { key: 'tide', name: '물때섬', sub: '세 수문 · 물때 읽기', port: '흰부두' },
  { key: 'copper', name: '단풍제철소', sub: '두 수차 · 물량 배분', port: '붉은톱' },
  { key: 'frost', name: '눈샘섬', sub: '온수관 · 해빙', port: '거울여' },
  { key: 'reef', name: '별빛여', sub: '등대 · 신호 기억', port: '진주협' },
] as const;

export function renderIsles(w: World, sel: number, me: Player) {
  const { s } = w;
  const open = routeOpen(s);
  const doneHere = ISLE_MISSIONS.filter((id) => isDone(s, id)).length;
  const cards = ISLES.map((isle, i) => {
    const unlocked = i === 0 && open;
    const tag = unlocked ? (doneHere ? `배달 완료 ${doneHere} / 3` : '새 항로 0 / 3') : `${isle.port} 편지 1통 필요`;
    return `<div class="${i === sel ? 'on' : ''} ${unlocked ? '' : 'off'}"><img src="art/isle-${isle.key}.webp" alt=""><i class="tag">${tag}</i><span><b>${isle.name}</b><small>${isle.sub}</small></span></div>`;
  }).join('');
  const chosen = ISLES[sel];
  let foot: string;
  if (sel !== 0) foot = `${chosen.port}의 첫 편지를 배달하면 ${chosen.name} 항로가 열려요. 다음 확장에서 만나요.`;
  else if (!open) foot = '흰부두 첫 편지를 배달하면 물때섬 항로가 열려요.';
  else if (me.at === 'tide') foot = `E로 흰부두에 돌아가요. 수문과 염전은 그대로 남아요.`;
  else {
    const id = isleMission(s);
    foot = id ? `물때섬 ${['첫', '두 번째', '세 번째'][ISLE_MISSIONS.indexOf(id)]} 의뢰　·　${MISSIONS[id].title}` : '물때섬 의뢰를 모두 마쳤어요. 언제든 다시 들를 수 있어요.';
  }
  set('modal', `<h2>${icon('chart')}곁섬 해도<span class="note">선택 항로　·　${open ? 1 : 0} / 4곳 개방</span></h2>
    <div class="isle-cards">${cards}</div>
    <div class="foot">${img('art/post-mail.svg', 28)}${foot}</div>`);
}

// ── 흰부두 changed (board 34) ──

export function renderRebuild(w: World) {
  const n = stamps(w.s);
  const chips = MILESTONES.map(([at, name]) => `<i class="${n >= at ? 'got' : ''}">${at}　${name}</i>`).join('<b>→</b>');
  const slots = gearSlots(n);
  set('modal', `<h2>${img('art/post-box.svg', 34)}흰부두가 달라졌어요<span class="note">누적 소인　${n} / ${STAMP_TOTAL}</span></h2>
    <div class="then">
      <div><h3>어제의 빈터</h3><div class="scene"><span class="crates"></span>${img('art/post-box.svg', 44)}</div><p>모래가 나무 상자 하나로 편지를 받던 자리예요.</p></div>
      <div><h3>오늘의 우편국</h3><div class="scene">${img('art/post-gull.svg', 58)}<img class="office" src="art/house-small-red.svg" alt="">${img('art/post-box.svg', 44)}</div><p>이제 여기서 특송 장비 ${['', '한', '두', '세'][slots]} 개를 골라 항구 전체에 적용할 수 있어요.</p></div>
    </div>
    <div class="miles">${chips}</div>
    <div class="btn go">${keycap('E')}첫 장비 고르기</div>`);
}

// ── workshop (board 35) ──

const ORDINAL = ['첫 번째', '두 번째', '세 번째'];

/** Rows that say what the chosen gear changes, before and after (board 35). */
function gearRows(w: World, i: number): [string, string, string][] {
  const { s } = w;
  const g = GEAR_LIST[i];
  const on = g.key ? s.post.gear.includes(g.key) : false;
  switch (g.key) {
    case 'edge': {
      const a = hitInterval(s.upgrades, on ? 0.1 : 0);
      const b = hitInterval(s.upgrades, on ? 0 : 0.1);
      return [['icons/clock.svg', '타격 간격', `${a.toFixed(2)} → ${b.toFixed(2)}초`], ['icons/salt.svg', '무른 소금층 한 칸', `${a.toFixed(2)} → ${b.toFixed(2)}초`]];
    }
    case 'bag': {
      const c = capacity(s);
      return [['icons/box.svg', '적재량', `${c} → ${on ? c - 5 : c + 5}칸`]];
    }
    case 'guide':
      return [['icons/flag.svg', '다음 표식까지 길', on ? '켜짐 → 꺼짐' : '꺼짐 → 켜짐']];
    default:
      return [['art/post-stamp.svg', '필요한 소인', `${g.stamps}개`]];
  }
}

const GEAR_NOTE: Record<string, string> = {
  edge: '채집 속도 강화와 더해져요. 긁던 칸은 남은 비율만 더 빨리 처리해요.',
  bag: '빼면 넘치는 짐은 회수함으로 옮겨요. 의뢰품은 전용 칸을 써요.',
  guide: '추적 중인 의뢰의 표식까지 걸어갈 수 있는 가장 짧은 길을 바닥에 점으로 보여 줘요.',
};

export function renderGear(w: World, sel: number) {
  const { s } = w;
  const n = stamps(s);
  const slots = gearSlots(n);
  const opened = GEAR_LIST.filter((g) => g.stamps <= n && g.key).length;
  const cards = GEAR_LIST.map((g, i) => {
    const off = !g.key || g.stamps > n;
    const worn = g.key && s.post.gear.includes(g.key);
    return `<div class="${i === sel ? 'on' : ''} ${off ? 'off' : ''} ${worn ? 'worn' : ''}">${img(g.icon, 30)}<b>${g.name}</b>${worn ? '<small>장착</small>' : ''}</div>`;
  }).join('');
  const worn = Array.from({ length: Math.max(1, slots) }, (_, i) => (s.post.gear[i] ? GEAR[s.post.gear[i]].name : '비어 있음')).join('　/　');
  const g = GEAR_LIST[sel];
  const rows = gearRows(w, sel).map(([ic, k, v]) => `<div class="kv"><span>${img(ic, 24)}${k}</span><b>${v}</b></div>`).join('');
  const locked = !g.key || g.stamps > n;
  const note = locked ? `소인 ${g.stamps}개를 모으면 열려요.${g.key ? '' : ' 다음 확장에서 만나요.'}` : GEAR_NOTE[g.key!];
  let btn: string;
  if (locked) btn = `<div class="btn go off">소인 ${g.stamps}개에 열려요</div>`;
  else if (s.post.gear.includes(g.key!)) btn = `<div class="btn go">${keycap('E')}${g.name} 빼기</div>`;
  else if (s.post.gear.length < slots) btn = `<div class="btn go">${keycap('E')}${ORDINAL[s.post.gear.length]} 자리에 장착</div>`;
  else btn = `<div class="btn go">${keycap('E')}${GEAR[s.post.gear[slots - 1]].name} 대신 장착</div>`;
  set('modal', `<h2>${icon('gear')}우편국 작업장<span class="note">소인 ${n} / ${STAMP_TOTAL}　·　장비 ${opened}종 개방</span></h2>
    <div class="work">
      <div class="left">
        <div class="sub">장비 ${GEAR_LIST.length}종　·　하나를 골라 빈자리에 장착하세요.</div>
        <div class="grid">${cards}</div>
        <div class="wearing"><span>장착 중</span>${worn}</div>
      </div>
      <div class="detail"><h3>${img(g.icon, 34)}${g.name}</h3><p class="eff">${g.effect}</p>${rows}<p>${note}</p></div>
    </div>
    ${btn}`);
}
