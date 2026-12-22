// The lighthouse post office, expansion phase 1 (GDD 33–36): the notebook, three letters at 흰부두,
// the three sluice missions on 물때섬, stamps and the first three pieces of gear.
// Everything here is shared progress kept in the save; only the tracked mission is per player.
import { INTERACT_RANGE, TICK, walkSpeed } from './data';
import { DX, DY, T, type Decor, type Dir, type Player, type SimState, type World } from './types';

export type MissionId = 1 | 2 | 3 | 25 | 26 | 27;
export const LETTERS: MissionId[] = [1, 2, 3];
export const ISLE_MISSIONS: MissionId[] = [25, 26, 27];
export const MISSION_IDS: MissionId[] = [...LETTERS, ...ISLE_MISSIONS];
/** Stamps there are in the whole expansion: 24 letters and 12 side-island missions (GDD 35). */
export const STAMP_TOTAL = 36;
/** Seconds of each tide on 물때섬 (GDD 34). */
export const TIDE_TIME = 30;

export interface Mission {
  id: MissionId;
  at: 'main' | 'tide';
  title: string;
  /** "배달부 모래가 보낸 편지", or the island and the kind of puzzle. */
  from: string;
  body: string;
  /** The reward named in the notebook besides the stamp. */
  reward: string;
  icon: string;
  /** Rough time, shown once it can start. */
  time: string;
}

export const MISSIONS: Record<MissionId, Mission> = {
  1: {
    id: 1, at: 'main', title: '물에 젖은 편지', from: '배달부 모래가 보낸 편지', icon: 'art/post-mail.svg', time: '약 2분', reward: '우편함',
    body: '바람에 가방이 열리면서 편지 한 통이 부두로 떨어졌어. 잉크가 번지기 전에 빨간 지붕 집에 전해 줄래?',
  },
  2: {
    id: 2, at: 'main', title: '갈매기의 샛길', from: '뱃사공 해솔이 보낸 편지', icon: 'icons/buoy.svg', time: '약 3분', reward: '샛길 표지판',
    body: '해안길 옆 두 웅덩이 사이가 소금에 막혔어요. 표시한 네 칸만 긁어 주면 종이배를 띄워 갈매기 샛길이 열린 걸 알릴게요.',
  },
  3: {
    id: 3, at: 'main', title: '불 꺼진 창고', from: '창고지기 진이 보낸 편지', icon: 'art/post-lamp.svg', time: '약 2분', reward: '창고 불빛',
    body: '창고 등불에 넣을 기름통이 북서쪽 바다의 시험 부표에 묶여 있어요. 부표를 창고 쪽으로 돌려 두 통만 보내 주세요.',
  },
  25: {
    id: 25, at: 'tide', title: '바닷물 한 모금', from: '물때섬 의뢰 · 수문 실습', icon: 'art/post-stamp.svg', time: '약 2분', reward: '염전 물빛',
    body: '썰물에 수문을 열어 두면 밀물이 들어올 때 물이 흘러요. 1번부터 차례로 열어 염전 세 곳을 채워 주세요. 다리 종을 울리면 물때가 바로 바뀌어요.',
  },
  26: {
    id: 26, at: 'tide', title: '거꾸로 흐르는 편지', from: '물때섬 의뢰 · 우회 수로', icon: 'art/post-stamp.svg', time: '약 3분', reward: '배 모양 풍향계',
    body: '썰물에는 물이 서쪽 바다로 빠져요. 2번 수문을 닫고 3번 수문에서 종이배를 띄워 1번 수문까지 거꾸로 보내 주세요.',
  },
  27: {
    id: 27, at: 'tide', title: '마르지 않는 못', from: '물때섬 의뢰 · 저수지', icon: 'art/post-stamp.svg', time: '약 3분', reward: '갈대 정원',
    body: '밀물에 양쪽 못을 채운 뒤 가운데 2번 수문을 닫아 물을 가둬요. 썰물 한 번을 견디면 다리 종으로 확인해요.',
  },
};

// ── gear (GDD 35) ──

export type GearKey = 'edge' | 'bag' | 'guide';
export interface GearDef {
  name: string;
  stamps: number;
  effect: string;
  icon: string;
}
/** All twelve, so the workshop shows what comes later; only the first three exist in phase 1. */
export const GEAR_LIST: (GearDef & { key: GearKey | null })[] = [
  { key: 'edge', name: '덧날', stamps: 4, effect: '직접 채집 타격 빈도 +10%p. 채집 속도 강화와 더한다.', icon: 'icons/rake.svg' },
  { key: 'bag', name: '우편 가방', stamps: 4, effect: '일반 적재량 +5칸. 의뢰품은 전용 칸을 쓴다.', icon: 'icons/box.svg' },
  { key: 'guide', name: '길잡이', stamps: 4, effect: '다음 표식까지 걸을 수 있는 최단 경로를 바닥에 표시한다.', icon: 'icons/flag.svg' },
  { key: null, name: '압착판', stamps: 10, effect: '압축기 작업 빈도 +20%p.', icon: 'icons/press.svg' },
  { key: null, name: '순풍돛', stamps: 10, effect: '운하의 화물 이동 속도 +25%p.', icon: 'icons/wave.svg' },
  { key: null, name: '큰 수조', stamps: 10, effect: '취수기 출력 대기 공간 +10개.', icon: 'icons/pump.svg' },
  { key: null, name: '수차 날개', stamps: 18, effect: '모든 물레의 출력을 각각 15% 높인다.', icon: 'icons/gear.svg' },
  { key: null, name: '쌍도르래', stamps: 18, effect: '선적대 작업 빈도 +15%p.', icon: 'icons/dock.svg' },
  { key: null, name: '보온관', stamps: 18, effect: '눈샘섬 실습 열량 +1.', icon: 'icons/bolt.svg' },
  { key: null, name: '물때 종', stamps: 27, effect: '물때가 바뀌기 5초 전에 다음 물길을 점선으로 표시한다.', icon: 'icons/clock.svg' },
  { key: null, name: '분기판', stamps: 27, effect: '이번 묶음의 양쪽 도착 수량을 미리 표시한다.', icon: 'icons/buoy.svg' },
  { key: null, name: '기억 등불', stamps: 27, effect: '다음 순서의 등불 위에 문양과 화살표를 띄운다.', icon: 'art/post-lamp.svg' },
];
export const GEAR: Record<GearKey, GearDef> = Object.fromEntries(GEAR_LIST.filter((g) => g.key).map((g) => [g.key, g])) as Record<GearKey, GearDef>;

/** Gear slots by stamps: 1 at 4, 2 at 10, 3 at 18 (GDD 35). */
export const gearSlots = (stamps: number) => (stamps >= 18 ? 3 : stamps >= 10 ? 2 : stamps >= 4 ? 1 : 0);
/** Stamp milestones and what each brings to 흰부두 (GDD 35, board 34). */
export const MILESTONES: [number, string][] = [[1, '우편함'], [4, '우편국'], [10, '작업장'], [18, '등대'], [36, '답장']];

// ── state ──

export interface IsleState {
  tide: 'low' | 'high';
  /** Seconds to the next tide. Runs only while someone is on the island (GDD 36). */
  left: number;
  gates: boolean[];
  pans: boolean[];
  /** West and east pond, 0 dry to 1 full. */
  ponds: number[];
  /** 27: both ponds full and the centre gate shut ever since this low tide began. */
  held: boolean;
  /** 26: the paper boat's x along the canal in island tiles, or -1. */
  boat: number;
}

export interface PostState {
  /** Mission numbers done, each once: the stamps (GDD 35). */
  done: number[];
  /** 01: the wet envelope is in the courier slot. */
  envelope: boolean;
  /** 03: the test buoy's facing, barrels in the warehouse and time towards the next one. */
  buoy: Dir;
  barrels: number;
  barrelT: number;
  gear: GearKey[];
  isle: IsleState;
}

export const newIsle = (): IsleState => ({ tide: 'low', left: TIDE_TIME, gates: [false, false, false], pans: [false, false, false], ponds: [0, 0], held: false, boat: -1 });
export const newPost = (): PostState => ({ done: [], envelope: false, buoy: 3, barrels: 0, barrelT: 0, gear: [], isle: newIsle() });

/** Fill in what an older save lacks: an empty notebook, the island as new, players at home (GDD 36). */
export function normalizePost(s: SimState) {
  const p = (s.post ?? {}) as Partial<PostState>;
  const fresh = newPost();
  const isle = { ...fresh.isle, ...(p.isle ?? {}) };
  s.post = {
    done: Array.isArray(p.done) ? p.done.filter((id) => MISSION_IDS.includes(id as MissionId)) : [],
    envelope: !!p.envelope,
    buoy: (typeof p.buoy === 'number' ? p.buoy : fresh.buoy) as Dir,
    barrels: p.barrels ?? 0,
    barrelT: p.barrelT ?? 0,
    gear: Array.isArray(p.gear) ? p.gear.filter((g) => g in GEAR) : [],
    isle,
  };
  for (const pl of s.players) {
    if (pl.at !== 'tide') pl.at = 'main';
    if (typeof pl.track !== 'number') pl.track = 0;
  }
  // 02's pools sit in the salt by the coast path; older maps get them where nothing stands (GDD 33).
  const built = (x: number, y: number) => s.buildings.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
  for (const [x, y] of POOLS) {
    const k = y * s.w + x;
    if ((s.tile[k] === T.Salt || s.tile[k] === T.Flat) && !built(x, y)) {
      s.tile[k] = T.Canal;
      s.dmg[k] = 0;
    }
  }
}

// ── where things are on 흰부두 ──

/** 01: the wet envelope on the coast path just north of the dock. */
export const ENVELOPE = { x: 3, y: 16 };
/** 01: the mailbox in the fence of the red-roof house. */
export const RESIDENT_BOX = { x: 11, y: 4 };
/** The empty lot where Morae took letters on a crate; the mailbox, then the post office stand here (board 34). */
export const LOT = { x: 14, y: 2 };
export const MY_BOX = { x: 17, y: 3 };
export const MORAE = { x: 16, y: 4 };
/** 02: two pools in the salt by the coast path and the four marked tiles between them. */
export const POOLS: [number, number][] = [[5, 8], [5, 9], [10, 8], [10, 9]];
export const MARKED: [number, number][] = [[6, 9], [7, 9], [8, 9], [9, 9]];
export const SIGNPOST = { x: 4, y: 7 };
/** 03: the test buoy at sea and the warehouse it should face (east). */
export const TEST_BUOY = { x: 1, y: 1 };
export const BUOY_GOAL: Dir = 1;
export const WAREHOUSE = { x: 3, y: 0, w: 3, h: 2 };
/** Seconds for one oil barrel to float into the warehouse. */
export const BARREL_TIME = 1.5;

/** POST_PROP variants for Decor kind 'post'. The test buoy adds its facing: 4 + dir. */
export const POST_PROP = { mailbox: 0, myBox: 1, gull: 2, envelope: 3, testBuoy: 4 } as const;
const solidPost = (v: number) => v === POST_PROP.mailbox || v === POST_PROP.myBox || v >= POST_PROP.testBuoy;
export const postSolid = (o: Decor) => o.kind !== 'post' || solidPost(o.variant);

// ── 물때섬: a fixed 48 × 27 scene over the island painting (board 30, design/art/post-islands.png) ──

export const ISLE_W = 48;
export const ISLE_H = 27;
type Rect = { x: number; y: number; w: number; h: number };
const WALK: [number, number, number, number][] = [
  [9, 8, 21, 2], // the yard in front of the house and the north bank
  [26, 0, 3, 8], // the road north to the salt pans
  [29, 9, 18, 1], // the bank under the gate wheels
  [35, 8, 3, 1],
  [42, 8, 5, 1],
  [23, 10, 3, 6], // the bridge
  [8, 16, 25, 3], // the sand south of the canal
  [13, 19, 18, 3],
  [13, 22, 17, 2],
];
const walkMask = new Uint8Array(ISLE_W * ISLE_H);
for (const [x, y, w, h] of WALK) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) walkMask[j * ISLE_W + i] = 1;

export const ISLE = {
  arrive: { x: 24.5, y: 19.5 },
  /** Each gate's wheel or lamp-post handle on the north bank, and its x on the canal. */
  gates: [
    { x: 9, y: 7, w: 3, h: 2, canal: 10, name: '서쪽' },
    { x: 31, y: 7, w: 4, h: 2, canal: 33, name: '가운데' },
    { x: 38, y: 7, w: 3, h: 2, canal: 40, name: '동쪽' },
  ],
  bell: { x: 22, y: 10, w: 1, h: 1 } as Rect,
  stand: { x: 43, y: 8, w: 1, h: 1 } as Rect,
  canalY: 13,
};
walkMask[ISLE.stand.y * ISLE_W + ISLE.stand.x] = 0;

export function isleWalkable(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < ISLE_W && y < ISLE_H && walkMask[y * ISLE_W + x] === 1;
}

// ── progress ──

const kinds = (s: SimState) => Object.values(s.upgrades).filter((l) => l > 0).length;
/** The notebook opens with the first upgrade of any kind (GDD 33). */
export const notebookOpen = (s: SimState) => kinds(s) > 0;
export const isDone = (s: SimState, id: number) => s.post.done.includes(id);
export const stamps = (s: SimState) => s.post.done.length;
export const routeOpen = (s: SimState) => isDone(s, 1);

/** The mission the tracker shows: the island's while on it, else the one this player follows. */
export function trackedMission(w: World, me: Player): MissionId | null {
  if (me.at === 'tide') return isleMission(w.s);
  const id = me.track as MissionId;
  return id && !isDone(w.s, id) ? id : null;
}

/** Why a mission cannot start yet, or null (GDD 33: 01 at once, 02 and 03 after 01, 03 also after the first auto sale). */
export function missionLock(s: SimState, id: MissionId): string | null {
  if (!notebookOpen(s)) return '첫 강화 후';
  if (id === 1) return null;
  if (!isDone(s, 1)) return '첫 편지 배달 후';
  if (id === 3 && !s.stats.firstAutoSale) return '첫 자동 매출 후';
  // Each island goes practice, variation, synthesis (GDD 34).
  if (id === 26 && !isDone(s, 25)) return '바닷물 한 모금 후';
  if (id === 27 && !isDone(s, 26)) return '거꾸로 흐르는 편지 후';
  return null;
}
export const active = (s: SimState, id: MissionId) => !isDone(s, id) && !missionLock(s, id);

/** The mission 물때섬 is on now: the first not done, or null when all three are. */
export function isleMission(s: SimState): MissionId | null {
  if (!routeOpen(s)) return null;
  return ISLE_MISSIONS.find((id) => !isDone(s, id)) ?? null;
}

const tileAt = (s: SimState, x: number, y: number) => s.tile[y * s.w + x];
/** 02: marked tiles no longer salt. If they were dug before the letter came, that counts (GDD 33). */
export const dugMarked = (s: SimState) => MARKED.filter(([x, y]) => tileAt(s, x, y) !== T.Salt).length;
const pondsFull = (i: IsleState) => i.ponds[0] >= 1 - 1e-9 && i.ponds[1] >= 1 - 1e-9;

export interface Step {
  label: string;
  have: number;
  need: number;
  icon: string;
}

/** The checklist in the notebook (board 27). */
export function missionSteps(s: SimState, id: MissionId): Step[] {
  const done = isDone(s, id);
  const i = s.post.isle;
  const one = (ok: boolean) => (done || ok ? 1 : 0);
  switch (id) {
    case 1: return [
      { label: '부두에서 봉투 찾기', have: one(s.post.envelope), need: 1, icon: 'art/post-box.svg' },
      { label: '빨간 지붕 집에 배달', have: one(false), need: 1, icon: 'art/house-small-red.svg' },
    ];
    case 2: return [
      { label: '표시된 소금 긁기', have: done ? 4 : dugMarked(s), need: 4, icon: 'icons/rake.svg' },
      { label: '종이배 띄우기', have: one(false), need: 1, icon: 'icons/buoy.svg' },
    ];
    case 3: return [
      { label: '시험 부표를 창고로 돌리기', have: one(s.post.buoy === BUOY_GOAL), need: 1, icon: 'icons/buoy.svg' },
      { label: '창고에 기름통 보내기', have: done ? 2 : s.post.barrels, need: 2, icon: 'icons/box.svg' },
    ];
    case 25: return [{ label: '채운 염전', have: done ? 3 : i.pans.filter(Boolean).length, need: 3, icon: 'icons/wave.svg' }];
    case 26: return [
      { label: '2번 수문 닫기', have: one(!i.gates[1]), need: 1, icon: 'icons/gear.svg' },
      { label: '1번 수문에 종이배 보내기', have: one(false), need: 1, icon: 'icons/buoy.svg' },
    ];
    case 27: return [
      { label: '채운 못', have: done ? 2 : i.ponds.filter((v) => v >= 1 - 1e-9).length, need: 2, icon: 'icons/wave.svg' },
      { label: '썰물 한 번 견디기', have: one(false), need: 1, icon: 'icons/clock.svg' },
    ];
  }
}

/** One line and one bar for the tracker (boards 28, 30). */
export function missionBar(s: SimState, id: MissionId): Step {
  const steps = missionSteps(s, id);
  if (id === 1) return { label: '배달 단계', have: isDone(s, 1) ? 2 : s.post.envelope ? 1 : 0, need: 2, icon: '' };
  return steps.find((st) => st.have < st.need) ?? steps[steps.length - 1];
}

/** What to do next, in one sentence (boards 28, 30). */
export function missionHint(s: SimState, id: MissionId): string {
  if (isDone(s, id)) return '완료했어요. 소인을 받았어요.';
  const lock = missionLock(s, id);
  if (lock) return `${lock} 시작할 수 있어요.`;
  const i = s.post.isle;
  switch (id) {
    case 1: return s.post.envelope ? '빨간 지붕 집 앞의 우편함에 편지를 넣어 주세요.' : '부두 북쪽 해안길에 떨어진 젖은 봉투를 E로 주우세요.';
    case 2: return dugMarked(s) < 4 ? '해안길 옆 웅덩이 사이, 표시된 소금 4칸을 F로 긁어 물길을 이으세요.' : '웅덩이에서 E로 종이배를 띄우세요.';
    case 3: return s.post.buoy !== BUOY_GOAL ? '북서쪽 바다의 시험 부표를 E로 돌려 동쪽 창고를 향하게 하세요.' : '기름통이 창고로 떠가고 있어요.';
    case 25: {
      const open = i.gates.filter(Boolean).length;
      if (i.tide === 'high' && open) return '밀물이 열린 수문으로 들어오고 있어요. 다음 수문을 여세요.';
      if (open === 3) return '수문을 모두 예약했어요. 밀물을 기다리거나 다리 종을 울리세요.';
      if (open === 2) return '마지막 수문을 열어 염전 세 곳에 바닷물을 채우세요.';
      return '썰물에 1번 수문부터 차례로 열어 두세요. 밀물이 오면 염전이 채워져요.';
    }
    case 26:
      if (i.gates[1]) return '2번 수문을 닫아 종이배가 염전으로 빠지지 않게 하세요.';
      if (i.boat < 0) return i.gates[2] ? '3번 수문 옆 받침대에서 E로 종이배를 띄우세요.' : '3번 수문을 열고 옆 받침대에서 종이배를 띄우세요.';
      if (i.tide === 'high') return '밀물이라 종이배가 머물러요. 썰물을 기다리거나 다리 종을 울리세요.';
      if (!i.gates[0]) return '1번 수문을 열어 종이배를 받으세요.';
      return '종이배가 썰물을 타고 서쪽으로 흘러가요.';
    case 27:
      if (!pondsFull(i)) return i.tide === 'high' ? '1·2·3번을 모두 열어 양쪽 못에 밀물을 받으세요.' : '1·2·3번을 열어 두고 밀물을 기다리거나 종을 울리세요.';
      if (i.gates[1]) return '가운데 2번 수문을 닫아 물을 가두세요.';
      if (i.tide === 'high') return '다리 종을 울려 썰물로 넘기세요.';
      return i.held ? '못이 썰물을 견디고 있어요. 다리 종으로 확인하세요.' : '물이 빠졌어요. 다시 밀물에 채운 뒤 2번을 닫으세요.';
  }
}

// ── props on 흰부두 that come and go with the letters ──

/** Scenery the letters add to 흰부두, laid over the fixed village (boards 28, 34). */
export function postProps(s: SimState): Decor[] {
  const out: Decor[] = [];
  const add = (kind: Decor['kind'], x: number, y: number, w = 1, h = 1, variant = 0) => out.push({ kind, x, y, w, h, variant });
  const n = stamps(s);
  if (active(s, 1) && !s.post.envelope) add('post', ENVELOPE.x, ENVELOPE.y, 1, 1, POST_PROP.envelope);
  if (n >= 4) add('house', LOT.x, LOT.y, 3, 2, 0);
  else {
    add('crate', LOT.x, LOT.y + 1, 1, 1, 0);
    add('crate', LOT.x + 1, LOT.y + 1, 1, 1, 2);
  }
  if (n >= 1) add('post', MY_BOX.x, MY_BOX.y, 1, 1, POST_PROP.myBox);
  if (notebookOpen(s)) add('post', MORAE.x, MORAE.y, 1, 1, POST_PROP.gull);
  if (isDone(s, 2)) add('prop', SIGNPOST.x, SIGNPOST.y, 1, 1, 10);
  add('post', TEST_BUOY.x, TEST_BUOY.y, 1, 1, POST_PROP.testBuoy + s.post.buoy);
  add('house', WAREHOUSE.x, WAREHOUSE.y, WAREHOUSE.w, WAREHOUSE.h, 1);
  return out;
}

// ── interaction ──

export interface PostTarget {
  kind: 'envelope' | 'mailbox' | 'paperboat' | 'buoy' | 'workbench' | 'gate' | 'bell' | 'stand';
  x: number;
  y: number;
  w: number;
  h: number;
  /** Gate index, 0..2. */
  n?: number;
  text: string;
}

function distTo(px: number, py: number, r: Rect) {
  const dx = Math.max(r.x - px, 0, px - (r.x + r.w));
  const dy = Math.max(r.y - py, 0, py - (r.y + r.h));
  return Math.hypot(dx, dy);
}

/** Everything E could do for the post office where the player stands, nearest first is the caller's pick. */
function postTargets(s: SimState, p: Player): PostTarget[] {
  const out: PostTarget[] = [];
  if (p.at === 'tide') {
    const i = s.post.isle;
    ISLE.gates.forEach((g, n) => out.push({ kind: 'gate', ...g, n, text: `${n + 1}번 수문 ${i.gates[n] ? '닫기' : '열기'}` }));
    out.push({ kind: 'bell', ...ISLE.bell, text: `다리 종 울리기 · ${i.tide === 'low' ? '밀물로' : '썰물로'}` });
    if (isleMission(s) === 26 && i.boat < 0) out.push({ kind: 'stand', ...ISLE.stand, text: '종이배 띄우기' });
    return out;
  }
  if (active(s, 1) && !s.post.envelope) out.push({ kind: 'envelope', ...ENVELOPE, w: 1, h: 1, text: '젖은 봉투 줍기' });
  if (active(s, 1) && s.post.envelope) out.push({ kind: 'mailbox', ...RESIDENT_BOX, w: 1, h: 1, text: '젖은 편지 배달' });
  if (active(s, 2) && dugMarked(s) === 4) {
    const [[x0, y0]] = POOLS;
    out.push({ kind: 'paperboat', x: x0, y: y0, w: 1, h: 2, text: '종이배 띄우기' });
  }
  if (active(s, 3)) out.push({ kind: 'buoy', ...TEST_BUOY, w: 1, h: 1, text: '시험 부표 돌리기' });
  if (stamps(s) >= 4) out.push({ kind: 'workbench', ...LOT, w: 3, h: 2, text: '우편국 작업장' });
  return out;
}

/** The post-office thing in reach, nearest first, with its distance. */
export function findPostTarget(w: World, p: Player): { t: PostTarget; d: number } | null {
  let best: { t: PostTarget; d: number } | null = null;
  for (const t of postTargets(w.s, p)) {
    const d = distTo(p.x, p.y, t);
    if (d <= INTERACT_RANGE && (!best || d < best.d)) best = { t, d };
  }
  return best;
}

/** One mission done: its stamp, once (GDD 35). Players following it stop. */
export function complete(w: World, id: MissionId) {
  const { s } = w;
  if (isDone(s, id)) return;
  s.post.done.push(id);
  for (const p of s.players) if (p.track === id) p.track = 0;
  w.events.push({ type: 'stamp', id, count: stamps(s) });
  w.dirty = true; // the mailbox, the signpost or the post office may stand now
}

/** E for the post office: pick up, deliver, float, turn, open, ring (GDD 33, 34). */
export function postInteract(w: World, p: Player) {
  const { s } = w;
  const hit = findPostTarget(w, p);
  if (!hit) return;
  const t = hit.t;
  const i = s.post.isle;
  switch (t.kind) {
    case 'envelope':
      s.post.envelope = true;
      w.events.push({ type: 'pickup' });
      w.dirty = true;
      break;
    case 'mailbox':
      complete(w, 1);
      break;
    case 'paperboat':
      w.events.push({ type: 'paperBoat', path: [POOLS[1], ...MARKED, POOLS[3]] });
      complete(w, 2);
      break;
    case 'buoy':
      s.post.buoy = ((s.post.buoy + 1) % 4) as Dir;
      s.post.barrelT = 0;
      w.events.push({ type: 'buoyTurn', dir: s.post.buoy });
      break;
    case 'gate': {
      const n = t.n!;
      i.gates[n] = !i.gates[n];
      // 25 is the practice: out of order, only that gate shuts again (GDD 34).
      if (i.gates[n] && isleMission(s) === 25 && n > 0 && !i.gates[n - 1]) {
        i.gates[n] = false;
        w.events.push({ type: 'error', text: `${n}번 수문부터 차례로 열어요. ${n + 1}번은 다시 닫았어요.` });
        break;
      }
      w.events.push({ type: 'gate', n, open: i.gates[n] });
      flowIsle(w, 0);
      break;
    }
    case 'bell':
      turnTide(w, true);
      break;
    case 'stand':
      if (!i.gates[2]) {
        w.events.push({ type: 'error', text: '3번 수문을 먼저 열어요. 종이배는 3번에서 출발해요.' });
        break;
      }
      i.boat = ISLE.gates[2].canal;
      w.events.push({ type: 'boat', launched: true });
      break;
    case 'workbench':
      break; // the workshop is a window; changing gear is its own command
  }
}

export function track(p: Player, id: number) {
  if (id && !MISSION_IDS.includes(id as MissionId)) return;
  p.track = p.track === id ? 0 : id;
}

/** Sail between 흰부두's dock and 물때섬 (GDD 34). Coming home lands on the dock. */
export function sail(w: World, p: Player, to: 'main' | 'tide', home: { x: number; y: number }) {
  const { s } = w;
  if (p.at === to) return;
  if (to === 'tide' && !routeOpen(s)) {
    w.events.push({ type: 'error', text: '첫 편지를 배달하면 물때섬 항로가 열려요.' });
    return;
  }
  p.at = to;
  const pos = to === 'tide' ? ISLE.arrive : home;
  p.x = pos.x;
  p.y = pos.y;
  p.face = to === 'tide' ? 0 : 1;
  p.moveX = p.moveY = 0;
  p.scraping = false;
  w.events.push({ type: 'sail', pid: p.id, to });
}

/**
 * Put on or take off a piece of gear at the workbench, free (GDD 35). With every slot taken the last one
 * is swapped. Taking off the post bag moves what no longer fits to the recovery box (GDD 36).
 */
export function equip(w: World, key: GearKey, capacity: () => number) {
  const { s } = w;
  const g = s.post.gear;
  const slots = gearSlots(stamps(s));
  if (!slots) {
    w.events.push({ type: 'error', text: '소인 4개를 모으면 우편국에서 장비를 달 수 있어요.' });
    return;
  }
  if (g.includes(key)) g.splice(g.indexOf(key), 1);
  else {
    if (g.length >= slots) g.splice(slots - 1, 1);
    g.push(key);
  }
  const cap = capacity();
  for (const p of s.players) {
    let over = p.inv.salt + p.inv.brick - cap;
    for (const item of ['salt', 'brick'] as const) {
      const n = Math.min(over, p.inv[item]);
      if (n <= 0) continue;
      p.inv[item] -= n;
      s.recovery[item] += n;
      over -= n;
    }
  }
  w.events.push({ type: 'equip', key, on: g.includes(key) });
}

// ── 물때섬 tides and water (GDD 34) ──

/** The tide turns, by time or by the bridge bell. 27 is judged as a low tide ends. */
export function turnTide(w: World, bell: boolean) {
  const { s } = w;
  const i = s.post.isle;
  const ending = i.tide;
  i.tide = ending === 'low' ? 'high' : 'low';
  i.left = TIDE_TIME;
  if (ending === 'low' && isleMission(s) === 27 && i.held && pondsFull(i)) complete(w, 27);
  i.held = i.tide === 'low' && pondsFull(i) && !i.gates[1];
  w.events.push({ type: 'tide', high: i.tide === 'high', bell });
  flowIsle(w, 0);
}

/**
 * Water through the gates. High tide: pan n fills once gates 1..n are open, a pond fills while its own gate
 * and the centre gate are open. Low tide: the ponds drain through an open centre gate. Pans stay filled.
 */
function flowIsle(w: World, dt: number) {
  const { s } = w;
  const i = s.post.isle;
  const g = i.gates;
  if (i.tide === 'high') {
    for (let n = 0; n < 3; n++) {
      if (!i.pans[n] && g.slice(0, n + 1).every(Boolean)) {
        i.pans[n] = true;
        w.events.push({ type: 'pan', n });
      }
    }
    if (g[1]) {
      if (g[0]) i.ponds[0] = Math.min(1, i.ponds[0] + dt / 3);
      if (g[2]) i.ponds[1] = Math.min(1, i.ponds[1] + dt / 3);
    }
  } else if (g[1]) {
    // An open centre at low tide lets the ponds out, and the 27 attempt starts over.
    i.ponds[0] = Math.max(0, i.ponds[0] - dt / 3);
    i.ponds[1] = Math.max(0, i.ponds[1] - dt / 3);
    i.held = false;
  }
  if (i.tide === 'low' && !pondsFull(i)) i.held = false;
  if (isleMission(s) === 25 && i.pans.every(Boolean)) complete(w, 25);
}

/** 26: the paper boat rides the ebb west and the flood east, at 3 tiles a second. */
function moveBoat(w: World, dt: number) {
  const { s } = w;
  const i = s.post.isle;
  if (i.boat < 0) return;
  if (isleMission(s) !== 26) {
    i.boat = -1;
    return;
  }
  const [g1, g2, g3] = ISLE.gates;
  const before = i.boat;
  i.boat = i.tide === 'low' ? Math.max(g1.canal, i.boat - 3 * dt) : Math.min(g3.canal, i.boat + 3 * dt);
  if (before > g2.canal && i.boat <= g2.canal && i.gates[1]) {
    i.boat = -1;
    w.events.push({ type: 'boat', launched: false });
    w.events.push({ type: 'error', text: '2번 수문이 열려 있어 종이배가 염전으로 빨려 들어갔어요. 2번을 닫고 다시 띄워요.' });
    return;
  }
  if (i.boat <= g1.canal + 1e-9 && i.gates[0]) {
    i.boat = -1;
    complete(w, 26);
  }
}

/** One tick of letters and islands: barrels float in, tides turn while someone is on the island. */
export function postTick(w: World, dt = TICK) {
  const { s } = w;
  const post = s.post;
  if (active(s, 3) && post.buoy === BUOY_GOAL) {
    post.barrelT += dt;
    if (post.barrelT >= BARREL_TIME - 1e-9) {
      post.barrelT = 0;
      post.barrels++;
      w.events.push({ type: 'barrel', n: post.barrels });
      if (post.barrels >= 2) complete(w, 3);
    }
  }
  if (!s.players.some((p) => p.at === 'tide')) return; // nobody there: the puzzle waits (GDD 36)
  const i = post.isle;
  i.left = Math.round((i.left - dt) * 1000) / 1000;
  if (i.left <= 1e-9) turnTide(w, false);
  flowIsle(w, dt);
  moveBoat(w, dt);
}

// ── markers and the 길잡이 path ──

/** Where the tracked mission wants the player next, in the coordinates of the place it is in. */
export function markerOf(s: SimState, id: MissionId): (Rect & { at: 'main' | 'tide' }) | null {
  if (!active(s, id)) return null;
  const i = s.post.isle;
  const gate = (n: number) => ({ ...ISLE.gates[n], at: 'tide' as const });
  const bell = { ...ISLE.bell, at: 'tide' as const };
  switch (id) {
    case 1: return s.post.envelope ? { ...RESIDENT_BOX, w: 1, h: 1, at: 'main' } : { ...ENVELOPE, w: 1, h: 1, at: 'main' };
    case 2: {
      const left = MARKED.find(([x, y]) => tileAt(s, x, y) === T.Salt);
      return left ? { x: left[0], y: left[1], w: 1, h: 1, at: 'main' } : { x: POOLS[0][0], y: POOLS[0][1], w: 1, h: 2, at: 'main' };
    }
    case 3: return { ...TEST_BUOY, w: 1, h: 1, at: 'main' };
    case 25: {
      const n = i.gates.findIndex((g) => !g);
      return n >= 0 ? gate(n) : bell;
    }
    case 26:
      if (i.gates[1]) return gate(1);
      if (!i.gates[2] && i.boat < 0) return gate(2);
      if (i.boat < 0) return { ...ISLE.stand, at: 'tide' };
      if (!i.gates[0]) return gate(0);
      return i.tide === 'high' ? bell : null;
    case 27: {
      if (!pondsFull(i)) {
        const n = i.gates.findIndex((g) => !g);
        return n >= 0 ? gate(n) : bell;
      }
      return i.gates[1] ? gate(1) : bell;
    }
  }
}

/**
 * The shortest walk from the player's tile to a tile from which the marker is within reach (the 길잡이, GDD 35).
 * Breadth-first over walkable tiles; null when there is no way or no need.
 */
export function guidePath(p: Player, m: Rect, walk: (x: number, y: number) => boolean, w: number, h: number): [number, number][] | null {
  const sx = Math.floor(p.x);
  const sy = Math.floor(p.y);
  const near = (x: number, y: number) => distTo(x + 0.5, y + 0.5, m) <= INTERACT_RANGE;
  if (near(sx, sy)) return null;
  const prev = new Int32Array(w * h).fill(-2);
  const start = sy * w + sx;
  prev[start] = -1;
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const k = queue[qi];
    const x = k % w;
    const y = (k - x) / w;
    if (near(x, y)) {
      const out: [number, number][] = [];
      for (let c = k; c !== -1; c = prev[c]) out.push([c % w, Math.floor(c / w)]);
      return out.reverse();
    }
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nk = ny * w + nx;
      if (prev[nk] !== -2 || !walk(nx, ny)) continue;
      prev[nk] = k;
      queue.push(nk);
    }
  }
  return null;
}

/** Walking speed is the same on the island; boots count there too. */
export const speedOf = (s: SimState) => walkSpeed(s.upgrades);
