// Game data taken from the GDD (docs/Saltway_GDD.html, sections 8, 9, 11, 14, 15, 28, 37, 38).
// Numbers here are design hypotheses; tune them in one place.

export const TICK = 0.1; // fixed simulation step in seconds (GDD 26)

export type Item = 'salt' | 'brick';
export const ITEMS: Item[] = ['salt', 'brick'];
export const ITEM_NAME: Record<Item, string> = { salt: '소금', brick: '소금벽돌' };
export const PRICE: Record<Item, number> = { salt: 2, brick: 6 };

// Player
export const BASE_SPEED = 4; // tiles per second
export const HIT_TIME = 0.6; // seconds per point of hardness with no speed upgrade
export const BASE_CAPACITY = 40; // slots in 내 짐 (GDD 37)
export const INTERACT_RANGE = 1.0; // tiles from feet to a building footprint

// Logistics (GDD 13)
export const FLOW_SPEED = 4; // tiles per second along a canal
export const FLOW_INTERVAL = 0.5; // one item may enter a segment every 0.5 s (2 per second)
export const FLOW_GAP = 0.5; // minimum gap between queued items, in tiles
export const SEGMENT_MAX = 8; // a buoy reaches at most 8 straight tiles

// Region goal for 흰부두 (GDD 17)
export const GOAL_REMOVE = 1200;
export const GOAL_BRICKS = 60;

export type BuildKind = 'intake' | 'wheel' | 'press' | 'buoy' | 'shipper';
export type BuildingKind = BuildKind | 'dock';

export interface BuildDef {
  name: string;
  w: number;
  h: number;
  cost: number; // first unit price
  fixedCost: boolean; // buoys never get more expensive
  power: number; // kW used while working; negative is supply
  desc: string;
}

export const BUILD: Record<BuildKind, BuildDef> = {
  intake: { name: '취수기', w: 2, h: 2, cost: 800, fixedCost: false, power: 0, desc: '염천 위에 놓는다. 2초마다 소금 1개를 모은다. 30개까지 쌓인다.' },
  wheel: { name: '물레', w: 2, h: 2, cost: 1000, fixedCost: false, power: -10, desc: '물가 2칸 이상에 붙여 놓는다. 전력 10kW를 만든다.' },
  press: { name: '압축기', w: 2, h: 2, cost: 1200, fixedCost: false, power: 3, desc: '소금 2개를 4초간 눌러 소금벽돌 1장을 만든다. 전력 3kW.' },
  buoy: { name: '방향 부표', w: 1, h: 1, cost: 100, fixedCost: true, power: 0, desc: '물길 위에 놓는다. 화물을 정한 방향으로 최대 8칸, 초당 2개씩 보낸다.' },
  shipper: { name: '선적대', w: 2, h: 2, cost: 1600, fixedCost: false, power: 2, desc: '받은 제품을 0.5초마다 하나씩 처리한다. 공공 납품을 먼저 채우고 남으면 판다. 전력 2kW.' },
};

export const BUILD_ORDER: BuildKind[] = ['intake', 'wheel', 'press', 'buoy', 'shipper'];

export const INTAKE_TIME = 2;
export const INTAKE_CAP = 30;
export const PRESS_TIME = 4;
export const PRESS_IN_CAP = 12;
export const PRESS_OUT_CAP = 10;
export const SHIP_TIME = 0.5;
export const SHIP_CAP = 20;
export const WHEEL_MIN_WATER = 2;

export type UpgradeKey = 'speed' | 'range' | 'belt' | 'blade' | 'boots' | 'magnet' | 'pole' | 'sort' | 'value';
export interface UpgradeDef {
  name: string;
  max: number;
  base: number;
  per: string; // effect per level, for display
  needs?: UpgradeKey; // must own one level of this first
}
/** The nine basic upgrades at 흰부두 (GDD 11, 37, 39). Bought once with shared money, they apply to every player. */
export const UPGRADES: Record<UpgradeKey, UpgradeDef> = {
  speed: { name: '채집 속도', max: 5, base: 10, per: '타격 빈도 +20%' },
  range: { name: '채집 범위', max: 2, base: 20, per: '정면 좌우 각 1칸 추가' },
  belt: { name: '허리띠', max: 6, base: 30, per: '적재량 +5칸' },
  blade: { name: '넓은 날', max: 1, base: 40, per: '직접 수율 +50%' },
  boots: { name: '장화', max: 5, base: 50, per: '기본 보행 속도 +20%' },
  magnet: { name: '흡착망', max: 4, base: 60, per: '자동 회수 반경 +0.5칸' },
  pole: { name: '장대', max: 3, base: 70, per: '전방 도달 거리 +1칸' },
  sort: { name: '소금 선별', max: 1, base: 100, per: '완파한 칸마다 +1개', needs: 'blade' },
  value: { name: '소금 단가', max: 4, base: 30, per: '소금 1개당 +0.2원' },
};
/** Shop order, which is also the recommended buying order (GDD 8). */
export const UPGRADE_ORDER: UpgradeKey[] = ['speed', 'range', 'belt', 'blade', 'boots', 'magnet', 'pole', 'sort', 'value'];
export type Upgrades = Record<UpgradeKey, number>;
export const noUpgrades = (): Upgrades => ({ speed: 0, range: 0, belt: 0, blade: 0, boots: 0, magnet: 0, pole: 0, sort: 0, value: 0 });

/** Upgrade price for the next level: ceil(B × 1.4^L) for the basic nine (GDD 11, 28). */
export function upgradeCost(key: UpgradeKey, level: number): number {
  return Math.ceil(UPGRADES[key].base * 1.4 ** level - 1e-9);
}

/** Why an upgrade cannot be bought yet, or null. */
export function upgradeLock(u: Upgrades, key: UpgradeKey): string | null {
  const need = UPGRADES[key].needs;
  return need && u[need] < 1 ? `${UPGRADES[need].name}을 사면 열려요` : null;
}

export const BASE_ABSORB = 1.5; // tiles (GDD 9)

/**
 * Seconds per point of hardness: hits per second = (1 + 0.2 × speed + extra) × surge ÷ 0.6 (GDD 28).
 * `extra` is gear and rake stacks on top of the upgrade, such as the 덧날's +0.1 (GDD 35) or 연타's +0.05 a stack (GDD 38).
 */
export const hitInterval = (u: Upgrades, extra = 0, surge = 1) => HIT_TIME / ((1 + 0.2 * u.speed + extra) * surge);
/** Tiles hit side by side: 1 + 2 × range, or 1 in narrow mode (GDD 28). */
export const scrapeWidth = (u: Upgrades, narrow = false) => (narrow ? 1 : 1 + 2 * u.range);
/** How far ahead the rake looks for the nearest salt tile. */
export const reachOf = (u: Upgrades) => 1 + u.pole;
/** Salt within this distance of the player goes straight into the bag. */
export const absorbRadius = (u: Upgrades) => BASE_ABSORB + 0.5 * u.magnet;
/** Salt per broken tile before fractions: 1 + 0.5 × blade + sort (GDD 28). */
export const yieldPerTile = (u: Upgrades) => 1 + 0.5 * u.blade + u.sort;
/** Walking speed in tiles per second: the base plus 20% of it per 장화 level, 4 → 8 (GDD 39). */
export const walkSpeed = (u: Upgrades) => BASE_SPEED * (1 + 0.2 * u.boots);
/** What one salt sells for, in tenths of a won: 20 + 2 × 소금 단가 level (GDD 39). Bricks stay at 6. */
export const saltTenths = (u: Upgrades) => 20 + 2 * u.value;
/**
 * Money for n salt at the current price, carrying the leftover tenths of a won (GDD 39).
 * Returns the won paid and the new carry; the caller stores the carry only when it really sells.
 */
export function saltPay(u: Upgrades, n: number, carry: number): { won: number; carry: number } {
  const total = n * saltTenths(u) + carry;
  return { won: Math.floor(total / 10), carry: total % 10 };
}
export const capacityOf = (u: Upgrades) => BASE_CAPACITY + 5 * u.belt;

const trim = (n: number) => String(Math.round(n * 100) / 100);
/** What an upgrade's number reads at a level, with the others as they are: "0.50초", "3칸", "15개". */
export function upgradeStat(key: UpgradeKey, u: Upgrades, level: number): string {
  const at = { ...u, [key]: level };
  switch (key) {
    case 'speed': return `${hitInterval(at).toFixed(2)}초`;
    case 'range': return `${scrapeWidth(at)}칸`;
    case 'belt': return `${capacityOf(at)}칸`;
    case 'blade':
    case 'sort': return `${trim(10 * yieldPerTile(at))}개`;
    case 'boots': return `초당 ${trim(walkSpeed(at))}칸`;
    case 'magnet': return `${trim(absorbRadius(at))}칸`;
    case 'pole': return `${reachOf(at)}칸`;
    case 'value': return `${(saltTenths(at) / 10).toFixed(1)}원`;
  }
}

/** What the number in upgradeStat measures. */
export const UPGRADE_STAT: Record<UpgradeKey, string> = {
  speed: '타격 간격', range: '채집 폭', belt: '적재량', blade: '소금 10칸 수확',
  boots: '이동 속도', value: '소금 개당 가격', magnet: '자동 회수 반경', pole: '전방 도달 거리', sort: '소금 10칸 수확',
};

/** Building price with n of the same kind already owned: ceil(B × (1 + 0.05n)); buoys fixed (GDD 28). */
export function buildCost(kind: BuildKind, owned: number): number {
  const d = BUILD[kind];
  return d.fixedCost ? d.cost : Math.ceil(d.cost * (1 + 0.05 * owned));
}

export const GOALS = [
  '첫 강화 구입하기',
  '다른 강화 하나 더 구입하기',
  '염천까지 길을 내고 취수기 놓기',
  '물레로 전력 만들기',
  '압축기 놓기',
  '부표로 취수기와 압축기 잇기',
  '선적대로 첫 매출 내기',
  '갈대만 수문 열기',
] as const;
