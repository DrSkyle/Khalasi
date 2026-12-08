import type {
  BusCondition,
  BusCustomization,
  BusPaintId,
  GameState,
  GarageUpgrades,
  UpgradeCategory,
} from '../types';

export interface UpgradeDef {
  id: UpgradeCategory;
  name: string;
  nepaliName: string;
  description: string;
  costs: readonly [number, number, number]; // Lv1, Lv2, Lv3
  effectSummary: readonly [string, string, string];
}

export const UPGRADE_DEFS: readonly UpgradeDef[] = [
  {
    id: 'engine',
    name: 'Engine',
    nepaliName: 'इन्जिन',
    description: 'Stronger diesel torque for hill climbs & faster loops.',
    costs: [450, 1100, 2400],
    effectSummary: ['+12% speed & torque', '+24% speed & torque', '+36% speed & torque'],
  },
  {
    id: 'brakes',
    name: 'Brakes',
    nepaliName: 'ब्रेक',
    description: 'Shorter, steadier braking in Kathmandu traffic & monsoon rain.',
    costs: [380, 950, 2000],
    effectSummary: ['+12% brake control', '+24% brake control', '+36% brake control'],
  },
  {
    id: 'suspension',
    name: 'Suspension',
    nepaliName: 'सस्पेन्सन',
    description: 'Dampens potholes and keeps standing riders comfortable.',
    costs: [360, 900, 1950],
    effectSummary: ['-22% cabin bounce', '-42% cabin bounce', '-60% cabin bounce'],
  },
  {
    id: 'tyres',
    name: 'Tyres',
    nepaliName: 'टायर',
    description: 'Better wet-road grip in rain and reduced rolling wear.',
    costs: [340, 860, 1800],
    effectSummary: ['+15% rain grip', '+30% rain grip', '+45% rain grip'],
  },
  {
    id: 'transmission',
    name: 'Transmission',
    nepaliName: 'गियरबक्स',
    description: 'Crisper gear shifts and faster pull-out from busy stops.',
    costs: [420, 1020, 2200],
    effectSummary: ['-18% launch lag', '-34% launch lag', '-48% launch lag'],
  },
  {
    id: 'cooling',
    name: 'Cooling',
    nepaliName: 'कुलिङ सिस्टम',
    description: 'Prevents overheating in traffic jams & cuts engine wear.',
    costs: [320, 820, 1700],
    effectSummary: ['-20% engine wear', '-38% engine wear', '-52% engine wear'],
  },
  {
    id: 'interior',
    name: 'Interior',
    nepaliName: 'भित्री सजावट',
    description: 'Padded seats, brass grab rails & cleaner cabin for bigger fare tips.',
    costs: [400, 980, 2100],
    effectSummary: ['+Rs. 5 fare tip', '+Rs. 11 fare tip', '+Rs. 18 fare tip'],
  },
  {
    id: 'exterior',
    name: 'Exterior',
    nepaliName: 'बाहिरी सजावट',
    description: 'Bright LED headlamps, roof carrier & traditional Nepali motifs.',
    costs: [380, 940, 1950],
    effectSummary: ['+14% curb demand', '+28% curb demand', '+42% curb demand'],
  },
  {
    id: 'capacity',
    name: 'Capacity',
    nepaliName: 'सिट क्षमता',
    description: 'Re-arranged bench rows adding extra licensed passenger seats.',
    costs: [650, 1550, 3200],
    effectSummary: ['+1 seated slot', '+2 seated slots', '+3 seated slots'],
  },
];

export interface BusPaintDef {
  id: BusPaintId;
  name: string;
  nepaliName: string;
  cost: number;
  bodyColor: string;
  stripeColor: string;
  trimColor: string;
}

export const BUS_PAINTS: readonly BusPaintDef[] = [
  {
    id: 'kalanki_cream',
    name: 'Kalanki Cream',
    nepaliName: 'कलंकी क्रिम',
    cost: 0,
    bodyColor: '#e9cfa7',
    stripeColor: '#486c6d',
    trimColor: '#b5563c',
  },
  {
    id: 'himal_teal',
    name: 'Himal Teal',
    nepaliName: 'हिमाल हरियो',
    cost: 350,
    bodyColor: '#e5efe9',
    stripeColor: '#256c6a',
    trimColor: '#d05b3f',
  },
  {
    id: 'sajha_green',
    name: 'Valley Sajha Green',
    nepaliName: 'उपत्यका हरियो',
    cost: 480,
    bodyColor: '#dbe9d5',
    stripeColor: '#2c6e49',
    trimColor: '#d48a2c',
  },
  {
    id: 'pokhara_saffron',
    name: 'Marigold Saffron',
    nepaliName: 'सयपत्री केशरी',
    cost: 520,
    bodyColor: '#f5dfc0',
    stripeColor: '#c96528',
    trimColor: '#36586e',
  },
  {
    id: 'valley_crimson',
    name: 'Rhododendron Crimson',
    nepaliName: 'लालीगुराँस रातो',
    cost: 680,
    bodyColor: '#f1dcd4',
    stripeColor: '#9e3336',
    trimColor: '#d69c38',
  },
];

export function createInitialUpgrades(): GarageUpgrades {
  return {
    engine: 0,
    brakes: 0,
    suspension: 0,
    tyres: 0,
    transmission: 0,
    cooling: 0,
    interior: 0,
    exterior: 0,
    capacity: 0,
  };
}

export function createInitialCondition(): BusCondition {
  return {
    engine: 94,
    brakes: 95,
    tyres: 96,
    suspension: 93,
    cleanliness: 92,
  };
}

export function createInitialCustomization(): BusCustomization {
  return {
    busName: 'बा २ ख ४८२१ · हिमाल यातायात',
    paintId: 'kalanki_cream',
  };
}

export function getPaintDef(paintId: BusPaintId): BusPaintDef {
  return BUS_PAINTS.find((p) => p.id === paintId) ?? BUS_PAINTS[0];
}

export interface VehiclePhysicsModifiers {
  speedMultiplier: number;
  accelMultiplier: number;
  brakeMultiplier: number;
  bounceMultiplier: number;
  rainGripMultiplier: number;
  launchLagMultiplier: number;
  comfortFareBonus: number;
  curbAttractionBonus: number;
  wearRateMultiplier: number;
  fuelEfficiencyMultiplier: number;
}

/**
 * Pure modifier computation combining all 9 garage upgrades and current vehicle condition.
 * Degraded condition genuinely affects performance without ever making the bus unplayable.
 */
export function computeVehicleModifiers(
  upgrades: GarageUpgrades,
  condition: BusCondition,
  isRaining: boolean
): VehiclePhysicsModifiers {
  const clampedEng = Math.max(0, Math.min(100, condition.engine));
  const engCond =
    clampedEng < 40
      ? 0.62 + (clampedEng / 40) * 0.22
      : 0.84 + ((clampedEng - 40) / 60) * 0.16;
  const brkCond = 0.74 + (Math.max(0, Math.min(100, condition.brakes)) / 100) * 0.26;
  const tyrCond = 0.76 + (Math.max(0, Math.min(100, condition.tyres)) / 100) * 0.24;
  const susCond = 1.38 - (Math.max(0, Math.min(100, condition.suspension)) / 100) * 0.38;

  const rainBaseGrip = isRaining ? 0.76 : 1.0;
  const rainGripMultiplier = Math.min(
    1.0,
    (rainBaseGrip + upgrades.tyres * 0.08) * tyrCond
  );

  return {
    speedMultiplier: (1 + upgrades.engine * 0.12) * engCond,
    accelMultiplier: (1 + upgrades.engine * 0.11 + upgrades.transmission * 0.08) * engCond,
    brakeMultiplier: (1 + upgrades.brakes * 0.14) * brkCond * rainGripMultiplier,
    bounceMultiplier: Math.max(0.32, (1 - upgrades.suspension * 0.19) * susCond),
    rainGripMultiplier,
    launchLagMultiplier: Math.max(0.42, 1 - upgrades.transmission * 0.18),
    comfortFareBonus:
      upgrades.interior === 0 ? 0 : upgrades.interior === 1 ? 5 : upgrades.interior === 2 ? 11 : 18,
    curbAttractionBonus:
      upgrades.exterior * 0.14 - (condition.cleanliness < 40 ? 0.18 : 0),
    wearRateMultiplier: Math.max(0.42, 1 - upgrades.cooling * 0.17),
    fuelEfficiencyMultiplier: Math.max(0.62, 1 - upgrades.engine * 0.07 - upgrades.transmission * 0.06),
  };
}

export function getUpgradeCost(category: UpgradeCategory, currentLevel: number): number | null {
  if (currentLevel < 0 || currentLevel >= 3) return null;
  const def = UPGRADE_DEFS.find((u) => u.id === category);
  if (!def) return null;
  return def.costs[currentLevel];
}

export function purchaseGarageUpgrade(
  state: GameState,
  category: UpgradeCategory
): { ok: boolean; newLevel: number; cost: number } {
  const current = state.upgrades[category] ?? 0;
  const cost = getUpgradeCost(category, current);
  if (cost === null || state.cash < cost) {
    return { ok: false, newLevel: current, cost: cost ?? 0 };
  }
  state.cash -= cost;
  state.upgrades[category] = current + 1;
  // Installing a mechanical upgrade refreshes that component's condition too
  if (category === 'engine' || category === 'cooling' || category === 'transmission') {
    state.condition.engine = Math.min(100, state.condition.engine + 18);
  } else if (category === 'brakes') {
    state.condition.brakes = Math.min(100, state.condition.brakes + 22);
  } else if (category === 'tyres') {
    state.condition.tyres = Math.min(100, state.condition.tyres + 25);
  } else if (category === 'suspension') {
    state.condition.suspension = Math.min(100, state.condition.suspension + 22);
  } else if (category === 'interior' || category === 'exterior') {
    state.condition.cleanliness = Math.min(100, state.condition.cleanliness + 20);
  }
  return { ok: true, newLevel: current + 1, cost };
}

export function getRepairCost(condition: BusCondition): {
  mechanicalCost: number;
  washCost: number;
  totalCost: number;
  averageCondition: number;
} {
  const missingMech =
    (100 - condition.engine) +
    (100 - condition.brakes) +
    (100 - condition.tyres) +
    (100 - condition.suspension);
  const mechanicalCost = Math.round(missingMech * 1.4);
  const washCost = Math.round((100 - condition.cleanliness) * 0.8);
  const averageCondition = Math.round(
    (condition.engine + condition.brakes + condition.tyres + condition.suspension + condition.cleanliness) / 5
  );
  return {
    mechanicalCost,
    washCost,
    totalCost: mechanicalCost + washCost,
    averageCondition,
  };
}

export function repairBusCondition(
  state: GameState,
  mode: 'mechanical' | 'wash' | 'full'
): { ok: boolean; spent: number } {
  const costs = getRepairCost(state.condition);
  const cost =
    mode === 'mechanical'
      ? costs.mechanicalCost
      : mode === 'wash'
        ? costs.washCost
        : costs.totalCost;
  if (cost <= 0 || state.cash < cost) {
    return { ok: false, spent: 0 };
  }
  state.cash -= cost;
  state.journeyLedger.maintenanceExpense += cost;
  if (mode === 'mechanical' || mode === 'full') {
    state.condition.engine = 100;
    state.condition.brakes = 100;
    state.condition.tyres = 100;
    state.condition.suspension = 100;
  }
  if (mode === 'wash' || mode === 'full') {
    state.condition.cleanliness = 100;
  }
  return { ok: true, spent: cost };
}

export function applyBusPaint(state: GameState, paintId: BusPaintId): { ok: boolean; cost: number } {
  const paint = getPaintDef(paintId);
  if (state.customization.paintId === paint.id) {
    return { ok: false, cost: 0 };
  }
  if (state.cash < paint.cost) {
    return { ok: false, cost: paint.cost };
  }
  state.cash -= paint.cost;
  state.customization.paintId = paint.id;
  return { ok: true, cost: paint.cost };
}

export function setBusName(state: GameState, rawName: string): string {
  const cleaned = rawName.trim().replace(/\s+/g, ' ').slice(0, 32);
  const finalName = cleaned.length >= 2 ? cleaned : 'हिमाल यातायात';
  state.customization.busName = finalName;
  state.profile.busName = finalName;
  return finalName;
}

/**
 * Applies gradual, fair wear during driving (never punishes idling at title or stops).
 */
export function applyDrivingWear(
  state: GameState,
  dt: number,
  harshBraking: boolean
): void {
  if (state.atStop || state.busSpeed <= 0.03) return;
  const mods = computeVehicleModifiers(
    state.upgrades,
    state.condition,
    state.weather === 'rain'
  );
  const speedFactor = state.busSpeed * dt;
  const rainDirt = state.weather === 'rain' ? 1.85 : 1.0;

  state.condition.engine = Math.max(
    18,
    state.condition.engine - speedFactor * 0.048 * mods.wearRateMultiplier
  );
  state.condition.brakes = Math.max(
    18,
    state.condition.brakes - (harshBraking ? dt * 0.45 : speedFactor * 0.032)
  );
  state.condition.tyres = Math.max(
    20,
    state.condition.tyres - speedFactor * 0.035 * (state.weather === 'rain' ? 1.15 : 1.0)
  );
  state.condition.suspension = Math.max(
    22,
    state.condition.suspension - speedFactor * 0.038 * mods.bounceMultiplier
  );
  state.condition.cleanliness = Math.max(
    15,
    state.condition.cleanliness - speedFactor * 0.055 * rainDirt
  );
}

export function getTotalUpgradeLevels(upgrades: GarageUpgrades): number {
  return Object.values(upgrades).reduce((sum, lv) => sum + lv, 0);
}
