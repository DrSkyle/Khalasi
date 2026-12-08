import { DRIVER_CAREER_COSTS } from '../data/routes';
import type { CareerStageId, CareerState, GameState, PlayerRole } from '../types';

export interface CareerStageDef {
  id: CareerStageId;
  order: number;
  title: string;
  nepaliTitle: string;
  tagline: string;
  requirementsSummary: string;
  minXp: number;
  minReputation: number;
  minJourneys: number;
  requiresLicense?: boolean;
  requiresOwnBus?: boolean;
  requiresTrainingComplete?: boolean;
  unlocksDriverMode?: boolean;
  unlocksOperatorPerks?: boolean;
}

export const CAREER_STAGES: readonly CareerStageDef[] = [
  {
    id: 'naya_khalasi',
    order: 0,
    title: 'New Khalasi',
    nepaliTitle: 'नयाँ खलासी',
    tagline: 'Learning fares, reserved seats, and Kathmandu route rhythm.',
    requirementsSummary: 'Starting rank on the Kalanki–Koteshwor line',
    minXp: 0,
    minReputation: 0,
    minJourneys: 0,
  },
  {
    id: 'anubhavi_khalasi',
    order: 1,
    title: 'Experienced Khalasi',
    nepaliTitle: 'अनुभवी खलासी',
    tagline: 'Quick with change, trusted by regulars and Maila Dai.',
    requirementsSummary: '180 XP · 60 Reputation · 15 Passenger Journeys',
    minXp: 180,
    minReputation: 60,
    minJourneys: 15,
  },
  {
    id: 'baristha_khalasi',
    order: 2,
    title: 'Senior Khalasi',
    nepaliTitle: 'वरिष्ठ खलासी',
    tagline: 'Respected corridor veteran ready to train behind the wheel.',
    requirementsSummary: '520 XP · 70 Reputation · 45 Passenger Journeys',
    minXp: 520,
    minReputation: 70,
    minJourneys: 45,
  },
  {
    id: 'driver_training',
    order: 3,
    title: 'Driver Training',
    nepaliTitle: 'चालक प्रशिक्षण',
    tagline: 'Take the steering wheel with your conductor and master smooth stops.',
    requirementsSummary: '900 XP · 72 Reputation · Driving License OR 75 Journeys',
    minXp: 900,
    minReputation: 72,
    minJourneys: 65,
    unlocksDriverMode: true,
  },
  {
    id: 'driver',
    order: 4,
    title: 'Licensed Driver',
    nepaliTitle: 'चालक',
    tagline: 'Full Kathmandu microbus driver — switch freely between Driver & Khalasi.',
    requirementsSummary: 'Driving License + Complete Driver Training (3 smooth stops & 3 clean starts)',
    minXp: 1200,
    minReputation: 75,
    minJourneys: 75,
    requiresLicense: true,
    requiresTrainingComplete: true,
    unlocksDriverMode: true,
  },
  {
    id: 'bus_operator',
    order: 5,
    title: 'Bus Operator',
    nepaliTitle: 'बस सञ्चालक',
    tagline: 'Proud owner-operator with full customization & highest route share.',
    requirementsSummary: 'Own Microbus (Rs. 28,000) + Licensed Driver rank',
    minXp: 1800,
    minReputation: 78,
    minJourneys: 90,
    requiresLicense: true,
    requiresOwnBus: true,
    unlocksDriverMode: true,
    unlocksOperatorPerks: true,
  },
];

export function createInitialCareerState(
  hasLicense = false,
  ownsBus = false,
  initialReputation = 68
): CareerState {
  const stage: CareerStageId = ownsBus
    ? 'bus_operator'
    : hasLicense
      ? 'driver'
      : 'naya_khalasi';
  return {
    stage,
    xp: ownsBus ? 2000 : hasLicense ? 1250 : 0,
    reputation: Math.max(0, Math.min(100, initialReputation)),
    role: 'khalasi',
    driverUnlocked: hasLicense || ownsBus,
    operatorUnlocked: ownsBus,
    training: {
      smoothStops: hasLicense ? 3 : 0,
      cleanDepartures: hasLicense ? 3 : 0,
      safeCruisingSeconds: hasLicense ? 30 : 0,
      harshBrakes: 0,
      completed: hasLicense || ownsBus,
    },
    routeLoopsCompleted: 0,
    successfulJourneys: 0,
  };
}

export function getCareerStageDef(stageId: CareerStageId): CareerStageDef {
  return CAREER_STAGES.find((s) => s.id === stageId) ?? CAREER_STAGES[0];
}

export function getNextCareerStageDef(stageId: CareerStageId): CareerStageDef | null {
  const cur = getCareerStageDef(stageId);
  return CAREER_STAGES.find((s) => s.order === cur.order + 1) ?? null;
}

export function isTrainingComplete(career: CareerState): boolean {
  const t = career.training;
  return t.completed || (t.smoothStops >= 3 && t.cleanDepartures >= 3 && t.safeCruisingSeconds >= 25);
}

/**
 * Evaluates current XP, reputation, journeys, training, license, and bus ownership
 * to promote the player along the 6-stage career track without losing progress.
 */
export function evaluateCareerProgression(state: GameState): {
  promoted: boolean;
  previousStage: CareerStageId;
  newStage: CareerStageId;
} {
  const c = state.career;
  const previousStage = c.stage;
  c.reputation = Math.round(
    Math.max(0, Math.min(100, state.honestyScore * 0.55 + state.driver.trust * 0.45))
  );

  if (isTrainingComplete(c)) {
    c.training.completed = true;
  }

  let bestOrder = getCareerStageDef(c.stage).order;
  const totalJourneys = Math.max(c.successfulJourneys, state.completedJourneys + state.totalFaresCollected);

  // Stage 1: Anubhavi Khalasi
  if (bestOrder < 1 && c.xp >= 180 && c.reputation >= 60 && totalJourneys >= 15) {
    bestOrder = 1;
  }
  // Stage 2: Baristha Khalasi
  if (bestOrder < 2 && c.xp >= 520 && c.reputation >= 70 && totalJourneys >= 45) {
    bestOrder = 2;
  }
  // Stage 3: Driver Training (unlocks playable Driver Mode for practice!)
  if (
    bestOrder < 3 &&
    ((c.xp >= 900 && c.reputation >= 72 && totalJourneys >= 65) || state.hasLicense)
  ) {
    bestOrder = 3;
    c.driverUnlocked = true;
  }
  // Stage 4: Licensed Driver
  if (bestOrder < 4 && state.hasLicense && c.training.completed) {
    bestOrder = 4;
    c.driverUnlocked = true;
  }
  // Stage 5: Bus Operator
  if (bestOrder < 5 && state.ownsBus && state.hasLicense) {
    bestOrder = 5;
    c.driverUnlocked = true;
    c.operatorUnlocked = true;
  }

  const nextDef = CAREER_STAGES[bestOrder] ?? CAREER_STAGES[0];
  c.stage = nextDef.id;
  if (nextDef.unlocksDriverMode) c.driverUnlocked = true;
  if (nextDef.unlocksOperatorPerks) c.operatorUnlocked = true;

  return {
    promoted: c.stage !== previousStage,
    previousStage,
    newStage: c.stage,
  };
}

export function grantCareerXp(state: GameState, amount: number): {
  promoted: boolean;
  newStage: CareerStageId;
} {
  if (amount > 0) {
    state.career.xp += Math.round(amount);
  }
  const res = evaluateCareerProgression(state);
  return { promoted: res.promoted, newStage: res.newStage };
}

export function isDriverModeEarned(state: GameState): boolean {
  return (
    state.hasLicense ||
    state.career.stage === 'driver_training' ||
    state.career.stage === 'driver' ||
    state.career.stage === 'bus_operator'
  );
}

export function setPlayerRole(
  state: GameState,
  role: PlayerRole,
  opts?: { forcePractice?: boolean }
): { ok: boolean; reason: string } {
  if (role === 'khalasi') {
    state.career.role = 'khalasi';
    state.driverInput.throttle = false;
    state.driverInput.brake = false;
    return { ok: true, reason: 'Switched to Khalasi mode.' };
  }

  // Only allow Driver Mode when legitimately earned via Stage 4 (Driver Training) or Driving License
  const earned = isDriverModeEarned(state);
  const canDrive = earned || Boolean(opts?.forcePractice);

  if (!canDrive) {
    return {
      ok: false,
      reason: `Reach Driver Training (चालक प्रशिक्षण) or earn your License (Rs. ${DRIVER_CAREER_COSTS.drivingLicense.toLocaleString()}) to drive.`,
    };
  }

  state.career.role = 'driver';
  if (earned) {
    state.career.driverUnlocked = true;
  }
  state.selectedPassengerId = null;
  state.pendingInteractPassengerId = null;
  return { ok: true, reason: 'Behind the wheel! Kancha Khalasi is managing the cabin.' };
}

export function getNextMilestoneHint(state: GameState): string {
  const next = getNextCareerStageDef(state.career.stage);
  if (!next) {
    return 'Bus Operator — upgrade your microbus & climb the Kathmandu leaderboard!';
  }
  return `Next: ${next.nepaliTitle} (${next.title}) — ${next.requirementsSummary}`;
}
