import type { GameState, JourneySettlement } from '../types';
import {
  getCareerRankOrder,
  type JourneyReceiptPayload,
  type LeaderboardCategory,
  type LeaderboardPlayerRecord,
} from './leaderboardValidator';

export interface LeaderboardResponse {
  online: boolean;
  category: LeaderboardCategory;
  currentWeek?: string;
  currentMonth?: string;
  totalPlayers: number;
  activeNow?: number;
  entries: Array<LeaderboardPlayerRecord & { rank: number }>;
  playerRank: number | null;
  playerEntry: (LeaderboardPlayerRecord & { rank: number }) | null;
  storageBackend: 'local_file' | 'postgres' | 'supabase' | 'offline_local';
  error?: string;
}

export function buildLocalFallbackRecord(state: GameState): LeaderboardPlayerRecord {
  const now = new Date();
  return {
    playerId: state.profile.playerId,
    displayName: state.profile.displayName,
    busName: state.customization.busName,
    avatarColor: state.profile.avatarColor,
    careerStage: state.career.stage,
    careerRankOrder: getCareerRankOrder(state.career.stage),
    lifetimeNetEarnings: state.lifetimeEarned,
    weeklyEarnings: state.lifetimeEarned,
    monthlyEarnings: state.lifetimeEarned,
    completedJourneys: state.career.routeLoopsCompleted,
    successfulJourneys: Math.max(state.career.successfulJourneys, state.completedJourneys),
    reputation: state.career.reputation,
    lastUpdatedAt: Date.now(),
    weekKey: `${now.getUTCFullYear()}-W`,
    monthKey: `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`,
  };
}

export async function fetchLeaderboard(
  category: LeaderboardCategory,
  state: GameState,
  searchQuery = ''
): Promise<LeaderboardResponse> {
  try {
    const params = new URLSearchParams({
      category,
      playerId: state.profile.playerId,
    });
    if (searchQuery.trim()) {
      params.set('q', searchQuery.trim());
    }
    const res = await fetch(`/api/leaderboard?${params.toString()}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as LeaderboardResponse;
    return { ...data, online: true };
  } catch {
    // Honest offline fallback: show ONLY the player's own local career record (never fake online players!)
    const localRecord = buildLocalFallbackRecord(state);
    return {
      online: false,
      category,
      totalPlayers: 1,
      entries: [{ ...localRecord, rank: 1 }],
      playerRank: 1,
      playerEntry: { ...localRecord, rank: 1 },
      storageBackend: 'offline_local',
      error: 'Leaderboard server unreachable — showing your local personal record only.',
    };
  }
}

export async function checkBusPlateAvailable(
  plateDigits: string,
  playerId: string
): Promise<{ available: boolean; reason?: string }> {
  try {
    const res = await fetch(
      `/api/plate-check?plate=${encodeURIComponent(plateDigits)}&playerId=${encodeURIComponent(playerId)}`
    );
    if (!res.ok) return { available: true };
    const data = (await res.json()) as { ok?: boolean; available?: boolean };
    if (data?.ok && data.available === false) {
      return {
        available: false,
        reason: `Bus plate बा २ ख ${plateDigits} is already taken by another driver.`,
      };
    }
    return { available: true };
  } catch {
    return { available: true };
  }
}

export async function syncPlayerProfile(
  state: GameState
): Promise<{
  online: boolean;
  ok?: boolean;
  code?: string;
  reason?: string;
  record?: LeaderboardPlayerRecord;
}> {
  try {
    const res = await fetch('/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: state.profile.playerId,
        displayName: state.profile.displayName,
        busName: state.customization.busName,
        avatarColor: state.profile.avatarColor,
        careerStage: state.career.stage,
        reputation: state.career.reputation,
        lifetimeEarned: Math.max(0, Math.round(state.lifetimeEarned)),
        passengersServed: Math.max(
          state.career.successfulJourneys,
          state.completedJourneys
        ),
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      code?: string;
      reason?: string;
      record?: LeaderboardPlayerRecord;
    } | null;
    if (!res.ok || !data) {
      return {
        online: res.status === 409,
        ok: false,
        code: data?.code,
        reason: data?.reason,
      };
    }
    return { online: true, ok: Boolean(data.ok), record: data.record };
  } catch {
    return { online: false };
  }
}

export async function submitJourneySettlement(
  state: GameState,
  settlement: JourneySettlement
): Promise<{ ok: boolean; online: boolean; duplicate?: boolean; reason?: string }> {
  const payload: JourneyReceiptPayload = {
    journeyId: settlement.journeyId,
    playerId: state.profile.playerId,
    displayName: state.profile.displayName,
    busName: state.customization.busName,
    avatarColor: state.profile.avatarColor,
    careerStage: settlement.careerStageAfter,
    durationSec: settlement.durationSec,
    faresEarned: settlement.faresEarned,
    bonusEarned: settlement.bonusEarned,
    fuelExpense: settlement.fuelExpense,
    maintenanceExpense: settlement.maintenanceExpense,
    khalasiWageExpense: settlement.khalasiWageExpense,
    netEarnings: settlement.netEarnings,
    passengersServed: settlement.passengersServed,
    reputation: state.career.reputation,
    completedAtMs: settlement.completedAtMs,
  };

  try {
    const res = await fetch('/api/leaderboard/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      duplicate?: boolean;
      reason?: string;
    };
    return {
      ok: res.ok && Boolean(data.ok),
      online: true,
      duplicate: data.duplicate,
      reason: data.reason,
    };
  } catch {
    return {
      ok: false,
      online: false,
      reason: 'Offline — journey saved locally.',
    };
  }
}
