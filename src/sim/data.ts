// Game data taken from the GDD (docs/Saltway_GDD.html, sections 8, 11, 14, 15).
// Numbers here are design hypotheses; tune them in one place.

export const TICK = 0.1; // fixed simulation step in seconds (GDD 26)

export type Item = 'salt' | 'brick';
export const ITEMS: Item[] = ['salt', 'brick'];
export const ITEM_NAME: Record<Item, string> = { salt: '소금', brick: '소금벽돌' };
export const PRICE: Record<Item, number> = { salt: 2, brick: 6 };

// Player
export const BASE_SPEED = 4; // tiles per second
export const HIT_TIME = 0.6; // seconds per point of hardness
export const BASE_CAPACITY = 20; // inventory slots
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

export type UpgradeKey = 'blade' | 'boots' | 'belt';
export interface UpgradeDef {
  name: string;
  max: number;
  base: number;
  per: string; // effect per level, for display
}
export const UPGRADES: Record<UpgradeKey, UpgradeDef> = {
  blade: { name: '넓은 날', max: 1, base: 200, per: '긁을 때 소금 +50%' },
  boots: { name: '장화', max: 5, base: 400, per: '이동 속도 +10%' },
  belt: { name: '허리띠', max: 6, base: 300, per: '짐 +5칸' },
};
export const UPGRADE_ORDER: UpgradeKey[] = ['blade', 'boots', 'belt'];

/** Upgrade price for the next level: ceil(B × 1.65^L) (GDD 28). */
export function upgradeCost(key: UpgradeKey, level: number): number {
  return Math.ceil(UPGRADES[key].base * 1.65 ** level);
}

/** Building price with n of the same kind already owned: ceil(B × (1 + 0.05n)); buoys fixed (GDD 28). */
export function buildCost(kind: BuildKind, owned: number): number {
  const d = BUILD[kind];
  return d.fixedCost ? d.cost : Math.ceil(d.cost * (1 + 0.05 * owned));
}

export const GOALS = [
  '넓은 날 구입하기',
  '장화 구입하기',
  '염천까지 길을 내고 취수기 놓기',
  '물레로 전력 만들기',
  '압축기 놓기',
  '부표로 취수기와 압축기 잇기',
  '선적대로 첫 자동 매출 내기',
  '갈대만 수문 열기',
] as const;
