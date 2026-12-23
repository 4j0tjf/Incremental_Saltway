import { BUILD, BUILD_ORDER, GOALS, ITEM_NAME, scrapeWidth, TICK, UPGRADE_ORDER, UPGRADES, type BuildKind } from './sim/data';
import { AREA_MAX, areaInfo, clampArea, MODS, SALE_TIERS, type Area } from './sim/market';
import { deserialize, SAVE_KEY, serialize } from './sim/save';
import { applyCommands, movePlayer, step, targetTile, type Command } from './sim/step';
import { T, type Building, type Dir, type Player, type World } from './sim/types';
import { canPlace, capacity, createWorld, diagnose, DIR_NAME, findInteract, goalStep, idx, invTotal, type InteractTarget } from './sim/world';
import {
  active, findPostTarget, GEAR, GEAR_LIST, gearSlots, isDone, MISSIONS, notebookOpen, routeOpen, stamps, STAMP_TOTAL, type PostTarget,
} from './sim/post';
import { notebookEntries, renderGear, renderIsles, renderNotebook, renderRebuild, updatePostHud } from './ui/post';
import { drawMinimap, placeLabel } from './render/minimap';
import { Renderer, VIEW_H, VIEW_W, type BuildCursor } from './render/renderer';
import { loadArt, TILE, type Icons } from './render/sprites';
import { createAuth, type Account } from './net/auth';
import { CoopGuest, CoopHost, CoopLink, socketUrl, type Full, type PatchMsg, type RoomView } from './net/coop';
import { renderCoop, type CoopView } from './ui/coop';
import { Sfx } from './ui/audio';
import {
  clearNotices, keycap, LINE, notice, renderChart, renderComplete, renderFactory, renderGuide, renderKeys, renderPause, renderSheet, set, show, tickNotices, updateHud,
  setMe, won, type Mode, type PauseRow,
} from './ui/hud';
import { newShop, recommendedUpgrade, renderShop, shopClick, shopMove, shopPress, shopTab, type DockSale, type ShopResult, type ShopState } from './ui/shop';
import { LoginScreen } from './ui/login';
import { HudFold, foldKeyOf, type FoldContext } from './ui/fold';
import { paintFold, typingTarget, visibleCards } from './ui/foldView';

const ICON_NAMES = ['anchor', 'bolt', 'box', 'brick', 'buoy', 'chart', 'clock', 'coin', 'dock', 'factory', 'flag', 'gear', 'hammer', 'press', 'pump', 'rake', 'salt', 'wave'];
const icons: Icons = {};
for (const n of ICON_NAMES) {
  const img = new Image();
  img.src = `icons/${n}.svg`;
  icons[n] = img;
}
loadArt('art/');

const stage = document.getElementById('stage')!;
const fit = () => {
  const k = Math.min(innerWidth / VIEW_W, innerHeight / VIEW_H);
  document.documentElement.style.setProperty('--s', String(k));
  // The fold buttons are 52 stage pixels tall: past a small window their click area grows to stay at 44 on screen (00-1).
  document.documentElement.style.setProperty('--fold-pad', `${-Math.max(0, Math.ceil((44 / k - 46) / 2))}px`);
};
addEventListener('resize', fit);
fit();

const renderer = new Renderer(document.getElementById('view') as HTMLCanvasElement, icons);
const sfx = new Sfx();
const auth = createAuth();
/** Which player this screen is (01-2): 1 on your own and for the host, the seat the server gave a guest. */
let myPid = 1;

// ── account and save: one save per account on this device (GDD 23) ──
let account: Account | null = null;
/** A host keeps the co-op archipelago in its own slot; a guest saves nothing: the game lives on the host's device (01-1). */
const saveKey = () => (role === 'host' ? `${SAVE_KEY}.coop.${account?.id ?? 'guest'}` : `${SAVE_KEY}.${account?.id ?? 'guest'}`);

function readSave() {
  try {
    return deserialize(localStorage.getItem(saveKey()));
  } catch {
    return null;
  }
}
/** False when the save could not be written; moving to a co-op room waits for a good one (01-1). */
function writeSave(): boolean {
  if (!account || role === 'guest') return true;
  try {
    localStorage.setItem(saveKey(), serialize(world));
    return true;
  } catch {
    /* storage may be unavailable; the game still runs */
    return false;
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
/** Salt sent to the recovery box while the bag is full, told as one banner (GDD 9). */
const overflow = { n: 0, since: -1 };
/** Periodic and worker sales are told as 5-second sums (GDD 37). */
const saleSums: Record<'sale' | 'crew', { salt: number; amount: number; since: number }> = {
  sale: { salt: 0, amount: 0, since: -1 }, crew: { salt: 0, amount: 0, since: -1 },
};
/** The bottom key guide; on by default, kept per account on this device (GDD 23, board 18). */
let hints = true;
const hintsKey = () => `saltway.keys.${account?.id ?? 'guest'}`;
/** 00: which of the right cards and the key guide are folded, per account on this device. */
let foldStore: Storage | null = null;
try {
  foldStore = localStorage;
} catch {
  /* no storage here: the choice lasts for the visit */
}
const fold = new HudFold(foldStore);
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
  fold.load(a.id);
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
  if (role !== 'solo') leaveCoop(null);
  writeSave();
  setMode('login');
  clearNotices();
  account = null;
  stage.classList.add('login');
  if (!message) await auth.logout();
  await login.start(message);
}

// ── co-op (docs/requests/01-prototype.md) ──
// The host's browser runs the game; a guest shows what the host confirmed. Rooms and seats live on the server PC.
type Role = 'solo' | 'host' | 'guest';
type CoopAct = 'ok' | 'close' | 'leave' | 'retry' | 'ledger';
let role: Role = 'solo';
let link: CoopLink | null = null;
let host: CoopHost | null = null;
let guest: CoopGuest | null = null;
let roster: RoomView | null = null;
/** When the room list last arrived, so a dropped seat's countdown can run between messages. */
let rosterAt = 0;
const setRoster = (r: RoomView | null) => {
  roster = r;
  rosterAt = performance.now();
};
/** A connection that dropped while I was in a room: the same seat is asked for again for as long as the server holds it. */
const REJOIN_MS = 28000;
let rejoin: { since: number; next: number; tries: number; busy: boolean; upAt: number } | null = null;
let lastLock = 0;
let lastCoopTick = 0;
/** My own archipelago, held in memory while I am in someone's, and given back when I leave. */
let personal: World | null = null;
let coopUi: CoopView = { v: 'menu', sel: 1, offline: false, busy: false };
/** What the open request is waiting for. */
let pending: 'create' | 'join' | null = null;
let joinAt = 0;
let joinCode = '';
/** Host: seats that were just added or asked again, to be sent the whole record after this tick. */
const sendFull = new Set<number>();
/** When each seat was last sent the whole record. */
const fullAt = new Map<number, number>();
let heldMove = { mx: 0, my: 0 };
let ownRender: { x: number; y: number } | null = null;
let lastResync = 0;
let stale = false;

const coopCtx = () => ({
  nick: account?.nickname ?? '',
  role,
  pid: myPid,
  room: roster,
  since: (performance.now() - rosterAt) / 1000,
  personal: { money: (personal ?? world).s.money, bag: invTotal((personal ?? world).s.players[0].inv), cap: capacity((personal ?? world).s) },
  demo: auth.kind === 'demo',
  money: world.s.money,
  purchases: world.s.purchases,
});

function openCoop() {
  coopUi = role === 'solo' ? { v: 'menu', sel: 1, offline: false, busy: false } : { v: 'room' };
  setMode('coop');
}

/** Save the personal archipelago, then stop if that failed: the person stays where they are (01-1). */
function coopSavePersonal(): boolean {
  if (writeSave()) return true;
  coopUi = { v: 'fail', kind: 'save', detail: '' };
  refreshPanels();
  return false;
}

async function ensureLink(): Promise<boolean> {
  if (link?.open) return true;
  link = new CoopLink(socketUrl(), { message: coopMessage, close: coopClosed });
  try {
    await link.connect();
    link.startPings();
    return true;
  } catch {
    link = null;
    return false;
  }
}

async function createRoom() {
  if (!coopSavePersonal()) return;
  coopUi = { v: 'menu', sel: 1, offline: false, busy: true };
  refreshPanels();
  if (!(await ensureLink())) {
    coopUi = { v: 'fail', kind: 'server', detail: '' };
    refreshPanels();
    return;
  }
  pending = 'create';
  link!.send({ t: 'create' });
}

async function joinRoom(code: string) {
  if (coopUi.v !== 'code') return;
  coopUi = { v: 'code', text: code, error: null, wait: 0, busy: true };
  refreshPanels();
  if (!(await ensureLink())) {
    coopUi = { v: 'code', text: code, error: 'server', wait: 0, busy: false };
    refreshPanels();
    return;
  }
  pending = 'join';
  joinCode = code;
  link!.send({ t: 'join', code });
}

/** Back to my own archipelago. `why` shows what happened on the way; null goes straight back to the map. */
function leaveCoop(why: 'closed' | 'replaced' | 'sync' | null, tell = true) {
  if (role === 'host') writeSave();
  if (tell && link?.open) link.send({ t: role === 'host' ? 'close' : 'leave' });
  link?.close();
  link = null;
  if (personal) world = personal;
  personal = null;
  role = 'solo';
  host = null;
  guest = null;
  roster = null;
  rejoin = null;
  pending = null;
  myPid = 1;
  setMe(1);
  stale = false;
  ownRender = null;
  sendFull.clear();
  fullAt.clear();
  emptyQueue();
  prev = world.s.players.map((p) => ({ x: p.x, y: p.y }));
  toldWater = world.s.stats.removed > 0;
  lastProblem = diagnose(world)?.notice.title ?? '';
  if (why && mode !== 'login') {
    coopUi = { v: 'fail', kind: why === 'sync' ? 'server' : why, detail: '' };
    setMode('coop');
  } else if (mode === 'coop') setMode('play');
}
function emptyQueue() {
  queue.length = 0;
  lastInput = '';
  held.clear();
}

/** The host starts the room's game: a new archipelago of its own, with the personal one kept aside. */
function startHosting(room: RoomView) {
  personal = world;
  world = createWorld();
  setRoster(room);
  role = 'host';
  myPid = 1;
  setMe(1);
  host = new CoopHost(world, room.id);
  prev = world.s.players.map((p) => ({ x: p.x, y: p.y }));
  toldWater = false;
  lastProblem = '';
  coopUi = { v: 'room' };
  writeSave();
  refreshPanels();
}

function hostSend() {
  if (!host || !link) return;
  link.send(host.afterStep(world));
  for (const pid of sendFull) link.send(host.full(pid));
  sendFull.clear();
}

/** The guest has the host's record: this screen becomes that game. */
function finishJoin() {
  if (!guest?.world) return;
  personal = world;
  world = guest.world;
  role = 'guest';
  stale = false;
  ownRender = null;
  setMe(myPid);
  prev = guest.prev;
  emptyQueue();
  link?.send({ t: 'ready' });
  pending = null;
  toldWater = true;
  setMode('play');
  const hostName = roster?.seats[0]?.name ?? '방장';
  notice('ok', `${hostName}의 군도에 참가했어요`, '자금과 설비는 모두의 것이에요.', { icon: 'flag', ms: 4200 });
}

function coopMessage(m: Record<string, unknown> & { t: string }) {
  switch (m.t) {
    case 'room': {
      const room = m.room as RoomView;
      if (rejoin && role !== 'solo') {
        // The server gave the same seat back: ask for the whole record, since changes went by while I was away.
        rejoin = null;
        setRoster(room);
        if (role === 'guest') {
          stale = true;
          link?.send({ t: 'resync' });
        } else {
          for (const s of room.seats) if (s.pid !== 1 && s.online) {
            sendFull.add(s.pid);
            fullAt.set(s.pid, performance.now());
          }
        }
        notice('ok', '다시 연결됐어요', role === 'guest' ? '기록을 받으면 구매도 다시 할 수 있어요.' : '', { icon: 'flag', ms: 3200 });
        return;
      }
      if (pending === 'create') {
        pending = null;
        startHosting(room);
      } else if (pending === 'join') {
        myPid = m.pid as number;
        setRoster(room);
        guest = new CoopGuest();
        guest.pid = myPid;
        joinAt = performance.now();
        coopUi = { v: 'joining', step: 1, hostName: room.seats[0]?.name ?? '방장', late: false };
        // A seat I already held needs no announcement to the host, so ask for the record myself.
        if (m.again) link?.send({ t: 'resync' });
        refreshPanels();
      } else setRoster(room);
      return;
    }
    case 'peer': {
      setRoster(m.room as RoomView);
      const name = String(m.name ?? '');
      if (m.op === 'join' && role === 'host' && host) {
        emit({ t: 'seat', pid: m.pid as number });
        sendFull.add(m.pid as number);
        fullAt.set(m.pid as number, performance.now());
        notice('ok', `${name} 님이 원정대에 합류했어요.`, '', { icon: 'flag', ms: 3600 });
        sfx.play('bell');
      } else if (m.op === 'leave') notice('info', `${name} 님이 원정대를 떠났어요.`, '', { icon: 'flag', ms: 3000 });
      else if (m.op === 'drop') notice('warn', `${name} 님의 연결이 끊겼어요.`, '30초 안에 돌아오면 자리를 지켜요.', { icon: 'clock', ms: 4000 });
      else if (m.op === 'back') notice('ok', `${name} 님이 다시 연결됐어요.`, '', { icon: 'flag', ms: 3000 });
      return;
    }
    case 'cmd':
      if (role === 'host' && host) host.receive(world, m.pid as number, m.seq as number, m.c);
      return;
    case 'resync': {
      // A guest that asks over and over must not make the host send 26 KB a tick: one record a second per seat.
      const pid = m.pid as number;
      const now = performance.now();
      if (role === 'host' && now - (fullAt.get(pid) ?? -1e9) >= 1000) {
        fullAt.set(pid, now);
        sendFull.add(pid);
      }
      return;
    }
    case 'full': {
      if (!guest) return;
      const r = guest.applyFull(m as unknown as Full);
      if (r !== 'ok') {
        if (pending === 'join') {
          coopUi = { v: 'fail', kind: 'sync', detail: '' };
          refreshPanels();
        } else askResync();
        return;
      }
      stale = false;
      if (role === 'guest') {
        world = guest.world!;
        prev = guest.prev;
        ownRender = null;
      } else finishJoin();
      return;
    }
    case 'patch': {
      if (role !== 'guest' || !guest) return;
      const r = guest.applyPatch(m as unknown as PatchMsg);
      if (r === 'gap' || r === 'bad') {
        stale = true;
        askResync();
      }
      return;
    }
    case 'closed': {
      const reason = String(m.reason ?? '');
      if (reason === 'self') return;
      link = null;
      leaveCoop(reason === 'replaced' ? 'replaced' : 'closed', false);
      return;
    }
    case 'err': {
      const code = String(m.code ?? '');
      if (pending === 'join' && (code === 'badcode' || code === 'full' || code === 'limited' || code === 'busy')) {
        pending = null;
        coopUi = { v: 'code', text: joinCode, error: code, wait: Number(m.wait ?? 0), busy: false };
        refreshPanels();
      } else if (pending === 'create' && code === 'busy') {
        pending = null;
        coopUi = { v: 'fail', kind: 'server', detail: '이미 다른 협동 군도에 들어가 있어요.' };
        refreshPanels();
      } else if (code === 'hostgone') notice('warn', '방장과 연결이 끊겼어요', '잠시 기다려 보세요.', { icon: 'clock', ms: 3000 });
      return;
    }
  }
}

/** A guest asks for the whole record again after a missing change, at most once a second. */
function askResync() {
  const t = performance.now();
  if (t - lastResync < 1000) return;
  lastResync = t;
  link?.send({ t: 'resync' });
}

function coopClosed(code: number) {
  // Count the wait from the last time the server was heard, not from when the dead line was noticed.
  const quiet = link?.silent() ?? 0;
  link = null;
  if (role === 'solo') {
    if (mode === 'coop' && (coopUi.v === 'joining' || coopUi.v === 'menu')) {
      coopUi = { v: 'fail', kind: 'server', detail: '' };
      refreshPanels();
    }
    return;
  }
  void code;
  // Not a goodbye: the line went down. Keep the picture on screen and ask for the same seat again (30 s grace on the server).
  if (rejoin) {
    rejoin.upAt = 0;
    rejoin.next = performance.now() + 700;
    return;
  }
  const now = performance.now();
  rejoin = { since: now - Math.min(quiet, 10000), next: now + 600, tries: 0, busy: false, upAt: 0 };
  if (role === 'guest') stale = true;
  notice('warn', '연결이 끊겼어요', role === 'guest' ? '다시 연결하는 중이에요. 그동안 구매는 잠시 막혀요.' : '다시 연결하는 중이에요. 참가자 화면은 잠시 멈춰요.', { icon: 'clock', ms: 5000 });
}

/** Once a frame while the line is down: try again with a growing pause, give up when the seat would be gone. */
function rejoinTick(now: number) {
  const r = rejoin;
  if (!r || role === 'solo') return;
  if (now - r.since > REJOIN_MS || (r.upAt && now - r.upAt > 3000)) {
    // Out of time, or the line came back but the server has no seat for me any more (it was restarted, or the room closed).
    leaveCoop('closed');
    return;
  }
  if (r.busy || link || now < r.next) return;
  r.busy = true;
  void ensureLink().then((ok) => {
    if (rejoin !== r) return;
    r.busy = false;
    if (ok) r.upAt = performance.now();
    else {
      r.tries++;
      r.next = performance.now() + Math.min(4000, 700 * 2 ** r.tries);
    }
  });
}

/** Once a frame: the joining timeout, the chip, and the room list while the window is open. */
function coopTick(now: number) {
  if (coopUi.v === 'joining' && mode === 'coop' && now - joinAt > 8000 && !guest?.world) {
    coopUi = { v: 'fail', kind: 'sync', detail: '' };
  }
  const chip = document.getElementById('loctag')!;
  // Pongs arrive every 2 s: 8 s of nothing means the line is dead even if the socket has not noticed.
  const woke = now - lastCoopTick > 2000; // a hidden tab draws no frames and its timers crawl: not a dead line
  lastCoopTick = now;
  if (role !== 'solo' && link?.open) {
    if (woke) link.refresh();
    else if (link.silent() > 8000) link.kill();
  }
  rejoinTick(now);
  const label = role === 'solo' ? '혼자 하기' : rejoin ? '다시 연결 중…' : stale ? '기록 받는 중…' : `협동 ${roster?.seats.length ?? 1}/${roster?.max ?? 4}`;
  if (chip.textContent !== label) chip.textContent = label;
  chip.classList.toggle('coop', role !== 'solo');
  chip.classList.toggle('lag', role !== 'solo' && (!!rejoin || stale || (link?.rtt ?? 0) > 300));
}

/** The guest's own walking is drawn a little ahead of the confirmed spot, and eased back to it (01-2). */
function predictOwn(pos: { x: number; y: number }[], dt: number) {
  const i = world.s.players.findIndex((p) => p.id === myPid);
  if (i < 0) return pos;
  const auth = pos[i];
  let tx = auth.x;
  let ty = auth.y;
  if (mode === 'play' && (heldMove.mx || heldMove.my)) {
    const lead = Math.min(0.35, (link?.rtt ?? 0) / 1000 + 0.1);
    const shim = { ...world.s.players[i], x: auth.x, y: auth.y, moveX: heldMove.mx, moveY: heldMove.my };
    movePlayer(world, shim, lead);
    tx = shim.x;
    ty = shim.y;
  }
  if (!ownRender || Math.hypot(ownRender.x - tx, ownRender.y - ty) > 1.5) ownRender = { x: tx, y: ty };
  const k = 1 - Math.exp(-dt / 0.05);
  ownRender.x += (tx - ownRender.x) * k;
  ownRender.y += (ty - ownRender.y) * k;
  const out = pos.slice();
  out[i] = { x: ownRender.x, y: ownRender.y };
  return out;
}

/** One command from this screen: the host's own queue, or a message to the host through the server. */
function emit(c: Command) {
  if (role === 'guest') {
    // While the record is in doubt nothing but walking is sent, so no purchase runs on a stale picture (01-2).
    if (!guest?.world) return;
    if (stale && c.t !== 'input') {
      // Say why the button did nothing, once in a while, instead of leaving the player guessing.
      const t = performance.now();
      if (t - lastLock > 2500) {
        lastLock = t;
        notice('warn', '잠시 기다려 주세요', rejoin ? '다시 연결하는 중이라 구매와 설치가 막혀 있어요.' : '기록을 다시 받는 중이라 구매와 설치가 막혀 있어요.', { icon: 'clock', ms: 2400 });
      }
      return;
    }
    const seq = guest.next(c);
    if (seq !== null) link?.send({ t: 'cmd', seq, c });
    return;
  }
  queue.push(c);
}

function coopAct(act: CoopAct) {
  const ui = coopUi;
  if (act === 'close') {
    // Backing out of a join frees the seat and keeps my own archipelago (01-1).
    if (ui.v === 'joining' || (ui.v === 'fail' && ui.kind === 'sync' && role === 'solo')) {
      if (link?.open) link.send({ t: 'leave' });
      link?.close();
      link = null;
      guest = null;
      pending = null;
    }
    setMode('play');
    return;
  }
  if (act === 'leave') {
    leaveCoop(null);
    return;
  }
  if (act === 'ledger') {
    if (ui.v === 'room') coopUi = { v: 'ledger' };
    refreshPanels();
    return;
  }
  if (act === 'retry') {
    if (ui.v === 'fail' && ui.kind === 'save') {
      if (coopSavePersonal()) coopUi = { v: 'menu', sel: 1, offline: false, busy: false };
    } else if (ui.v === 'fail' && ui.kind === 'server') {
      coopUi = { v: 'menu', sel: 1, offline: false, busy: false };
    } else if (guest && link?.open) {
      joinAt = performance.now();
      coopUi = { v: 'joining', step: 1, hostName: roster?.seats[0]?.name ?? '방장', late: false };
      link.send({ t: 'resync' });
    } else if (ui.v === 'joining' || ui.v === 'fail') {
      coopUi = { v: 'code', text: joinCode, error: null, wait: 0, busy: false };
    }
    refreshPanels();
    return;
  }
  // ok
  switch (ui.v) {
    case 'menu':
      if (ui.busy) return;
      if (ui.sel === 0) setMode('play');
      else if (coopCtx().demo || ui.offline) sfx.play('error');
      else if (ui.sel === 1) void createRoom();
      else if (coopSavePersonal()) {
        coopUi = { v: 'code', text: '', error: null, wait: 0, busy: false };
        refreshPanels();
      }
      return;
    case 'room':
      setMode('play');
      return;
    case 'ledger':
      coopUi = { v: 'room' };
      refreshPanels();
      return;
    case 'code':
      if (!ui.busy && ui.text.length === 6) void joinRoom(ui.text);
      return;
    case 'joining':
      coopAct('retry');
      return;
    case 'fail':
      if (ui.kind === 'closed' || ui.kind === 'replaced') setMode('play');
      else coopAct('retry');
      return;
  }
}

function coopKey(e: KeyboardEvent) {
  const ui = coopUi;
  const code = e.code;
  if (ui.v === 'code') {
    if (code === 'Escape') {
      coopAct('close');
    } else if (code === 'Enter' || code === 'NumpadEnter') {
      if (!e.repeat) coopAct('ok');
    } else if (code === 'Backspace') {
      if (!ui.busy) coopUi = { ...ui, text: ui.text.slice(0, -1), error: null };
      refreshPanels();
    } else if (/^[A-Za-z0-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !ui.busy) {
      if (ui.text.length < 6) coopUi = { ...ui, text: ui.text + e.key.toUpperCase(), error: null };
      refreshPanels();
    }
    return;
  }
  if (e.repeat) return;
  if (ui.v === 'menu') {
    if (code === 'ArrowUp' || code === 'KeyW') ui.sel = (ui.sel + 2) % 3;
    else if (code === 'ArrowDown' || code === 'KeyS') ui.sel = (ui.sel + 1) % 3;
    else if (code === 'KeyE' || code === 'Enter') coopAct('ok');
    else if (code === 'Escape' || code === 'KeyC') coopAct('close');
    refreshPanels();
    return;
  }
  if (code === 'KeyE' || code === 'Enter') coopAct('ok');
  else if (code === 'KeyL' && ui.v === 'room') coopAct('ledger');
  else if ((code === 'Escape' || code === 'KeyC') && ui.v === 'ledger') {
    coopUi = { v: 'room' };
    refreshPanels();
  } else if (code === 'Escape' || code === 'KeyC') coopAct('close');
}

// An invite code pasted into the box.
addEventListener('paste', (e) => {
  if (mode !== 'coop' || coopUi.v !== 'code' || coopUi.busy) return;
  const text = (e.clipboardData?.getData('text') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (text) {
    coopUi = { ...coopUi, text, error: null };
    refreshPanels();
  }
});

// ── modes ──
function setMode(m: Mode) {
  if (mode === 'play' && m !== 'play') {
    // Leaving the map lets go of walking and scraping for this player only (01-2).
    emit({ t: 'input', pid: myPid, mx: 0, my: 0, scrape: false });
    flushPaused();
    lastInput = '';
    held.clear();
  }
  mode = m;
  show('sheet', m === 'build' || m === 'area');
  show('side', m === 'play');
  // One centred window, styled per mode (boards 05, 11, 12, 18, 19, 27, 29, 34, 35).
  const windowed = ['coop', 'factory', 'shop', 'pause', 'guide', 'chart', 'complete', 'notebook', 'isles', 'rebuild', 'gear'].includes(m);
  document.getElementById('modal')!.className = `frame ${m}${windowed ? '' : ' hidden'}`;
  if (m !== 'build') cursor = null;
  if (m !== 'area') areaPick = null;
  refreshPanels();
}

/** While a solo window is open time stands still, so commands apply at once (GDD 8). */
function flushPaused() {
  // In co-op time never stops for one player's window: commands wait for the next tick (01-2).
  if (role !== 'solo' || !queue.length) return;
  applyCommands(world, queue.splice(0));
  handleEvents();
}

function openBuild() {
  const p = me();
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
  if (mode === 'pause') renderPause(pauseRows(), pauseSel, role === 'solo');
  if (mode === 'coop') renderCoop(coopUi, coopCtx());
  if (mode === 'guide') renderGuide();
  if (mode === 'complete') renderComplete(world, 1);
  if (mode === 'notebook') renderNotebook(world, notebookSel, me());
  if (mode === 'isles') renderIsles(world, islesSel, me());
  if (mode === 'rebuild') renderRebuild(world);
  if (mode === 'gear') renderGear(world, gearSel);
  if (mode === 'chart') {
    const p = me();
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

const me = (): Player => world.s.players.find((p) => p.id === myPid) ?? world.s.players[0];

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
const PERSONAL = new Set(['error', 'take', 'deposit', 'width', 'equip', 'role']);
function handleEvents() {
  // Take the events first: a handler can change mode, which flushes queued commands and lands here again.
  const events = world.events.splice(0);
  for (const e of events) {
    // What one player is told about their own doing stays on their screen (01-2).
    if (e.by !== undefined && e.by !== myPid && (PERSONAL.has(e.type) || (e.type === 'mod' && !e.bought))) continue;
    switch (e.type) {
      case 'hit': sfx.play('hit'); renderer.burst(world, e.k, 'hit'); break;
      case 'break':
        sfx.play('break');
        renderer.burst(world, e.k, 'break');
        // 결정's extra salt is told apart with a star (GDD 38).
        if (e.n) renderer.pop(world, e.k, e.bonus ? `소금 +${e.n} ★${e.bonus}` : `소금 +${e.n}`);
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
        // GDD 9: the bag is full but scraping goes on; say it once (GDD 37 hints at what to do about it).
        if (e.pid !== myPid) break;
        const cap = capacity(world.s);
        const text = !world.s.market.opened ? '부두의 동전 무늬 칸에 들어가면 바로 팔려요.'
          : !world.s.market.sale ? 'U → 자동 판매에서 정기 판매를 사면 어디서든 팔려요.'
          : '판매 주기를 줄이거나 허리띠로 짐을 늘리세요.';
        notice('info', `내 짐 ${cap}/${cap} · 계속 채집 가능`, text, { icon: 'box' });
        break;
      }
      case 'overflow': {
        if (e.pid === myPid) overflow.n += e.n, overflow.since = overflow.since < 0 ? world.s.time : overflow.since;
        break;
      }
      case 'width': notice('info', e.narrow ? '한 칸 긁기' : `넓게 긁기 · ${e.width}칸`, e.narrow ? '좁은 수로를 낼 때 써요. V로 다시 넓혀요.' : '', { icon: 'rake', ms: 1800 }); break;
      case 'sale': {
        if (e.amount) sales.push({ t: world.s.time, amount: e.amount });
        if (e.source === 'dock') {
          sfx.play('sale');
          if (e.pid !== myPid) break;
          const sale = { amount: e.amount, salt: e.salt ?? 0, brick: e.brick ?? 0, gave: e.gave ?? 0 };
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
      case 'areaAuto': notice('ok', '자동 탐색으로 전환', '구역 제한을 풀고 가까운 소금층부터 캐요.', { icon: 'chart' }); writeSave(); break;
      case 'areaDry': notice('info', '작업 구역이 비었어요', '구역 밖은 파지 않아요. U → 염전 일꾼에서 새 구역을 정하거나 자동으로 전환하세요.', { icon: 'chart', key: 'U', ms: 5000 }); break;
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
        // The first trade moves on to the periodic sale, later ones to the next upgrade (GDD 23).
        // A mouse purchase keeps its card, with the new step, price and balance (GDD 37).
        if (mode === 'shop' && !byMouse) {
          if (world.s.goal <= 1 && !world.s.market.sale) {
            shop.tab = 'sale';
            shop.sel = 0;
          } else shop.sel = recommendedUpgrade(world, UPGRADE_ORDER.indexOf(e.key) + 1);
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
        if (e.pid === myPid) {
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
  const p = me();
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
  const p = me();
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

/** True while a shop click is carried out, so a purchase keeps its card. */
let byMouse = false;

/** Carry out what a shop key or click asked for. True when the shop was left for the map. */
function runShop(r: ShopResult): boolean {
  if (r && 'cmd' in r) {
    emit(r.cmd);
    flushPaused();
  } else if (r && 'area' in r) {
    openArea();
    return true;
  } else if (r && 'error' in r) sfx.play('error');
  return false;
}

// Mouse in the shop: tabs, cards, buttons, chips and the number pad; ✕ closes, right-click backs out (GDD 37).
const modalEl = document.getElementById('modal')!;
modalEl.addEventListener('click', (e) => {
  if (mode === 'coop') {
    const el = (e.target as Element).closest('[data-co],[data-co-row]');
    if (!el) return;
    if (el.hasAttribute('data-co-row')) {
      const i = Number(el.getAttribute('data-co-row'));
      if (coopUi.v === 'menu') {
        coopUi.sel = i;
        coopAct('ok');
      }
    } else coopAct(el.getAttribute('data-co') as CoopAct);
    return;
  }
  if (mode !== 'shop') return;
  const el = e.target as Element;
  // A held or double-clicked button is one purchase.
  if (e.detail > 1 && el.closest('.btn')) return;
  const r = shopClick(world, shop, me(), el);
  if (r && 'close' in r) setMode('play');
  else if (r && 'tab' in r) refreshPanels();
  else {
    byMouse = true;
    const left = runShop(r);
    byMouse = false;
    if (!left) refreshPanels();
  }
});
modalEl.addEventListener('contextmenu', (e) => {
  if (mode !== 'shop') return;
  e.preventDefault();
  if (shop.typing !== null) {
    shop.typing = null;
    refreshPanels();
  } else setMode('play');
});

// ── fold buttons (00-1): the arrow or tab in the corner does what [ and ] do ──
/** What the fold logic needs to know right now. */
function foldContext(): FoldContext {
  return { mode, hints, hasCards: visibleCards(me().at === 'tide').any };
}
function toggleFold(id: 'quest' | 'guide') {
  fold.toggle(id, account?.id);
}
for (const [btn, id] of [['questfold', 'quest'], ['guidefold', 'guide']] as const) {
  document.getElementById(btn)!.addEventListener('click', (e) => {
    toggleFold(id);
    // After a mouse click give the keyboard back to the game: Space and Enter must not press the button again.
    if (e.detail) (e.currentTarget as HTMLElement).blur();
  });
}

/** The corner button for the shop: 상점 열기 on the dock, 현장 상점 once the first sale is done (GDD 37). */
const shopBtn = document.getElementById('shopbtn')!;
shopBtn.addEventListener('click', () => {
  if (mode !== 'play') return;
  if (me().inDock) openShop('dock');
  else if (world.s.market.opened) openShop('field');
});
function updateShopBtn() {
  const on = mode === 'play' && me().at === 'main' && (me().inDock || world.s.market.opened);
  shopBtn.classList.toggle('hidden', !on);
  if (on) shopBtn.textContent = me().inDock ? '상점 열기' : '현장 상점';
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

/** E or the confirm button: the first press sets the first corner, the second confirms. True once the shop is back. */
function areaPress(): boolean {
  if (!areaPick) return false;
  if (!areaPick.corner) {
    areaPick.corner = { x: areaPick.x, y: areaPick.y };
    refreshPanels();
    return false;
  }
  const a = pickedArea()!;
  if (areaInfo(world.s, a).dig) {
    emit({ t: 'area', pid: myPid, area: a });
    flushPaused();
    shop.tab = 'crew';
    setMode('shop');
    return true;
  }
  notice('warn', '채취할 소금이 없어요', '소금층이 있는 곳을 골라 주세요.', { icon: 'chart' });
  sfx.play('error');
  refreshPanels();
  return false;
}

/** Esc or right-click: drop the first corner, then leave for the shop. True once the shop is back. */
function areaBack(): boolean {
  if (!areaPick) return false;
  if (areaPick.corner) {
    areaPick.corner = null;
    refreshPanels();
    return false;
  }
  setMode('shop');
  return true;
}

// Mouse on the map while picking: the cursor follows the pointer, a click sets a corner (GDD 37).
const viewEl = document.getElementById('view') as HTMLCanvasElement;
function areaCursorAt(e: MouseEvent) {
  if (mode !== 'area' || !areaPick) return false;
  const r = viewEl.getBoundingClientRect();
  const tx = Math.floor((renderer.camX + ((e.clientX - r.left) / r.width) * VIEW_W) / TILE);
  const ty = Math.floor((renderer.camY + ((e.clientY - r.top) / r.height) * VIEW_H) / TILE);
  if (tx < 0 || ty < 0 || tx >= world.s.w || ty >= world.s.h) return true;
  const c = areaPick.corner;
  areaPick.x = c ? Math.max(c.x - AREA_MAX + 1, Math.min(c.x + AREA_MAX - 1, tx)) : tx;
  areaPick.y = c ? Math.max(c.y - AREA_MAX + 1, Math.min(c.y + AREA_MAX - 1, ty)) : ty;
  return true;
}
viewEl.addEventListener('mousemove', (e) => {
  if (areaCursorAt(e)) refreshPanels();
});
viewEl.addEventListener('click', (e) => {
  if (!areaCursorAt(e)) return;
  if (!areaPick!.corner) areaPress();
  else refreshPanels(); // the second click only moves the far corner; ‘확정’ confirms
});
viewEl.addEventListener('contextmenu', (e) => {
  if (mode !== 'area') return;
  e.preventDefault();
  areaBack();
});
document.getElementById('sheet')!.addEventListener('click', (e) => {
  if (mode === 'area' && (e.target as Element).closest('[data-ok]')) areaPress();
});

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
    <div data-ok="1" class="btn go ${areaPick.corner && info.dig ? '' : 'off'}">${keycap('E')}${areaPick.corner ? '이 구역으로 확정' : '여기를 첫 모서리로'}</div>
    <div class="note">마우스: 클릭으로 모서리 · 확정 버튼 · 우클릭으로 취소</div>`);
}

/** Periodic and worker sales: one notice per source every five seconds of play (GDD 37). */
function tellSales() {
  if (overflow.since >= 0 && world.s.time - overflow.since >= 2 - 1e-6) {
    notice('info', `회수함 +${overflow.n}`, '', { icon: 'box', ms: 1800 });
    overflow.n = 0;
    overflow.since = -1;
  }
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
  // Typing an invite code: letters are letters, not shortcuts.
  const typing = mode === 'coop' && coopUi.v === 'code';
  if (typing) {
    coopKey(e);
    return;
  }
  // [ folds the quest cards, ] the key guide: first press only, plain keys only (00-1).
  const foldId = foldKeyOf({ code, repeat: e.repeat, isComposing: e.isComposing, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey, typing: typingTarget(e.target) }, foldContext());
  if (foldId) {
    toggleFold(foldId);
    return;
  }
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
        } else if (act.post) emit({ t: 'post', pid: myPid });
        else if (t?.kind === 'dock') openShop('dock');
        else if (t) emit({ t: 'interact', pid: myPid });
      }
      if (code === 'KeyU') {
        if (world.s.market.opened) openShop('field');
        else notice('info', '아직 현장 상점이 없어요', '부두의 동전 무늬 칸에 한 번 들어가 팔면 U로 어디서든 열려요.', { icon: 'coin' });
      }
      if (code === 'KeyV') emit({ t: 'width', pid: myPid });
      if (code === 'KeyJ') {
        if (notebookOpen(world.s)) openNotebook();
        else notice('info', '아직 우편 수첩이 없어요', '부두 상점에서 첫 강화를 사면 열려요.', { icon: 'art/post-mail.svg' });
      }
      if (code === 'KeyB' && me().at === 'tide') {
        notice('info', '섬에서는 짓지 않아요', '건설은 흰부두에서 해요.', { icon: 'hammer' });
        break;
      }
      if (code === 'KeyB') openBuild();
      if (code === 'KeyC') openCoop();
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
          emit({ t: 'sail', pid: myPid, to: me().at === 'tide' ? 'main' : 'tide' });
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
          emit({ t: 'track', pid: myPid, id });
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
          emit({ t: 'equip', pid: myPid, key: g.key });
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
        emit({ t: 'build', pid: myPid, kind: cursor.kind, x: cursor.x, y: cursor.y, dir: cursor.dir });
        flushPaused();
      }
      if (code === 'KeyX' && !e.repeat) {
        emit({ t: 'demolish', pid: myPid, x: cursor.x, y: cursor.y });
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
          emit({ t: 'saleKeep', pid: myPid, n: Math.min(capacity(world.s), Number(shop.typing || '0')) });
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
        if (runShop(shopPress(world, shop, me()))) break;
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
        if (areaPress()) break;
      }
      if (code === 'Escape') {
        if (areaBack()) break;
      }
      refreshPanels();
      break;
    }
    case 'coop':
      coopKey(e);
      break;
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
  heldMove = { mx: Math.sign(mx), my: Math.sign(my) };
  const key = `${Math.sign(mx)},${Math.sign(my)},${scrape}`;
  if (key !== lastInput) {
    emit({ t: 'input', pid: myPid, mx, my, scrape });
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
  // Alone, a window stops time; in co-op nothing waits for one player's window (01-2).
  const running = mode === 'play' || role !== 'solo';
  if (running) {
    if (mode === 'play') sendHeldInput();
    if (role === 'guest' && guest) {
      // The guest never steps the game: it shows what the host confirmed, and each change restarts the blend.
      guest.since += dt;
      prev = guest.prev;
      handleEvents();
    } else {
      acc += dt;
      while (acc >= TICK) {
        prev = world.s.players.map((p) => ({ x: p.x, y: p.y }));
        // The host's own commands and the guests' go through one queue, in one order, once per tick.
        step(world, host ? host.gather(queue.splice(0)) : queue.splice(0));
        if (host) hostSend();
        acc -= TICK;
        handleEvents();
      }
    }
    if (now - lastSave > 30000) {
      writeSave();
      lastSave = now;
    }
    watchFactory(now);
    watchFirstGoal();
    tellSales();
  } else acc = 0;
  coopTick(now);
  void watchSession(now);
  const a = role === 'guest' && guest ? guest.alpha() : mode === 'play' || role === 'host' ? acc / TICK : 1;
  let pos = world.s.players.map((p, i) => ({ x: (prev[i] ?? p).x + (p.x - (prev[i] ?? p).x) * a, y: (prev[i] ?? p).y + (p.y - (prev[i] ?? p).y) * a }));
  if (role === 'guest') pos = predictOwn(pos, dt);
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
    me: myPid,
    // Solo play shows no name tags (board 02); the arrival shows mine for a moment (board 23). In co-op everyone has one (board 68).
    names: role === 'solo' ? [now < namesUntil ? account?.nickname ?? '' : ''] : world.s.players.map((p) => roster?.seats.find((s) => s.pid === p.id)?.name ?? ''),
  });
  while (sales.length && sales[0].t < world.s.time - 60) sales.shift();
  updateHud(world, sales.reduce((n, x) => n + x.amount, 0));
  updatePostHud(world, me());
  updateShopBtn();
  const keyCtx = {
    notebook: notebookOpen(world.s), isle: me().at === 'tide', route: routeOpen(world.s),
    field: world.s.market.opened, dock: me().inDock, corner: !!areaPick?.corner,
  };
  renderKeys(mode, held.has('KeyF'), mode === 'play' && !keyCtx.isle ? widthLabel() : null, keyCtx);
  // With the guide off only the trigger marks stay; the pause menu keeps its keys so it can be turned back on.
  // Folded or open, the quest cards and the key bar are painted from what fold.ts decides (00-1, 00-2).
  fold.watch(world, me());
  const cards = visibleCards(me().at === 'tide');
  paintFold(fold.view({ mode, hints, hasCards: cards.any }), fold.unread, cards.lead);
  tickNotices();
  if (mode === 'shop' || mode === 'factory' || mode === 'chart' || mode === 'coop') refreshPanels();
  requestAnimationFrame(frame);
}

// Debug hook for automated checks: ?debug exposes the world and the signed-in account.
if (new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, { saltway: { get world() { return world; }, get mode() { return mode; }, get role() { return role; }, get pid() { return myPid; }, get roster() { return roster; }, get link() { return link; }, get guest() { return guest; }, get host() { return host; }, queue, step, flush: flushPaused } });
}

void document.fonts?.load('13px Galmuri11').catch(() => undefined);
stage.classList.add('login');
void login.start();
requestAnimationFrame(frame);
