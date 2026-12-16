import { BUILD, BUILD_ORDER, GOALS, ITEM_NAME, scrapeWidth, TICK, unitPrice, UPGRADES, type BuildKind } from './sim/data';
import { AREA_MAX, areaInfo, clampArea, MODS, SALE_TIERS, type Area } from './sim/market';
import { deserialize, SAVE_KEY, serialize } from './sim/save';
import { applyCommands, step, targetTile, type Command } from './sim/step';
import { T, type Building, type Dir, type Player, type World } from './sim/types';
import { canPlace, capacity, createWorld, diagnose, DIR_NAME, findInteract, goalStep, idx, type InteractTarget } from './sim/world';
import {
  active, findPostTarget, GEAR, GEAR_LIST, gearSlots, isDone, MISSIONS, notebookOpen, routeOpen, stamps, STAMP_TOTAL, type PostTarget,
} from './sim/post';
import { notebookEntries, renderGear, renderIsles, renderNotebook, renderRebuild, updatePostHud } from './ui/post';
import { drawMinimap, placeLabel } from './render/minimap';
import { Renderer, VIEW_H, VIEW_W, type BuildCursor } from './render/renderer';
import { loadArt, type Icons } from './render/sprites';
import { createAuth, type Account } from './net/auth';
import { Sfx } from './ui/audio';
import {
  clearNotices, keycap, LINE, notice, renderChart, renderComplete, renderFactory, renderGuide, renderKeys, renderPause, renderSheet, set, show, tickNotices, updateHud,
  won, type Mode, type PauseRow,
} from './ui/hud';
import { newShop, recommendedUpgrade, renderShop, shopMove, shopPress, shopTab, type DockSale, type ShopState } from './ui/shop';
import { LoginScreen } from './ui/login';

const ICON_NAMES = ['anchor', 'bolt', 'box', 'brick', 'buoy', 'chart', 'clock', 'coin', 'dock', 'factory', 'flag', 'gear', 'hammer', 'press', 'pump', 'rake', 'salt', 'wave'];
const icons: Icons = {};
for (const n of ICON_NAMES) {
  const img = new Image();
  img.src = `icons/${n}.svg`;
  icons[n] = img;
}
loadArt('art/');

const stage = document.getElementById('stage')!;
const fit = () => document.documentElement.style.setProperty('--s', String(Math.min(innerWidth / VIEW_W, innerHeight / VIEW_H)));
addEventListener('resize', fit);
fit();

const renderer = new Renderer(document.getElementById('view') as HTMLCanvasElement, icons);
const sfx = new Sfx();
const auth = createAuth();
const PID = 1;

// ── account and save: one save per account on this device (GDD 23) ──
let account: Account | null = null;
const saveKey = () => `${SAVE_KEY}.${account?.id ?? 'guest'}`;

function readSave() {
  try {
    return deserialize(localStorage.getItem(saveKey()));
  } catch {
    return null;
  }
}
function writeSave() {
  if (!account) return;
  try {
    localStorage.setItem(saveKey(), serialize(world));
  } catch {
    /* storage may be unavailable; the game still runs */
  }
}

let world: World = createWorld();
let mode: Mode = 'login';
let cursor: BuildCursor | null = null;
let buildKind: BuildKind = 'intake';
let buildDir: Dir = 3;
let factorySel = 0;
let shop: ShopState = newShop('dock');
/** The last walk into the dock, and when (sim seconds): the shop shows it if it is recent (board 39). */
let lastDock: { sale: DockSale; at: number } | null = null;
/** Picking a work area (board 44): the cursor and the first corner once set. */
let areaPick: { x: number; y: number; corner: { x: number; y: number } | null } | null = null;
/** Periodic and worker sales are told as 5-second sums (GDD 37). */
const saleSums: Record<'sale' | 'crew', { salt: number; amount: number; since: number }> = {
  sale: { salt: 0, amount: 0, since: -1 }, crew: { salt: 0, amount: 0, since: -1 },
};
/** The bottom key guide; on by default, kept per account on this device (GDD 23, board 18). */
let hints = true;
const hintsKey = () => `saltway.keys.${account?.id ?? 'guest'}`;
let pauseSel = 0;
let notebookSel = 0;
let islesSel = 0;
let gearSel = 0;
let mark: { id: number; until: number } | null = null;
const queue: Command[] = [];
const held = new Set<string>();
let lastInput = '';
let prev = world.s.players.map((p) => ({ x: p.x, y: p.y }));
let acc = 0;
let lastFrame = performance.now();
let lastSave = performance.now();
const sales: { t: number; amount: number }[] = [];
let toldWater = false;
const toldSprings = new Set<number>();
let lastProblem = '';
let lastCheck = 0;
let lastSession = performance.now();
let namesUntil = 0;

const login = new LoginScreen(auth, enterGame);

/** Straight into the game once signed in and named (board 23): the last save on this device, or a new start. */
function enterGame(a: Account) {
  account = a;
  try {
    hints = localStorage.getItem(hintsKey()) !== '0';
  } catch {
    hints = true;
  }
  const saved = readSave();
  world = saved?.world ?? createWorld();
  prev = world.s.players.map((p) => ({ x: p.x, y: p.y }));
  toldWater = world.s.stats.removed > 0;
  toldSprings.clear();
  lastProblem = diagnose(world)?.notice.title ?? '';
  stage.classList.remove('login');
  namesUntil = performance.now() + 4000;
  setMode('play');
  notice('ok', `${a.nickname} 님, 환영합니다!`, saved ? '흰부두로 돌아왔어요.' : '흰부두에 도착했어요.', { icon: 'anchor', ms: 3600 });
  if (!saved) notice('info', '첫 작업', '부두 옆 소금층을 F로 길게 긁어 소금 10개를 모아 보세요.', { icon: 'rake', ms: 6000 });
}

/** Back to the login screen: save this account's district first (GDD 23, board 18). */
async function leaveGame(message = '') {
  writeSave();
  setMode('login');
  clearNotices();
  account = null;
  stage.classList.add('login');
  if (!message) await auth.logout();
  await login.start(message);
}

// ── modes ──
function setMode(m: Mode) {
  if (mode === 'play' && m !== 'play') {
    queue.push({ t: 'input', pid: PID, mx: 0, my: 0, scrape: false });
    flushPaused();
    lastInput = '';
  }
  mode = m;
  show('sheet', m === 'build' || m === 'area');
  show('side', m === 'play');
  // One centred window, styled per mode (boards 05, 11, 12, 18, 19, 27, 29, 34, 35).
  const windowed = ['factory', 'shop', 'pause', 'guide', 'chart', 'complete', 'notebook', 'isles', 'rebuild', 'gear'].includes(m);
  document.getElementById('modal')!.className = `frame ${m}${windowed ? '' : ' hidden'}`;
  if (m !== 'build') cursor = null;
  if (m !== 'area') areaPick = null;
  refreshPanels();
}

/** While a solo window is open time stands still, so commands apply at once (GDD 8). */
function flushPaused() {
  if (!queue.length) return;
  applyCommands(world, queue.splice(0));
  handleEvents();
}

function openBuild() {
  const p = world.s.players[0];
  const t = targetTile(world, p);
  const kind = buildKind;
  cursor = { kind, x: t ? t.x : Math.floor(p.x), y: t ? t.y : Math.floor(p.y), dir: buildDir, ok: false, reason: '' };
  setMode('build');
}

function pauseRows(): PauseRow[] {
  return [
    { id: 'resume', title: '계속하기', sub: '흰부두로 돌아갑니다.', right: 'Space', icon: 'anchor' },
    { id: 'guide', title: '키 안내', sub: '이동 · 채집 · 건설 · 공장', right: '보기', icon: 'chart' },
    { id: 'hints', title: '하단 조작 안내', sub: '화면 아래에 지금 쓸 수 있는 키를 보여 줍니다.', right: hints ? '켜짐' : '꺼짐', icon: 'flag' },
    { id: 'sound', title: '소리', sub: '효과음과 배경 음악', right: `${sfx.muted ? '꺼짐' : '켜짐'}　M`, icon: 'wave' },
    { id: 'keys', title: '키 바꾸기', sub: '기본 키 배치', right: '준비 중', icon: 'gear', off: true },
    { id: 'quit', title: '저장 후 나가기', sub: '현재 군도를 저장하고 로그아웃합니다.', right: '나가기', icon: 'dock' },
  ];
}

function refreshPanels() {
  if (mode === 'build' && cursor) {
    const r = canPlace(world, cursor.kind, cursor.x, cursor.y);
    cursor.ok = r.ok;
    cursor.reason = r.reason;
    renderSheet(world, cursor, r.cost);
  }
  if (mode === 'factory') renderFactory(world, factorySel);
  if (mode === 'shop') renderShop(world, shop, me());
  if (mode === 'area') renderArea();
  if (mode === 'pause') renderPause(pauseRows(), pauseSel, true);
  if (mode === 'guide') renderGuide();
  if (mode === 'complete') renderComplete(world, 1);
  if (mode === 'notebook') renderNotebook(world, notebookSel, me());
  if (mode === 'isles') renderIsles(world, islesSel, me());
  if (mode === 'rebuild') renderRebuild(world);
  if (mode === 'gear') renderGear(world, gearSel);
  if (mode === 'chart') {
    const p = world.s.players[0];
    renderChart(world, [{ name: account?.nickname ?? '나', where: placeLabel(world, p.x, p.y) }], true);
    const c = document.getElementById('minimap') as HTMLCanvasElement | null;
    if (c) drawMinimap(c, world, world.s.players, icons);
  }
}

/** A new canal tile next to a salt spring: the sea has reached it (board 20). */
function springAt(k: number): number {
  const { s } = world;
  const x = k % s.w;
  const y = Math.floor(k / s.w);
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < s.w && ny < s.h && s.tile[idx(s, nx, ny)] === T.Spring) return idx(s, nx, ny);
  }
  return -1;
}

const me = (): Player => world.s.players.find((p) => p.id === PID) ?? world.s.players[0];

function rectDist(p: Player, b: Building) {
  const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.w));
  const dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.h));
  return Math.hypot(dx, dy);
}

/** What E does here: a building's action or the post office's, whichever is nearer (GDD 33). */
function currentAction(): { b: InteractTarget; post: PostTarget | null } {
  const p = me();
  const b = findInteract(world, p);
  const post = findPostTarget(world, p);
  if (post && (!b || post.d <= rectDist(p, b.b))) return { b: null, post: post.t };
  return { b, post: null };
}

/** Open the notebook on the letter this player follows, else the first one that can start (board 27). */
function openNotebook() {
  const list = notebookEntries(world);
  const p = me();
  const i = list.indexOf(p.track as never);
  notebookSel = i >= 0 ? i : Math.max(0, list.findIndex((id) => active(world.s, id)));
  setMode('notebook');
}

// ── events from the simulation → sound and notices ──
function handleEvents() {
  // Take the events first: a handler can change mode, which flushes queued commands and lands here again.
  const events = world.events.splice(0);
  for (const e of events) {
    switch (e.type) {
      case 'hit': sfx.play('hit'); renderer.burst(world, e.k, 'hit'); break;
      case 'break':
        sfx.play('break');
        renderer.burst(world, e.k, 'break');
        // Where it went, as moved: the bag, the recovery box or both (GDD 9); 결정's extra with a star (GDD 38).
        if (e.n) {
          const boxed = e.boxed ?? 0;
          const parts = [e.n > boxed ? `소금 +${e.n - boxed}` : '', boxed ? `회수함 +${boxed}` : ''].filter(Boolean);
          renderer.pop(world, e.k, parts.join(' · ') + (e.bonus ? ` ★${e.bonus}` : ''));
        }
        break;
      case 'water': {
        sfx.play('water');
        renderer.burst(world, e.k, 'water');
        const spring = springAt(e.k);
        if (spring >= 0 && !toldSprings.has(spring)) {
          toldSprings.add(spring);
          notice('info', '새 수로 개통', '염천까지 물이 이어졌어요.');
        } else if (!toldWater) notice('info', '새 수로 개통', '바닷물이 들어와요. 물 위에서는 뗏목을 타요.');
        toldWater = true;
        break;
      }
      case 'full': {
        // Once per filling, no warning sound: the rake keeps going and the overflow goes to the box (GDD 9).
        if (e.pid !== PID) break;
        const s = world.s;
        const p = s.players.find((q) => q.id === PID);
        const sale = s.market.sale && p?.sell.on ? ` · 정기 판매 ${Math.max(0, Math.ceil((p?.sell.left ?? 0) - 1e-6))}초` : '';
        notice('info', `내 짐 ${capacity(s)}/${capacity(s)} · 계속 채집 가능`, `넘친 소금은 회수함으로${sale}`, { icon: 'box', ms: 4200 });
        break;
      }
      case 'width': notice('info', e.narrow ? '한 칸 긁기' : `넓게 긁기 · ${e.width}칸`, e.narrow ? '좁은 수로를 낼 때 써요. V로 다시 넓혀요.' : '', { icon: 'rake', ms: 1800 }); break;
      case 'sale': {
        if (e.amount) sales.push({ t: world.s.time, amount: e.amount });
        if (e.source === 'dock') {
          sfx.play('sale');
          if (e.pid !== PID) break;
          const sale = { amount: e.amount, salt: e.salt ?? 0, brick: e.brick ?? 0, gave: e.gave ?? 0, unit: unitPrice(world.s.upgrades) };
          lastDock = { sale, at: world.s.time };
          const what: string[] = [];
          if (sale.salt) what.push(`소금 ${sale.salt}개`);
          if (sale.brick) what.push(`벽돌 ${sale.brick}장`);
          const title = sale.amount ? `부두 판매 · ${what.join(' · ')} +${won(sale.amount)}` : '부두 납품';
          notice('ok', title, sale.gave ? `벽돌 ${sale.gave}장 공공 납품` : '', { icon: 'coin', ms: 2600 });
        } else if (e.source === 'sale' || e.source === 'crew') {
          const sum = saleSums[e.source];
          if (sum.since < 0) sum.since = world.s.time;
          sum.salt += e.salt ?? 0;
          sum.amount += e.amount;
          if (e.source === 'crew') renderer.coin(world, e.worker ?? 0);
        }
        break;
      }
      case 'firstSale':
        notice('info', 'E 상점 열기 · U 현장 상점', '부두 안에서는 E, 어디서든 U로 강화하고 고용해요.', { icon: 'coin', ms: 7000 });
        break;
      case 'saleTier': {
        const t = SALE_TIERS[e.tier - 1];
        notice('ok', `${t.name} · ${e.tier}단계`, `${t.period}초마다 내 짐의 소금을 팔아요.`, { icon: 'coin' });
        sfx.play('build');
        writeSave();
        break;
      }
      case 'hired':
        notice('ok', `염전 일꾼 ${e.count}마리 고용`, `모두 ${e.total}마리 · 처음에는 혼합으로 떨어진 소금부터 주워요.`, { icon: 'coin' });
        sfx.play('build');
        writeSave();
        break;
      case 'role': sfx.play('hit'); break;
      case 'area': notice('ok', '작업 구역 지정', `채취 가능 ${e.tiles}칸 · 채취와 혼합 일꾼이 파요.`, { icon: 'chart' }); writeSave(); break;
      case 'areaDry': notice('info', '작업 구역이 비었어요', 'U → 염전 일꾼에서 새 구역을 지정하세요.', { icon: 'chart', key: 'U', ms: 5000 }); break;
      case 'mod': {
        const d = MODS[e.line];
        if (e.bought) notice('ok', `${d.tiers[e.tier - 1][0]} · ${d.name} ${e.tier}단계`, d.tiers[e.tier - 1][1], { icon: `art/rake-${e.line}.svg`, ms: 4000 });
        else notice('info', `${d.name} 장착`, d.pitch, { icon: `art/rake-${e.line}.svg`, ms: 2400 });
        sfx.play(e.bought ? 'bell' : 'build');
        writeSave();
        break;
      }
      case 'rake': renderer.rakeFx(world, e.line, e.k); break;
      case 'echo': renderer.rakeFx(world, 'echo', e.k); break;
      case 'take': notice('info', `${ITEM_NAME[e.item]} ${e.count}개 받음`, '', { icon: e.item }); break;
      case 'deposit': notice('info', `${ITEM_NAME[e.item]} ${e.count}개 넣음`, '', { icon: e.item }); break;
      case 'built': {
        notice('ok', `${BUILD[e.kind].name} 설치`, `잔액 ${world.s.money.toLocaleString('ko-KR')}원`, { icon: 'hammer' });
        const b = world.d.byId.get(e.id);
        if (b) renderer.dust(b);
        sfx.play('build');
        writeSave();
        break;
      }
      case 'demolished': notice('info', '철거', `${e.refund.toLocaleString('ko-KR')}원 환불`, { icon: 'hammer' }); writeSave(); break;
      case 'bought':
        notice('ok', `${UPGRADES[e.key].name} ${e.level}단계`, UPGRADES[e.key].per, { icon: 'coin' });
        sfx.play('build');
        // The first trade moves on to the periodic sale (GDD 23); later the focus stays, so E again buys the next level (boards 51, 52).
        if (mode === 'shop' && world.s.goal <= 1 && !world.s.market.sale) {
          shop.tab = 'sale';
          shop.sel = 0;
        }
        writeSave();
        break;
      case 'error': notice('warn', e.text, ''); sfx.play('error'); break;
      case 'firstAuto':
        notice('ok', '목표 달성', e.text);
        sfx.play('bell');
        if (isDone(world.s, 1)) notice('info', '창고지기 진의 편지가 왔어요', '우편 수첩에서 「불 꺼진 창고」를 읽어 보세요.', { icon: 'art/post-mail.svg', key: 'J', ms: 6000 });
        break;
      case 'goal': notice('ok', '목표 달성', GOALS[e.index - 1]); break;
      case 'win': sfx.play('bell'); writeSave(); setMode('complete'); break;
      case 'notebook':
        notice('ok', '우편 수첩이 열렸어요', '배달부 모래의 편지를 J로 읽어 보세요.', { icon: 'art/post-mail.svg', key: 'J', ms: 7000 });
        break;
      case 'stamp': {
        const m = MISSIONS[e.id as keyof typeof MISSIONS];
        sfx.play('bell');
        notice('ok', `소인 ${e.count} / ${STAMP_TOTAL}`, `${m.title} 완료 · ${m.reward}`, { icon: 'art/post-stamp.svg', ms: 5000 });
        if (e.id === 1) notice('info', '물때섬 항로가 열렸어요', '해도에서 곁섬으로 출항해요. 새 편지도 왔어요.', { icon: 'chart', key: 'Tab', ms: 7000 });
        writeSave();
        // Four stamps raise the post office (board 34).
        if (e.count === 4 && mode === 'play') setMode('rebuild');
        break;
      }
      case 'pickup':
        sfx.play('sale');
        notice('info', '젖은 봉투를 주웠어요', '빨간 지붕 집 우편함에 넣어 주세요.', { icon: 'art/post-mail.svg' });
        break;
      case 'paperBoat': sfx.play('water'); renderer.paperBoat(e.path, performance.now() / 1000); break;
      case 'buoyTurn':
        sfx.play('build');
        notice('info', `시험 부표 · ${DIR_NAME[e.dir]}쪽`, e.dir === 1 ? '기름통이 창고로 떠가요.' : '창고는 부표 동쪽이에요.', { icon: 'buoy', ms: 2000 });
        break;
      case 'barrel': sfx.play('sale'); notice('ok', `기름통 ${e.n} / 2 도착`, '', { icon: 'box', ms: 1800 }); break;
      case 'gate': sfx.play('build'); notice('info', `${e.n + 1}번 수문 ${e.open ? '열림' : '닫힘'}`, '', { icon: 'gear', ms: 1500 }); break;
      case 'tide':
        if (e.bell) renderer.ring(performance.now() / 1000);
        sfx.play(e.bell ? 'bell' : 'water');
        notice('info', e.high ? '밀물' : '썰물', e.high ? '열린 수문으로 바닷물이 들어와요.' : '바닷물이 서쪽으로 빠져요.', { icon: 'wave', ms: 2600 });
        break;
      case 'pan': sfx.play('water'); notice('ok', `염전 ${e.n + 1} 채움`, '', { icon: 'wave', ms: 2200 }); break;
      case 'boat': if (e.launched) notice('info', '종이배를 띄웠어요', '썰물에 서쪽으로 흘러가요.', { icon: 'buoy', ms: 2200 }); break;
      case 'sail':
        if (e.pid === PID) {
          prev = world.s.players.map((p) => ({ x: p.x, y: p.y }));
          notice('ok', e.to === 'tide' ? '물때섬 도착' : '흰부두 귀항', e.to === 'tide' ? '다리 손잡이에서 E로 수문을 열어요.' : '공장은 그동안에도 돌아갔어요.', { icon: 'anchor', ms: 3600 });
        }
        writeSave();
        break;
      case 'equip':
        notice('ok', `${GEAR[e.key].name} ${e.on ? '장착' : '해제'}`, e.on ? GEAR[e.key].effect : '', { icon: 'gear', ms: 3000 });
        writeSave();
        break;
    }
  }
}

/** The moment enough salt is in hand, point at the dock and the sale it will make (GDD 8). */
let lastStage = '';
function watchFirstGoal() {
  const p = world.s.players[0];
  const st = goalStep(world, p);
  const stage = st ? `${world.s.goal}:${st.stage}` : '';
  if (st?.stage === 'sell' && lastStage.endsWith(':collect')) {
    const dock = world.s.buildings.find((b) => b.kind === 'dock')!;
    const dx = dock.x + dock.w / 2 - p.x;
    const dy = dock.y + dock.h / 2 - p.y;
    const dir = DIR_NAME[Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0];
    notice('ok', `소금 ${p.inv.salt}개 모음`, `${dir}쪽 부두의 동전 무늬 칸에 들어가면 예상 +${won(st.have)}`, { icon: 'anchor', ms: 5000 });
  }
  lastStage = stage;
}

/** The V label in the key bar: the width now, or nothing before the range upgrade. */
function widthLabel(): string | null {
  const p = world.s.players[0];
  return world.s.upgrades.range ? `폭 ${scrapeWidth(world.s.upgrades, p.narrow)}칸` : null;
}

/** A new stop in the factory raises one warning banner; Q shows it again (board 20). */
function watchFactory(now: number) {
  if (now - lastCheck < 1000) return;
  lastCheck = now;
  const p = diagnose(world);
  const key = p ? `${p.notice.title}|${p.notice.text}` : '';
  if (p && key !== lastProblem) notice('warn', p.notice.title, p.notice.text, { key: 'Q' });
  lastProblem = key;
}

/** With a server PC, an ended session sends the player back to sign in, progress saved (GDD 23). */
async function watchSession(now: number) {
  if (auth.kind !== 'server' || now - lastSession < 60000) return;
  lastSession = now;
  const me = await auth.me();
  if (!me.ok && me.code === 'unauthorized' && mode !== 'login') void leaveGame('로그인이 끝났어요. 진행은 저장했어요. 다시 로그인하세요.');
}

/** E at the dock or U anywhere: the shop on the upgrades, the trip's sale on top if it is recent (boards 38, 39). */
function openShop(from: ShopState['from']) {
  const recent = lastDock && world.s.time - lastDock.at < 30 ? lastDock.sale : null;
  shop = newShop(from, recent);
  shop.sel = recommendedUpgrade(world);
  // The first trade: speed first, then the periodic sale (GDD 23).
  const st = goalStep(world, me());
  if (st?.key === 'sale') shop.tab = 'sale';
  setMode('shop');
}

/** Board 44: from the shop's 구역 지정 to a cursor on the map, starting at the player's feet or the current area. */
function openArea() {
  const p = me();
  const a = world.s.market.area;
  setMode('area');
  areaPick = a ? { x: a.x, y: a.y, corner: null } : { x: Math.floor(p.x), y: Math.floor(p.y), corner: null };
  refreshPanels();
}

/** The rectangle between the first corner and the cursor, or the cursor alone before the first E. */
function pickedArea(): Area | null {
  if (!areaPick) return null;
  const c = areaPick.corner ?? { x: areaPick.x, y: areaPick.y };
  const x = Math.min(c.x, areaPick.x);
  const y = Math.min(c.y, areaPick.y);
  return clampArea(world.s, { x, y, w: Math.abs(c.x - areaPick.x) + 1, h: Math.abs(c.y - areaPick.y) + 1 });
}

/** The area preview panel (board 44): size, diggable tiles, skipped ones, and where the sea will come in. */
function renderArea() {
  const a = pickedArea();
  if (!a || !areaPick) return;
  const info = areaInfo(world.s, a);
  const step = areaPick.corner ? '두 번째 모서리' : '첫 모서리';
  set('sheet', `<h2><img src="icons/flag.svg" alt="">작업 구역</h2>
    <div class="kv"><span>지금 고를 곳</span><b>${step}</b></div>
    <div class="kv"><span>선택 크기</span><b>${a.w} × ${a.h}칸</b></div>
    <div class="kv"><span>채취 가능</span><b>${info.dig}칸</b></div>
    <div class="kv"><span>보호 대상</span><b>${info.guarded}칸</b></div>
    <div class="kv"><span>새 물길</span><b>${info.wet.length}칸</b></div>
    <div class="note">물결 표시는 채취 후 물이 들어오는 길입니다. × 표시는 건너뜁니다. 최대 ${AREA_MAX} × ${AREA_MAX}칸.</div>
    <div class="btn go ${areaPick.corner && info.dig ? '' : 'off'}">${keycap('E')}${areaPick.corner ? '이 구역으로 확정' : '여기를 첫 모서리로'}</div>`);
}

/** Periodic and worker sales: one notice per source every five seconds of play (GDD 37). */
function tellSales() {
  for (const src of ['sale', 'crew'] as const) {
    const sum = saleSums[src];
    if (sum.since < 0 || world.s.time - sum.since < 5 - 1e-6) continue;
    if (sum.amount) notice('info', `${src === 'sale' ? '정기 판매' : '일꾼 판매'} · 소금 ${sum.salt}개 +${won(sum.amount)}`, '', { icon: 'coin', ms: 2400 });
    saleSums[src] = { salt: 0, amount: 0, since: -1 };
  }
}

// ── keyboard ──
const MOVE: Record<string, [number, number]> = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

function pauseAction(id: PauseRow['id']) {
  if (id === 'resume') setMode('play');
  if (id === 'guide') setMode('guide');
  if (id === 'hints') {
    hints = !hints;
    try {
      localStorage.setItem(hintsKey(), hints ? '1' : '0');
    } catch {
      /* the choice lasts this session */
    }
    refreshPanels();
  }
  if (id === 'sound') {
    sfx.muted = !sfx.muted;
    refreshPanels();
  }
  if (id === 'quit') void leaveGame();
}

addEventListener('keydown', (e) => {
  // The login screen owns the keyboard: Tab, Space and letters go to its fields.
  if (mode === 'login') return;
  sfx.unlock();
  if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat && e.code === 'Tab') return;
  held.add(e.code);
  const code = e.code;
  if (code === 'KeyM' && !e.repeat) {
    sfx.muted = !sfx.muted;
    notice('info', sfx.muted ? '소리 끔' : '소리 켬', '', { icon: 'wave', ms: 1500 });
    refreshPanels();
    return;
  }
  switch (mode) {
    case 'play': {
      if (e.repeat) break;
      if (code === 'KeyE') {
        const act = currentAction();
        const t = act.b;
        if (act.post?.kind === 'workbench') {
          gearSel = Math.max(0, GEAR_LIST.findIndex((g) => g.key && !world.s.post.gear.includes(g.key)));
          setMode('gear');
        } else if (act.post) queue.push({ t: 'post', pid: PID });
        else if (t?.kind === 'dock') openShop('dock');
        else if (t) queue.push({ t: 'interact', pid: PID });
      }
      if (code === 'KeyU') {
        if (world.s.market.opened) openShop('field');
        else notice('info', '아직 현장 상점이 없어요', '부두의 동전 무늬 칸에 한 번 들어가 팔면 U로 어디서든 열려요.', { icon: 'coin' });
      }
      if (code === 'KeyV') queue.push({ t: 'width', pid: PID });
      if (code === 'KeyJ') {
        if (notebookOpen(world.s)) openNotebook();
        else notice('info', '아직 우편 수첩이 없어요', '부두 상점에서 첫 강화를 사면 열려요.', { icon: 'art/post-mail.svg' });
      }
      if (code === 'KeyB' && me().at === 'tide') {
        notice('info', '섬에서는 짓지 않아요', '건설은 흰부두에서 해요.', { icon: 'hammer' });
        break;
      }
      if (code === 'KeyB') openBuild();
      if (code === 'KeyQ') {
        // Open on the stage the trouble is next to, else on the press (boards 05, 06).
        const problem = diagnose(world);
        factorySel = problem?.link === 1 ? 2 : 1;
        setMode('factory');
      }
      if (code === 'Space' || code === 'Escape') {
        pauseSel = 0;
        setMode('pause');
      }
      if (code === 'Tab') {
        islesSel = 0;
        setMode(me().at === 'tide' ? 'isles' : 'chart');
      }
      break;
    }
    case 'chart':
      // Tab goes on to the side islands once a route is open (GDD 34).
      if (code === 'Tab' && routeOpen(world.s)) {
        islesSel = 0;
        setMode('isles');
      } else if (code === 'Tab' || code === 'Escape') setMode('play');
      break;
    case 'isles': {
      if (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowRight' || code === 'KeyD') islesSel ^= 1;
      if (code === 'ArrowUp' || code === 'KeyW' || code === 'ArrowDown' || code === 'KeyS') islesSel ^= 2;
      if (code === 'KeyE' && !e.repeat) {
        if (islesSel === 0 && routeOpen(world.s)) {
          queue.push({ t: 'sail', pid: PID, to: me().at === 'tide' ? 'main' : 'tide' });
          setMode('play');
          break;
        }
        notice('info', '아직 닫힌 항로예요', '해당 항구의 첫 편지를 배달하면 열려요.', { icon: 'chart' });
        sfx.play('error');
      }
      if (code === 'Tab') {
        setMode('chart');
        break;
      }
      if (code === 'Escape') {
        setMode('play');
        break;
      }
      refreshPanels();
      break;
    }
    case 'notebook': {
      const list = notebookEntries(world);
      const n = list.length;
      if (code === 'ArrowUp' || code === 'KeyW') notebookSel = (notebookSel + n - 1) % n;
      if (code === 'ArrowDown' || code === 'KeyS') notebookSel = (notebookSel + 1) % n;
      if (code === 'KeyE' && !e.repeat) {
        const id = list[notebookSel];
        if (active(world.s, id)) {
          queue.push({ t: 'track', pid: PID, id });
          flushPaused();
          if (me().track === id) notice('ok', '의뢰 추적', MISSIONS[id].title, { icon: 'art/pin.svg', ms: 2000 });
        } else sfx.play('error');
      }
      if (code === 'Escape' || (code === 'KeyJ' && !e.repeat)) {
        setMode('play');
        break;
      }
      refreshPanels();
      break;
    }
    case 'rebuild':
      if (code === 'KeyE' && !e.repeat) {
        gearSel = 0;
        setMode('gear');
      } else if (code === 'Escape') setMode('play');
      break;
    case 'gear': {
      const n = GEAR_LIST.length;
      if (code === 'ArrowLeft' || code === 'KeyA') gearSel = (gearSel + n - 1) % n;
      if (code === 'ArrowRight' || code === 'KeyD') gearSel = (gearSel + 1) % n;
      if (code === 'ArrowUp' || code === 'KeyW') gearSel = (gearSel + n - 3) % n;
      if (code === 'ArrowDown' || code === 'KeyS') gearSel = (gearSel + 3) % n;
      if (code === 'KeyE' && !e.repeat) {
        const g = GEAR_LIST[gearSel];
        if (g.key && g.stamps <= stamps(world.s) && gearSlots(stamps(world.s))) {
          queue.push({ t: 'equip', pid: PID, key: g.key });
          flushPaused();
        } else sfx.play('error');
      }
      if (code === 'Escape') {
        setMode('play');
        break;
      }
      refreshPanels();
      break;
    }
    case 'complete':
      if (code === 'Tab') setMode('chart');
      if (code === 'Escape') setMode('play');
      break;
    case 'build': {
      if (!cursor) break;
      const mv = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[code as 'KeyW'];
      if (mv) {
        const def = BUILD[cursor.kind];
        cursor.x = Math.max(0, Math.min(world.s.w - def.w, cursor.x + mv[0]));
        cursor.y = Math.max(0, Math.min(world.s.h - def.h, cursor.y + mv[1]));
      }
      const digit = /^Digit([1-5])$/.exec(code);
      if (digit) {
        cursor.kind = buildKind = BUILD_ORDER[Number(digit[1]) - 1];
        const def = BUILD[cursor.kind];
        cursor.x = Math.min(cursor.x, world.s.w - def.w);
        cursor.y = Math.min(cursor.y, world.s.h - def.h);
      }
      if (code === 'KeyR') cursor.dir = buildDir = ((cursor.dir + 1) % 4) as Dir;
      if (code === 'KeyE' && !e.repeat) {
        queue.push({ t: 'build', pid: PID, kind: cursor.kind, x: cursor.x, y: cursor.y, dir: cursor.dir });
        flushPaused();
      }
      if (code === 'KeyX' && !e.repeat) {
        queue.push({ t: 'demolish', pid: PID, x: cursor.x, y: cursor.y });
        flushPaused();
      }
      if (code === 'Escape' || (code === 'KeyB' && !e.repeat)) setMode('play');
      refreshPanels();
      break;
    }
    case 'factory': {
      // The production line: intake → press → shipper (boards 05, 06).
      const n = LINE.length;
      if (code === 'ArrowLeft' || code === 'KeyA') factorySel = (factorySel + n - 1) % n;
      if (code === 'ArrowRight' || code === 'KeyD') factorySel = (factorySel + 1) % n;
      if (code === 'KeyE') {
        const problem = diagnose(world);
        const id = problem?.mark || world.s.buildings.find((b) => b.kind === LINE[factorySel])?.id;
        if (id) {
          mark = { id, until: performance.now() / 1000 + 5 };
          setMode('play');
          break;
        }
      }
      if (code === 'Escape' || code === 'KeyQ') setMode('play');
      refreshPanels();
      break;
    }
    case 'shop': {
      if (shop.typing !== null) {
        // 직접 입력: digits, Backspace, E or Enter to keep, Esc to drop (board 41).
        const digit = /^(?:Digit|Numpad)(\d)$/.exec(code);
        if (digit && shop.typing.length < 3) shop.typing += digit[1];
        if (code === 'Backspace') shop.typing = shop.typing.slice(0, -1);
        if ((code === 'KeyE' || code === 'Enter') && !e.repeat) {
          queue.push({ t: 'saleKeep', pid: PID, n: Math.min(capacity(world.s), Number(shop.typing || '0')) });
          shop.typing = null;
          flushPaused();
        }
        if (code === 'Escape') shop.typing = null;
        refreshPanels();
        break;
      }
      // ← → tabs, ↑ ↓ items, E buys (board 39).
      if (code === 'ArrowLeft' || code === 'KeyA') shopTab(shop, -1);
      if (code === 'ArrowRight' || code === 'KeyD') shopTab(shop, 1);
      if (code === 'ArrowUp' || code === 'KeyW') shopMove(shop, -1);
      if (code === 'ArrowDown' || code === 'KeyS') shopMove(shop, 1);
      if (code === 'KeyE' && !e.repeat) {
        const r = shopPress(world, shop, me());
        if (r && 'cmd' in r) {
          queue.push(r.cmd);
          flushPaused();
        } else if (r && 'area' in r) {
          openArea();
          break;
        } else if (r && 'error' in r) sfx.play('error');
      }
      if (code === 'Escape' || (code === 'KeyU' && !e.repeat && shop.from === 'field')) {
        setMode('play');
        break;
      }
      refreshPanels();
      break;
    }
    case 'area': {
      if (!areaPick) break;
      const mv = MOVE[code];
      if (mv) {
        areaPick.x = Math.max(0, Math.min(world.s.w - 1, areaPick.x + mv[0]));
        areaPick.y = Math.max(0, Math.min(world.s.h - 1, areaPick.y + mv[1]));
        // The second corner stays within 12 tiles of the first.
        const c = areaPick.corner;
        if (c) {
          areaPick.x = Math.max(c.x - AREA_MAX + 1, Math.min(c.x + AREA_MAX - 1, areaPick.x));
          areaPick.y = Math.max(c.y - AREA_MAX + 1, Math.min(c.y + AREA_MAX - 1, areaPick.y));
        }
      }
      if ((code === 'KeyE' || code === 'Enter') && !e.repeat) {
        if (!areaPick.corner) areaPick.corner = { x: areaPick.x, y: areaPick.y };
        else {
          const a = pickedArea()!;
          if (areaInfo(world.s, a).dig) {
            queue.push({ t: 'area', pid: PID, area: a });
            flushPaused();
            shop.tab = 'crew';
            setMode('shop');
            break;
          }
          notice('warn', '채취할 소금이 없어요', '소금층이 있는 곳을 골라 주세요.', { icon: 'chart' });
          sfx.play('error');
        }
      }
      if (code === 'Escape') {
        if (areaPick.corner) areaPick.corner = null;
        else {
          setMode('shop');
          break;
        }
      }
      refreshPanels();
      break;
    }
    case 'pause': {
      const rows = pauseRows();
      if (code === 'ArrowUp' || code === 'KeyW') pauseSel = (pauseSel + rows.length - 1) % rows.length;
      if (code === 'ArrowDown' || code === 'KeyS') pauseSel = (pauseSel + 1) % rows.length;
      if ((code === 'KeyE' || code === 'Enter') && !e.repeat && !rows[pauseSel].off) pauseAction(rows[pauseSel].id);
      else if ((code === 'Space' || code === 'Escape') && !e.repeat) setMode('play');
      else refreshPanels();
      break;
    }
    case 'guide':
      if (code === 'Escape' || code === 'Enter' || code === 'KeyE' || code === 'Space') setMode('pause');
      break;
  }
});
addEventListener('keyup', (e) => held.delete(e.code));
addEventListener('blur', () => {
  held.clear();
  if (mode === 'play') {
    pauseSel = 0;
    setMode('pause');
  }
});
// Inside an embedded frame keys only arrive after a click; take focus and unlock sound on the first one.
addEventListener('pointerdown', () => {
  if (mode !== 'login') window.focus();
  sfx.unlock();
});

function sendHeldInput() {
  let mx = 0;
  let my = 0;
  for (const code of held) {
    const m = MOVE[code];
    if (m) {
      mx += m[0];
      my += m[1];
    }
  }
  const scrape = held.has('KeyF');
  const key = `${Math.sign(mx)},${Math.sign(my)},${scrape}`;
  if (key !== lastInput) {
    queue.push({ t: 'input', pid: PID, mx, my, scrape });
    lastInput = key;
  }
}

// ── save on leave ──
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode !== 'login') writeSave();
});
addEventListener('pagehide', () => {
  if (mode !== 'login') writeSave();
});

// ── loop: fixed 100 ms simulation, interpolated drawing ──
function frame(now: number) {
  const dt = Math.min(1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (mode === 'login') {
    requestAnimationFrame(frame);
    return;
  }
  if (mode === 'play') {
    sendHeldInput();
    acc += dt;
    while (acc >= TICK) {
      prev = world.s.players.map((p) => ({ x: p.x, y: p.y }));
      step(world, queue.splice(0));
      acc -= TICK;
      handleEvents();
    }
    if (now - lastSave > 30000) {
      writeSave();
      lastSave = now;
    }
    watchFactory(now);
    watchFirstGoal();
    tellSales();
  } else acc = 0;
  void watchSession(now);
  const a = mode === 'play' ? acc / TICK : 1;
  const pos = world.s.players.map((p, i) => ({ x: prev[i].x + (p.x - prev[i].x) * a, y: prev[i].y + (p.y - prev[i].y) * a }));
  const t = now / 1000;
  if (mode === 'build' && cursor) {
    const r = canPlace(world, cursor.kind, cursor.x, cursor.y);
    cursor.ok = r.ok;
    cursor.reason = r.reason;
  }
  const act = mode === 'play' ? currentAction() : { b: null, post: null };
  renderer.render(world, pos, t, a, {
    building: mode === 'build',
    play: mode === 'play',
    cursor: mode === 'build' ? cursor : null,
    mark,
    area: areaPick ? { cursor: { x: areaPick.x, y: areaPick.y }, rect: pickedArea(), info: pickedArea() ? areaInfo(world.s, pickedArea()!) : null } : null,
    interact: act.b,
    post: act.post,
    me: PID,
    // Solo play shows no name tags (board 02); the arrival shows mine for a moment (board 23).
    names: [now < namesUntil ? account?.nickname ?? '' : ''],
  });
  while (sales.length && sales[0].t < world.s.time - 60) sales.shift();
  updateHud(world, sales.reduce((n, x) => n + x.amount, 0));
  updatePostHud(world, me());
  const keyCtx = {
    notebook: notebookOpen(world.s), isle: me().at === 'tide', route: routeOpen(world.s),
    field: world.s.market.opened, dock: me().inDock, corner: !!areaPick?.corner,
  };
  renderKeys(mode, held.has('KeyF'), mode === 'play' && !keyCtx.isle ? widthLabel() : null, keyCtx);
  // With the guide off only the trigger marks stay; the pause menu keeps its keys so it can be turned back on.
  show('keys', hints || mode === 'pause');
  tickNotices();
  if (mode === 'shop' || mode === 'factory' || mode === 'chart') refreshPanels();
  requestAnimationFrame(frame);
}

// Debug hook for automated checks: ?debug exposes the world and the signed-in account.
if (new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, { saltway: { get world() { return world; }, get mode() { return mode; }, queue, step, flush: flushPaused } });
}

void document.fonts?.load('13px Galmuri11').catch(() => undefined);
stage.classList.add('login');
void login.start();
requestAnimationFrame(frame);
