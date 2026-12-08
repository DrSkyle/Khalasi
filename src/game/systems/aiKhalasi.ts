import { DOORWAY_ZONE, INTERACT_REACH } from '../bus/BusInterior';
import { KATHMANDU_STOPS } from '../data/routes';
import type { GameState, Passenger } from '../types';

export interface AiKhalasiActions {
  walkToX: (state: GameState, targetX: number) => void;
  handBackChange: (state: GameState, passengerId: string, changeGiven: number) => unknown;
  resolveUnderpayment: (
    state: GameState,
    passengerId: string,
    action: 'request_balance' | 'forgive'
  ) => unknown;
  moveSeat: (state: GameState, passengerId: string) => boolean;
  guidePassenger: (state: GameState, passengerId: string) => boolean;
  assistPassenger: (state: GameState, passengerId: string) => boolean;
  callOutToStreet: (state: GameState) => { called: boolean; reason: string };
  emitSignal: (state: GameState, type: 'roof_slap' | 'stop_bell') => void;
}

/**
 * Competent, non-cheating AI Khalasi active when the player is in Driver Mode.
 * Walks physically along the aisle, handles fares/change/seats/guidance/call-outs,
 * and signals the player Driver via realistic Kathmandu roof taps & verbal cues.
 */
export function stepAiKhalasi(
  state: GameState,
  dt: number,
  actions: AiKhalasiActions
): void {
  if (state.phase !== 'PLAYING' || state.career.role !== 'driver') return;

  state.aiKhalasiTimer = Math.max(0, state.aiKhalasiTimer - dt);
  if (state.aiKhalasiTimer > 0) return;

  // Priority 1: If at a stop and waiting commuters exist, stand by doorway and call out
  if (state.atStop) {
    const waitingNearby = state.curbCommuters.some(
      (c) => c.intent === 'waiting_for_route' && c.x >= 500 && c.x <= 890
    );
    const boardingActive =
      state.curbCommuters.some((c) => c.intent === 'boarding') ||
      state.passengers.some(
        (p) => p.state === 'exiting' || (p.state === 'boarding' && p.x >= DOORWAY_ZONE.minX)
      );

    if (waitingNearby && state.callCooldown <= 0) {
      if (Math.abs(state.khalasiX - 646) > 26) {
        actions.walkToX(state, 646);
        state.aiKhalasiTimer = 0.5;
        return;
      }
      actions.callOutToStreet(state);
      state.aiKhalasiTimer = 1.2;
      return;
    }

    // Signal the player Driver once boarding/exiting finishes cleanly!
    if (!boardingActive && !waitingNearby && state.stopWaitTotalElapsed >= 4.0) {
      if (!state.khalasiSpeech) {
        state.khalasiSpeech = 'ठप ठप! गुरुजी, ढोका क्लियर छ — जाऊँ!';
        state.khalasiSpeechTimer = 2.6;
        actions.emitSignal(state, 'roof_slap');
      }
      state.aiKhalasiTimer = 4.5;
      return;
    }
  }

  // Priority 2: While moving, if a rider requested a stop, notify the player Driver!
  if (!state.atStop) {
    const wantsStop = state.passengers.find(
      (p) => p.state !== 'exiting' && p.wantsExit && p.lifecycle === 'EXIT_REQUESTED'
    );
    if (wantsStop && !state.khalasiSpeech) {
      const nextStop = KATHMANDU_STOPS[state.nextStopIndex];
      state.khalasiSpeech = `गुरुजी, यात्रु झर्ने भन्नुभयो — ${nextStop.nepaliName} तिर साइड लगाउनुस्!`;
      state.khalasiSpeechTimer = 2.8;
      actions.emitSignal(state, 'roof_slap');
      state.aiKhalasiTimer = 3.2;
      return;
    }
  }

  // Priority 3: Attend onboard passengers needing fare collection, seat help, guidance, or assist
  const activePax = state.passengers.filter((p) => p.state !== 'exiting' && p.state !== 'boarding');
  const candidate: Passenger | undefined =
    activePax.find((p) => p.fareReady && !p.farePaid) ??
    activePax.find((p) => p.needsSeatHelp || p.sittingWrongSeat) ??
    activePax.find((p) => !p.knowsDestination) ??
    activePax.find((p) => (p.needsZone === 'buda' || p.needsZone === 'apanga') && !p.assisted);

  if (!candidate) {
    state.aiKhalasiTimer = 1.1;
    return;
  }

  // Wait while bus is braking/accelerating hard so Driver must drive smoothly for conductor to work
  if (!state.atStop && Math.abs(state.busAcceleration) > 0.45) {
    state.aiKhalasiTimer = 0.6;
    return;
  }

  const dist = Math.abs(candidate.x - state.khalasiX);
  if (dist > INTERACT_REACH - 8) {
    if (!state.khalasiMoving) {
      actions.walkToX(state, candidate.x);
    }
    state.aiKhalasiTimer = 0.6;
    return;
  }

  // Within physical reach — perform honest conductor work!
  state.khalasiFacing = candidate.x >= state.khalasiX ? 1 : -1;
  if (candidate.fareReady && !candidate.farePaid) {
    if (candidate.tenderedNote < candidate.trueFare) {
      actions.resolveUnderpayment(state, candidate.id, 'request_balance');
    } else {
      const honestChange = Math.max(0, candidate.tenderedNote - candidate.trueFare);
      actions.handBackChange(state, candidate.id, honestChange);
    }
  } else if (candidate.needsSeatHelp || candidate.sittingWrongSeat) {
    actions.moveSeat(state, candidate.id);
  } else if (!candidate.knowsDestination) {
    actions.guidePassenger(state, candidate.id);
  } else if ((candidate.needsZone === 'buda' || candidate.needsZone === 'apanga') && !candidate.assisted) {
    actions.assistPassenger(state, candidate.id);
  }

  state.aiKhalasiTimer = 2.2;
}
