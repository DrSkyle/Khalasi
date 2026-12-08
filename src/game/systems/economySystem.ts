import type { GameState, JourneyLedger, JourneySettlement, PlayerRole } from '../types';
import { evaluateCareerProgression, getNextMilestoneHint } from './careerSystem';
import { computeVehicleModifiers } from './garageSystem';

export function createFreshJourneyLedger(
  journeyIndex: number,
  rolePlayed: PlayerRole,
  nowMs = Date.now()
): JourneyLedger {
  return {
    journeyIndex,
    startedAtMs: nowMs,
    faresEarned: 0,
    bonusEarned: 0,
    fuelExpense: 0,
    maintenanceExpense: 0,
    khalasiWageExpense: 0,
    passengersServed: 0,
    honestFares: 0,
    eventsHandled: 0,
    distanceUnits: 0,
    smoothDrivingBonus: 0,
    rolePlayed,
  };
}

/**
 * Settles a completed Kalanki -> Balkhu -> Teku -> Ratnapark -> Koteshwor -> Kalanki
 * route loop into a clear, transparent earnings breakdown & net payout.
 */
export function settleCompletedJourney(
  state: GameState,
  nowMs = Date.now()
): JourneySettlement {
  const ledger = state.journeyLedger;
  const mods = computeVehicleModifiers(
    state.upgrades,
    state.condition,
    state.weather === 'rain'
  );

  const durationSec = Math.max(
    45,
    Math.round((nowMs - ledger.startedAtMs) / 1000)
  );

  // Route completion share scales fairly with career ownership & interior comfort
  const routeCompletionBonus =
    (state.ownsBus ? 340 : 220) +
    mods.comfortFareBonus * 10 +
    ledger.smoothDrivingBonus +
    ledger.bonusEarned;

  // Transparent operating expenses:
  // - Fuel scales with fuel efficiency upgrade
  // - Khalasi wage applies only when operating as Driver/Owner with AI Khalasi
  const fuelExpense = Math.round(
    (state.ownsBus ? 75 : 40) * mods.fuelEfficiencyMultiplier
  );
  const khalasiWageExpense =
    state.career.role === 'driver' || state.ownsBus ? 55 : 0;
  const maintenanceExpense = ledger.maintenanceExpense;

  const grossRouteBonus = routeCompletionBonus;
  const routeExpenseDeduction = fuelExpense + khalasiWageExpense;
  const settlementCashDelta = Math.max(40, grossRouteBonus - routeExpenseDeduction);

  state.cash += settlementCashDelta;
  state.lifetimeEarned += settlementCashDelta;

  const netEarnings =
    ledger.faresEarned +
    grossRouteBonus -
    fuelExpense -
    khalasiWageExpense -
    maintenanceExpense;

  const xpEarned =
    85 +
    ledger.passengersServed * 8 +
    ledger.eventsHandled * 16 +
    (state.career.role === 'driver' ? 35 : 0);

  const prevRep = state.career.reputation;
  state.career.xp += xpEarned;
  state.career.routeLoopsCompleted += 1;
  state.career.successfulJourneys += Math.max(1, ledger.passengersServed);

  const promo = evaluateCareerProgression(state);
  const repDelta = state.career.reputation - prevRep;

  const settlement: JourneySettlement = {
    journeyId: `jrn_${state.profile.playerId}_${ledger.journeyIndex}_${nowMs}`,
    journeyIndex: ledger.journeyIndex,
    completedAtMs: nowMs,
    durationSec,
    rolePlayed: ledger.rolePlayed,
    faresEarned: ledger.faresEarned,
    bonusEarned: grossRouteBonus,
    fuelExpense,
    maintenanceExpense,
    khalasiWageExpense,
    netEarnings,
    passengersServed: ledger.passengersServed,
    eventsHandled: ledger.eventsHandled,
    xpEarned,
    reputationDelta: repDelta,
    careerStageAfter: promo.newStage,
    nextMilestoneHint: getNextMilestoneHint(state),
  };

  state.lastSettlement = settlement;
  state.journeyLedger = createFreshJourneyLedger(
    ledger.journeyIndex + 1,
    state.career.role,
    nowMs
  );

  return settlement;
}
