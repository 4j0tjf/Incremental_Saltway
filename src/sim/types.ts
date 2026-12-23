import type { BuildingKind, BuildKind, Item, UpgradeKey, Upgrades } from './data';
import type { MarketState, ModLine, RakeState, Role, Source } from './market';
import type { Purchase } from './ledger';
import type { GearKey, PostState } from './post';

/** Tile types. Positions are always whole tile coordinates (principle 1). */
export const T = { Sea: 0, Ground: 1, Salt: 2, Canal: 3, Spring: 4, Flat: 5 } as const;
export type TileType = (typeof T)[keyof typeof T];

/** 0 north, 1 east, 2 south, 3 west. The top of the screen is north. */
export type Dir = 0 | 1 | 2 | 3;
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;

export type Inv = Record<Item, number>;

export interface Player {
  id: number;
  /** Feet position in tiles (tile centres are at .5). Collision uses only a small box here (principle 3). */
  x: number;
  y: number;
  face: Dir;
  inv: Inv;
  moveX: number;
  moveY: number;
  scraping: boolean;
  /** V: scrape one tile instead of the full width. Each player keeps their own (GDD 9). */
  narrow: boolean;
  /** Scraping is held up by a full bag; the warning is sent once. */
  stuck: boolean;
  yieldAcc: number; // fractional salt carried over (GDD 9)
  /** Where the player is: the home harbour or a side island (GDD 34). Island positions are in island tiles. */
  at: 'main' | 'tide';
  /** The mission this player follows with markers, 0 for none. Personal, like the GDD's tracking marker (GDD 36). */
  track: number;
  /** Feet were inside the dock's sale zone last tick: only stepping in from outside sells (GDD 37). */
  inDock: boolean;
  /** Passed through the sale zone during this tick's walk, even if it ended outside: fast boots must not skip it (not saved). */
  swept?: boolean;
  /** Periodic sale, personal: switched on, salt kept back, seconds to the next sale (GDD 37). */
  sell: { on: boolean; keep: number; left: number };
  /** The rake mod line this player has on, or null (GDD 38). */
  mod: ModLine | null;
  rake: RakeState;
}

/** Salt that broke out beyond the absorb radius and waits on that tile to be picked up. */
export interface Drop {
  x: number;
  y: number;
  n: number;
}

export type Status = 'ok' | 'input' | 'full' | 'blocked' | 'power' | 'idle';

export interface Building {
  id: number;
  kind: BuildingKind;
  x: number;
  y: number;
  w: number;
  h: number;
  dir: Dir;
  inp: Inv;
  out: Inv;
  prog: number;
  busy: boolean;
  status: Status;
  paid: number;
  /** Sim time it was built, for the 60 s utilisation window. */
  born: number;
  /** Per second over the last minute (index = second % 60): ticks spent working, items received. */
  busyHist: number[];
  recvHist: number[];
}

export interface FlowItem {
  item: Item;
  pos: number; // tiles travelled from the buoy tile centre
}

export interface Flow {
  items: FlowItem[]; // head (largest pos) first
  cool: number;
  blocked: boolean;
}

export interface Decor {
  /** 'post': the post office's props (mailboxes, the envelope, the test buoy), variant from POST_PROP. */
  kind: 'house' | 'tree' | 'crate' | 'prop' | 'boat' | 'post';
  x: number;
  y: number;
  w: number;
  h: number;
  variant: number;
}

export interface Stats {
  removed: number;
  removedTimes: number[]; // sim times of the last minute of removals
  delivered: number; // bricks handed in for the public delivery
  earned: number;
  autoEarned: number;
  firstPressFeed: boolean;
  firstAutoSale: boolean;
}

/** Everything that is saved. Derived data lives in World.d and is rebuilt. */
export interface SimState {
  version: 1;
  seed: number;
  time: number;
  w: number;
  h: number;
  tile: number[];
  hard: number[];
  /** Hits done on each salt tile, with the share of the next hit as a fraction. Never decays (GDD 9). */
  dmg: number[];
  crack: number[];
  players: Player[];
  buildings: Building[];
  decor: Decor[];
  nextId: number;
  money: number;
  upgrades: Upgrades;
  drops: Drop[];
  flows: Record<number, Flow>;
  recovery: Inv;
  stats: Stats;
  goal: number;
  power: { supply: number; demand: number; ratio: number };
  /** Letters, side-island devices, stamps and gear (GDD 33–36). */
  post: PostState;
  /** Dock sales, the periodic sale, salt workers and rake mods (GDD 37, 38). */
  market: MarketState;
  /** Who bought what with the shared money, the latest 50 (ledger.ts). */
  purchases: Purchase[];
}

export interface Segment {
  buoy: number;
  dir: Dir;
  tiles: number[]; // tile indices, buoy tile first
  target: { kind: 'building'; id: number } | { kind: 'buoy'; id: number } | null;
}

export interface Derived {
  /** Building id on each tile, 0 if none. */
  occ: Int32Array;
  /** 1 where decor blocks walking and building. */
  decorBlock: Uint8Array;
  segments: Map<number, Segment>;
  byId: Map<number, Building>;
}

export type GameEvent = (
  | { type: 'hit'; k: number }
  | { type: 'break'; k: number; n: number; dropped: boolean; bonus?: number }
  | { type: 'absorb'; n: number }
  | { type: 'width'; narrow: boolean; width: number }
  | { type: 'water'; k: number }
  | { type: 'full'; pid: number }
  | { type: 'overflow'; n: number; pid: number }
  | { type: 'sale'; amount: number; auto: boolean; source: Source; salt?: number; brick?: number; gave?: number; pid?: number; worker?: number }
  | { type: 'firstSale' }
  | { type: 'saleTier'; tier: number }
  | { type: 'hired'; count: number; total: number }
  | { type: 'role'; role: Role; count: number }
  | { type: 'area'; tiles: number }
  | { type: 'areaDry' }
  | { type: 'areaAuto' }
  | { type: 'mod'; line: ModLine; tier: number; bought: boolean }
  | { type: 'rake'; pid: number; line: ModLine; k: number }
  | { type: 'echo'; k: number }
  | { type: 'deliver'; count: number }
  | { type: 'take'; item: Item; count: number }
  | { type: 'deposit'; item: Item; count: number }
  | { type: 'built'; kind: BuildKind; id: number }
  | { type: 'demolished'; refund: number }
  | { type: 'bought'; key: UpgradeKey; level: number }
  | { type: 'error'; text: string }
  | { type: 'firstAuto'; text: string }
  | { type: 'goal'; index: number }
  | { type: 'win' }
  | { type: 'notebook' }
  | { type: 'stamp'; id: number; count: number }
  | { type: 'pickup' }
  | { type: 'paperBoat'; path: [number, number][] }
  | { type: 'buoyTurn'; dir: Dir }
  | { type: 'barrel'; n: number }
  | { type: 'gate'; n: number; open: boolean }
  | { type: 'tide'; high: boolean; bell: boolean }
  | { type: 'pan'; n: number }
  | { type: 'boat'; launched: boolean }
  | { type: 'sail'; pid: number; to: 'main' | 'tide' }
  | { type: 'equip'; key: GearKey; on: boolean }
) & {
  /** The player whose command caused this, set by the sim when it applies commands; absent for what the world does by itself. */
  by?: number;
};

export interface World {
  s: SimState;
  d: Derived;
  events: GameEvent[];
  dirty: boolean;
}
