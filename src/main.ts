import { BUILD, BUILD_ORDER, GOALS, ITEM_NAME, TICK, UPGRADE_ORDER, UPGRADES, type BuildKind } from './sim/data';
import { deserialize, SAVE_KEY, serialize } from './sim/save';
import { applyCommands, step, targetTile, type Command } from './sim/step';
import type { Dir, World } from './sim/types';
import { canPlace, createWorld, diagnose, findInteract } from './sim/world';
import { Renderer, VIEW_H, VIEW_W, type BuildCursor } from './render/renderer';
import { loadArt, type Icons } from './render/sprites';
import { Sfx } from './ui/audio';
import { LINE, renderDock, renderFactory, renderKeys, renderMenu, renderSheet, show, toast, updateHud, type MenuItem, type Mode } from './ui/hud';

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
const PID = 1;

function readSave() {
  try {
    return deserialize(localStorage.getItem(SAVE_KEY));
  } catch {
    return null;
  }
}
function writeSave() {
  try {
    localStorage.setItem(SAVE_KEY, serialize(world));
  } catch {
    /* storage may be unavailable; the game still runs */
  }
}

let saved = readSave();
let world: World = saved?.world ?? createWorld();
let mode: Mode = 'menu';
let menuSel = 0;
let menuMsg = '';
let confirmNew = false;
let cursor: BuildCursor | null = null;
let buildKind: BuildKind = 'intake';
let buildDir: Dir = 3;
let factorySel = 0;
let dockSel = 0;
let dockSummary = '';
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

// ── menu ──
function menuItems(): MenuItem[] {
  const items: MenuItem[] = [];
  if (saved) items.push({ id: 'continue', title: '이어하기', sub: '이 기기에 저장한 흰부두에서 계속합니다.', icon: 'dock' });
  items.push({ id: 'new', title: saved ? '혼자 하기 · 새로 시작' : '혼자 하기', sub: '흰부두에서 처음부터 시작합니다.', icon: 'hammer' });
  items.push({ id: 'coop', title: '협동 군도 만들기', sub: '2~4인 협동은 알파 단계에서 열립니다.', icon: 'anchor', off: true });
  items.push({ id: 'join', title: '초대로 참가', sub: '초대 코드 입력은 알파 단계에서 열립니다.', icon: 'chart', off: true });
  return items;
}

function startGame(fresh: boolean) {
  if (fresh) {
    world = createWorld();
    writeSave();
    saved = readSave();
  }
  prev = world.s.players.map((p) => ({ x: p.x, y: p.y }));
  setMode('play');
  if (fresh) toast('부두 옆 소금층을 F로 긁어 보세요. 긁은 자리는 물길이 됩니다.', 'big');
}

// ── modes ──
function setMode(m: Mode) {
  if (mode === 'play' && m !== 'play') {
    queue.push({ t: 'input', pid: PID, mx: 0, my: 0, scrape: false });
    flushPaused();
    lastInput = '';
  }
  mode = m;
  show('menu', m === 'menu');
  show('sheet', m === 'build');
  show('goal', m !== 'build' && m !== 'menu' && m !== 'chart');
  show('modal', m === 'factory' || m === 'dock');
  show('pausebox', m === 'pause');
  if (m !== 'build') cursor = null;
  refreshPanels();
}

/** While a solo menu is open time stands still, so commands apply at once (GDD 8). */
function flushPaused() {
  if (!queue.length) return;
  applyCommands(world, queue.splice(0));
  handleEvents();
}

function openBuild() {
  const p = world.s.players[0];
  const t = targetTile(world, p);
  const kind = buildKind;
  cursor = { kind, x: t ? t.x : Math.floor(p.x), y: t ? t.y : Math.floor(p.y), dir: buildDir, ok: false };
  setMode('build');
}

function refreshPanels() {
  if (mode === 'menu') renderMenu(menuItems(), menuSel, menuMsg);
  if (mode === 'build' && cursor) {
    const r = canPlace(world, cursor.kind, cursor.x, cursor.y);
    cursor.ok = r.ok;
    renderSheet(world, cursor, r.reason, r.cost);
  }
  if (mode === 'factory') renderFactory(world, factorySel);
  if (mode === 'dock') renderDock(world, dockSel, dockSummary);
}

// ── events from the simulation → sound and messages ──
function handleEvents() {
  for (const e of world.events) {
    switch (e.type) {
      case 'hit': sfx.play('hit'); renderer.burst(world, e.k, 'hit'); break;
      case 'break':
        sfx.play('break');
        renderer.burst(world, e.k, 'break');
        if (e.n) renderer.pop(world, e.k, `소금 +${e.n}`);
        break;
      case 'water':
        sfx.play('water');
        renderer.burst(world, e.k, 'water');
        if (!toldWater) toast('바닷물이 새 수로로 흘러듭니다. 물 위에서는 뗏목을 탑니다.');
        toldWater = true;
        break;
      case 'full': toast('짐이 가득 찼어요. 부두로 돌아가 E로 하역하세요.', 'err'); sfx.play('error'); break;
      case 'sale':
        sales.push({ t: world.s.time, amount: e.amount });
        sfx.play('sale');
        if (!e.auto) toast(`판매 +${e.amount.toLocaleString('ko-KR')}원`);
        break;
      case 'deliver': if (mode === 'dock') toast(`벽돌 ${e.count}장 납품`); break;
      case 'take': toast(`${ITEM_NAME[e.item]} ${e.count}개를 받았어요.`); break;
      case 'deposit': toast(`${ITEM_NAME[e.item]} ${e.count}개를 넣었어요.`); break;
      case 'built': toast(`${BUILD[e.kind].name} 설치`); sfx.play('build'); writeSave(); break;
      case 'demolished': toast(`철거 · ${e.refund.toLocaleString('ko-KR')}원 환불`); writeSave(); break;
      case 'bought': toast(`${UPGRADES[e.key].name} ${e.level}단계`); sfx.play('build'); writeSave(); break;
      case 'error': toast(e.text, 'err'); sfx.play('error'); break;
      case 'firstAuto': toast('첫 자동 매출! 손을 떼도 공장이 돈을 법니다.', 'big'); sfx.play('bell'); break;
      case 'goal': toast(`목표 달성 · ${GOALS[e.index - 1]}`, 'big'); break;
      case 'win': toast('갈대만 수문이 열렸어요! 흰부두 복구 완료', 'big'); sfx.play('bell'); writeSave(); break;
    }
  }
  world.events.length = 0;
}

// ── keyboard ──
const MOVE: Record<string, [number, number]> = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

addEventListener('keydown', (e) => {
  sfx.unlock();
  if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat && e.code === 'Tab') return;
  held.add(e.code);
  const code = e.code;
  if (code === 'KeyM' && !e.repeat) {
    sfx.muted = !sfx.muted;
    toast(sfx.muted ? '소리 끔' : '소리 켬');
    return;
  }
  switch (mode) {
    case 'menu': {
      const items = menuItems();
      if (code === 'ArrowUp' || code === 'KeyW') menuSel = (menuSel + items.length - 1) % items.length;
      if (code === 'ArrowDown' || code === 'KeyS') menuSel = (menuSel + 1) % items.length;
      if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'KeyW' || code === 'KeyS') {
        confirmNew = false;
        menuMsg = '';
      }
      if ((code === 'KeyE' || code === 'Enter') && !e.repeat) {
        const it = items[menuSel];
        if (it.off) menuMsg = '협동은 알파 단계에서 열립니다. 지금은 혼자 하기만 됩니다.';
        else if (it.id === 'continue') startGame(false);
        else if (saved && !confirmNew) {
          confirmNew = true;
          menuMsg = '저장된 흰부두를 지우고 새로 시작합니다. E를 한 번 더 누르세요.';
        } else startGame(true);
      }
      break;
    }
    case 'play': {
      if (e.repeat) break;
      if (code === 'KeyE') {
        const t = findInteract(world, world.s.players[0]);
        if (t?.kind === 'dock') {
          const before = world.s.money;
          const delivered = world.s.stats.delivered;
          queue.push({ t: 'sell', pid: PID });
          setMode('dock');
          const got = world.s.money - before;
          const gave = world.s.stats.delivered - delivered;
          dockSummary = got || gave ? `${gave ? `벽돌 ${gave}장 납품 · ` : ''}판매 +${got.toLocaleString('ko-KR')}원` : '팔 짐이 없어요. 소금을 긁어 오세요.';
          refreshPanels();
        } else if (t) queue.push({ t: 'interact', pid: PID });
      }
      if (code === 'KeyB') openBuild();
      if (code === 'KeyQ') {
        // Open on the stage the trouble is next to, else on the press (boards 05, 06).
        const problem = diagnose(world);
        factorySel = problem?.link === 1 ? 2 : 1;
        setMode('factory');
      }
      if (code === 'Space') setMode('pause');
      if (code === 'Tab') setMode('chart');
      break;
    }
    case 'chart':
      if (code === 'Tab' || code === 'Escape') setMode('play');
      break;
    case 'build': {
      if (!cursor) break;
      const mv = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code as 'KeyW'];
      if (mv) {
        const def = BUILD[cursor.kind];
        cursor.x = Math.max(0, Math.min(world.s.w - def.w, cursor.x + mv[0]));
        cursor.y = Math.max(0, Math.min(world.s.h - def.h, cursor.y + mv[1]));
      }
      const digit = /^Digit([1-5])$/.exec(code);
      if (code === 'ArrowLeft' || code === 'ArrowRight' || digit) {
        const i = BUILD_ORDER.indexOf(cursor.kind);
        const next = digit ? Number(digit[1]) - 1 : (i + (code === 'ArrowRight' ? 1 : BUILD_ORDER.length - 1)) % BUILD_ORDER.length;
        cursor.kind = buildKind = BUILD_ORDER[next];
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
      const n = UPGRADE_ORDER.length;
      if (code === 'ArrowUp' || code === 'KeyW') dockSel = (dockSel + n - 1) % n;
      if (code === 'ArrowDown' || code === 'KeyS') dockSel = (dockSel + 1) % n;
      if (code === 'KeyE' && !e.repeat) {
        queue.push({ t: 'buy', pid: PID, key: UPGRADE_ORDER[dockSel] });
        flushPaused();
      }
      if (code === 'Escape') setMode('play');
      refreshPanels();
      break;
    }
    case 'pause':
      if (code === 'Space' && !e.repeat) setMode('play');
      break;
  }
});
addEventListener('keyup', (e) => held.delete(e.code));
addEventListener('blur', () => {
  held.clear();
  if (mode === 'play') setMode('pause');
});
// Inside an embedded frame keys only arrive after a click; take focus and unlock sound on the first one.
addEventListener('pointerdown', () => {
  window.focus();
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
  if (document.hidden && mode !== 'menu') writeSave();
});
addEventListener('pagehide', () => {
  if (mode !== 'menu') writeSave();
});

// ── loop: fixed 100 ms simulation, interpolated drawing ──
function frame(now: number) {
  const dt = Math.min(1, (now - lastFrame) / 1000);
  lastFrame = now;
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
  } else acc = 0;
  const a = mode === 'play' ? acc / TICK : 1;
  const pos = world.s.players.map((p, i) => ({ x: prev[i].x + (p.x - prev[i].x) * a, y: prev[i].y + (p.y - prev[i].y) * a }));
  const t = now / 1000;
  if (mode === 'build' && cursor) cursor.ok = canPlace(world, cursor.kind, cursor.x, cursor.y).ok;
  renderer.render(world, pos, t, a, {
    building: mode === 'build',
    chart: mode === 'chart',
    play: mode === 'play',
    cursor: mode === 'build' ? cursor : null,
    mark,
    interact: mode === 'play' ? findInteract(world, world.s.players[0]) : null,
    me: PID,
  });
  while (sales.length && sales[0].t < world.s.time - 60) sales.shift();
  updateHud(world, sales.reduce((n, x) => n + x.amount, 0));
  renderKeys(mode, held.has('KeyF'));
  if (mode === 'dock' || mode === 'factory') refreshPanels();
  requestAnimationFrame(frame);
}

// Debug hook for automated checks: ?debug exposes the world.
if (new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, { saltway: { get world() { return world; }, queue, step, flush: flushPaused } });
}

void document.fonts?.load('13px Galmuri11').catch(() => undefined);
stage.focus();
setMode('menu');
requestAnimationFrame(frame);
