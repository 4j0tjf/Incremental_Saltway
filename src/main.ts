import { BUILD, BUILD_ORDER, GOALS, ITEM_NAME, scrapeWidth, TICK, UPGRADE_ORDER, upgradeLock, UPGRADES, type BuildKind } from './sim/data';
import { deserialize, SAVE_KEY, serialize } from './sim/save';
import { applyCommands, step, targetTile, type Command } from './sim/step';
import { T, type Dir, type World } from './sim/types';
import { canPlace, createWorld, diagnose, DIR_NAME, findInteract, goalStep, idx } from './sim/world';
import { drawMinimap, placeLabel } from './render/minimap';
import { Renderer, VIEW_H, VIEW_W, type BuildCursor } from './render/renderer';
import { loadArt, type Icons } from './render/sprites';
import { createAuth, type Account } from './net/auth';
import { Sfx } from './ui/audio';
import {
  clearNotices, LINE, notice, renderChart, renderComplete, renderDock, renderFactory, renderGuide, renderKeys, renderPause, renderSheet, show, tickNotices, updateHud,
  type DockSale, type Mode, type PauseRow,
} from './ui/hud';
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
let dockSel = 0;
let dockSale: DockSale = { amount: 0, salt: 0, brick: 0, gave: 0 };
let pauseSel = 0;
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
  show('sheet', m === 'build');
  show('goal', m === 'play');
  // One centred window, styled per mode (boards 05, 11, 12, 18, 19).
  const windowed = m === 'factory' || m === 'dock' || m === 'pause' || m === 'guide' || m === 'chart' || m === 'complete';
  document.getElementById('modal')!.className = `frame ${m}${windowed ? '' : ' hidden'}`;
  if (m !== 'build') cursor = null;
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
  if (mode === 'dock') renderDock(world, dockSel, dockSale);
  if (mode === 'pause') renderPause(pauseRows(), pauseSel, true);
  if (mode === 'guide') renderGuide();
  if (mode === 'complete') renderComplete(world, 1);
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
        if (e.n) renderer.pop(world, e.k, `소금 +${e.n}`);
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
      case 'full': notice('warn', '짐이 가득 참', '부두로 돌아가 E로 하역하세요. 허리띠를 사면 짐이 5칸 늘어요.', { icon: 'box' }); sfx.play('error'); break;
      case 'width': notice('info', e.narrow ? '한 칸 긁기' : `넓게 긁기 · ${e.width}칸`, e.narrow ? '좁은 수로를 낼 때 써요. V로 다시 넓혀요.' : '', { icon: 'rake', ms: 1800 }); break;
      case 'sale':
        sales.push({ t: world.s.time, amount: e.amount });
        sfx.play('sale');
        if (!e.auto) dockSale = { ...dockSale, amount: dockSale.amount + e.amount, salt: dockSale.salt + (e.salt ?? 0), brick: dockSale.brick + (e.brick ?? 0) };
        break;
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
        // Move on to the next recommended upgrade (GDD 22).
        if (mode === 'dock') dockSel = recommended(UPGRADE_ORDER.indexOf(e.key) + 1);
        writeSave();
        break;
      case 'error': notice('warn', e.text, ''); sfx.play('error'); break;
      case 'firstAuto': notice('ok', '목표 달성', e.text); sfx.play('bell'); break;
      case 'goal': notice('ok', '목표 달성', GOALS[e.index - 1]); break;
      case 'win': sfx.play('bell'); writeSave(); setMode('complete'); break;
    }
  }
}

/**
 * The shop's pick: from `from` on, the first upgrade not owned yet, else the first that can still go up.
 * Opening the shop starts at the top, so the first trade lands on speed (GDD 22).
 */
function recommended(from = 0): number {
  const u = world.s.upgrades;
  const n = UPGRADE_ORDER.length;
  const order = Array.from({ length: n }, (_, i) => (from + i) % n);
  const ok = (i: number) => u[UPGRADE_ORDER[i]] < UPGRADES[UPGRADE_ORDER[i]].max && !upgradeLock(u, UPGRADE_ORDER[i]);
  return order.find((i) => ok(i) && !u[UPGRADE_ORDER[i]]) ?? order.find(ok) ?? dockSel;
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
    notice('ok', `소금 ${p.inv.salt}개 모음`, `${dir}쪽 부두에서 E로 팔면 예상 ${st.have.toLocaleString('ko-KR')}원`, { icon: 'anchor', ms: 5000 });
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

// ── keyboard ──
const MOVE: Record<string, [number, number]> = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

function pauseAction(id: PauseRow['id']) {
  if (id === 'resume') setMode('play');
  if (id === 'guide') setMode('guide');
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
        const t = findInteract(world, world.s.players[0]);
        if (t?.kind === 'dock') {
          // Board 11: sell the whole bag at once, then show what it came to and the upgrades.
          dockSale = { amount: 0, salt: 0, brick: 0, gave: 0 };
          const delivered = world.s.stats.delivered;
          queue.push({ t: 'sell', pid: PID });
          dockSel = recommended();
          setMode('dock');
          dockSale.gave = world.s.stats.delivered - delivered;
          refreshPanels();
        } else if (t) queue.push({ t: 'interact', pid: PID });
      }
      if (code === 'KeyV') queue.push({ t: 'width', pid: PID });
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
      if (code === 'Tab') setMode('chart');
      break;
    }
    case 'chart':
      if (code === 'Tab' || code === 'Escape') setMode('play');
      break;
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
    case 'dock': {
      // Two columns of cards (board 37): up and down move a row, left and right a column.
      const n = UPGRADE_ORDER.length;
      if (code === 'ArrowUp' || code === 'KeyW') dockSel = (dockSel + n - 2) % n;
      if (code === 'ArrowDown' || code === 'KeyS') dockSel = (dockSel + 2) % n;
      if (code === 'ArrowLeft' || code === 'KeyA') dockSel = (dockSel + n - 1) % n;
      if (code === 'ArrowRight' || code === 'KeyD') dockSel = (dockSel + 1) % n;
      if (code === 'KeyE' && !e.repeat) {
        queue.push({ t: 'buy', pid: PID, key: UPGRADE_ORDER[dockSel] });
        flushPaused();
      }
      if (code === 'Escape') setMode('play');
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
  renderer.render(world, pos, t, a, {
    building: mode === 'build',
    play: mode === 'play',
    cursor: mode === 'build' ? cursor : null,
    mark,
    interact: mode === 'play' ? findInteract(world, world.s.players[0]) : null,
    me: PID,
    // Solo play shows no name tags (board 02); the arrival shows mine for a moment (board 23).
    names: [now < namesUntil ? account?.nickname ?? '' : ''],
  });
  while (sales.length && sales[0].t < world.s.time - 60) sales.shift();
  updateHud(world, sales.reduce((n, x) => n + x.amount, 0));
  renderKeys(mode, held.has('KeyF'), mode === 'play' ? widthLabel() : null);
  tickNotices();
  if (mode === 'dock' || mode === 'factory' || mode === 'chart') refreshPanels();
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
