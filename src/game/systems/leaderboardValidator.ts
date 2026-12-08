import type { CareerStageId } from '../types';

export type LeaderboardCategory =
  | 'lifetime_net_earnings'
  | 'weekly_earnings'
  | 'monthly_earnings'
  | 'completed_journeys'
  | 'reputation'
  | 'successful_journeys'
  | 'career_stage';

export interface JourneyReceiptPayload {
  journeyId: string;
  playerId: string;
  displayName: string;
  busName: string;
  avatarColor: string;
  careerStage: CareerStageId;
  durationSec: number;
  faresEarned: number;
  bonusEarned: number;
  fuelExpense: number;
  maintenanceExpense: number;
  khalasiWageExpense: number;
  netEarnings: number;
  passengersServed: number;
  reputation: number;
  completedAtMs: number;
}

export interface LeaderboardPlayerRecord {
  playerId: string;
  displayName: string;
  busName: string;
  avatarColor: string;
  careerStage: CareerStageId;
  careerRankOrder: number;
  lifetimeNetEarnings: number;
  weeklyEarnings: number;
  monthlyEarnings: number;
  completedJourneys: number;
  successfulJourneys: number;
  reputation: number;
  lastUpdatedAt: number;
  weekKey: string;
  monthKey: string;
}

const VALID_STAGES: readonly CareerStageId[] = [
  'naya_khalasi',
  'anubhavi_khalasi',
  'baristha_khalasi',
  'driver_training',
  'driver',
  'bus_operator',
];

export function getCareerRankOrder(stage: CareerStageId): number {
  const idx = VALID_STAGES.indexOf(stage);
  return idx >= 0 ? idx : 0;
}

export function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Kathmandu Rider';
  const cleaned = raw
    .replace(/[<>{}\[\]\\\/`]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'Kathmandu Rider';
}

export function sanitizeBusName(raw: unknown): string {
  if (typeof raw !== 'string') return 'हिमाल यातायात';
  const cleaned = raw
    .replace(/[<>{}\[\]\\\/`]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 32);
  return cleaned.length >= 2 ? cleaned : 'हिमाल यातायात';
}

export function sanitizePlayerId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(trimmed)) return null;
  return trimmed;
}

export function sanitizeColor(raw: unknown): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw;
  }
  return '#c45b3b';
}

export interface ReceiptValidationResult {
  valid: boolean;
  reason?: string;
  sanitized?: JourneyReceiptPayload;
}

/**
 * Authoritative server-side receipt validation & anti-cheat rules.
 * Rejects impossible earnings per journey, negative/NaN values, impossibly short
 * journey durations, or tampered arithmetic.
 */
export function validateJourneyReceipt(raw: unknown): ReceiptValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, reason: 'Invalid payload object.' };
  }
  const r = raw as Record<string, unknown>;
  const playerId = sanitizePlayerId(r.playerId);
  if (!playerId) return { valid: false, reason: 'Invalid playerId format.' };

  const journeyId =
    typeof r.journeyId === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(r.journeyId)
      ? r.journeyId
      : null;
  if (!journeyId) return { valid: false, reason: 'Invalid journeyId format.' };

  const careerStage = VALID_STAGES.includes(r.careerStage as CareerStageId)
    ? (r.careerStage as CareerStageId)
    : 'naya_khalasi';

  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
  const durationSec = num(r.durationSec);
  const faresEarned = num(r.faresEarned);
  const bonusEarned = num(r.bonusEarned);
  const fuelExpense = num(r.fuelExpense);
  const maintenanceExpense = num(r.maintenanceExpense);
  const khalasiWageExpense = num(r.khalasiWageExpense);
  const netEarnings = num(r.netEarnings);
  const passengersServed = num(r.passengersServed);
  const reputation = num(r.reputation);
  const completedAtMs = num(r.completedAtMs);

  if (
    [
      durationSec,
      faresEarned,
      bonusEarned,
      fuelExpense,
      maintenanceExpense,
      khalasiWageExpense,
      netEarnings,
      passengersServed,
      reputation,
      completedAtMs,
    ].some((x) => Number.isNaN(x))
  ) {
    return { valid: false, reason: 'Non-finite numeric fields rejected.' };
  }

  // Plausibility & anti-cheat bounds for a single Kalanki->Koteshwor->Kalanki loop
  if (durationSec < 30 || durationSec > 7200) {
    return { valid: false, reason: 'Implausible journey duration.' };
  }
  if (faresEarned < 0 || faresEarned > 4500) {
    return { valid: false, reason: 'Fares outside plausible single-loop range.' };
  }
  if (bonusEarned < 0 || bonusEarned > 1500) {
    return { valid: false, reason: 'Bonus outside plausible single-loop range.' };
  }
  if (fuelExpense < 0 || maintenanceExpense < 0 || khalasiWageExpense < 0) {
    return { valid: false, reason: 'Expenses cannot be negative.' };
  }
  if (passengersServed < 0 || passengersServed > 90) {
    return { valid: false, reason: 'Passenger count outside plausible capacity.' };
  }
  if (reputation < 0 || reputation > 100) {
    return { valid: false, reason: 'Reputation must be 0..100.' };
  }

  // Verify ledger arithmetic matches
  const expectedNet =
    faresEarned + bonusEarned - fuelExpense - maintenanceExpense - khalasiWageExpense;
  if (Math.abs(netEarnings - expectedNet) > 2) {
    return { valid: false, reason: 'Net earnings arithmetic mismatch.' };
  }
  if (netEarnings < -2500 || netEarnings > 5200) {
    return { valid: false, reason: 'Net earnings outside plausible loop range.' };
  }

  return {
    valid: true,
    sanitized: {
      journeyId,
      playerId,
      displayName: sanitizeDisplayName(r.displayName),
      busName: sanitizeBusName(r.busName),
      avatarColor: sanitizeColor(r.avatarColor),
      careerStage,
      durationSec: Math.round(durationSec),
      faresEarned: Math.round(faresEarned),
      bonusEarned: Math.round(bonusEarned),
      fuelExpense: Math.round(fuelExpense),
      maintenanceExpense: Math.round(maintenanceExpense),
      khalasiWageExpense: Math.round(khalasiWageExpense),
      netEarnings: Math.round(expectedNet),
      passengersServed: Math.round(passengersServed),
      reputation: Math.round(reputation),
      completedAtMs: Math.round(completedAtMs),
    },
  };
}

export function getCategoryMetric(
  record: LeaderboardPlayerRecord,
  category: LeaderboardCategory
): number {
  switch (category) {
    case 'lifetime_net_earnings':
      return record.lifetimeNetEarnings;
    case 'weekly_earnings':
      return record.weeklyEarnings;
    case 'monthly_earnings':
      return record.monthlyEarnings;
    case 'completed_journeys':
      return record.completedJourneys;
    case 'reputation':
      return record.reputation;
    case 'successful_journeys':
      return record.successfulJourneys;
    case 'career_stage':
      return record.careerRankOrder;
  }
}

export function sortLeaderboardRecords(
  records: readonly LeaderboardPlayerRecord[],
  category: LeaderboardCategory
): LeaderboardPlayerRecord[] {
  return [...records].sort((a, b) => {
    const diff = getCategoryMetric(b, category) - getCategoryMetric(a, category);
    if (diff !== 0) return diff;
    const lifeDiff = b.lifetimeNetEarnings - a.lifetimeNetEarnings;
    if (lifeDiff !== 0) return lifeDiff;
    return a.displayName.localeCompare(b.displayName);
  });
}
