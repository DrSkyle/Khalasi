import { DOORWAY_ZONE } from '../bus/BusInterior';
import { PASSENGER_ARCHETYPES } from '../data/passengers';
import { KATHMANDU_STOPS, getActiveSlots } from '../data/routes';
import type {
  BusSlot,
  CurbCommuter,
  GameState,
  Passenger,
  PassengerArchetypeId,
  SeatPreference,
  SeatZoneType,
  WaitingBehavior,
} from '../types';

export const QUEUE_SPACING_PX = 38;
export const DOORWAY_CLEARANCE_MIN_X = 636;
export const PRE_EXIT_STAGING_X = 610;

const RESERVED_ZONES: ReadonlySet<SeatZoneType> = new Set([
  'buda',
  'mahila',
  'apanga',
]);

export interface IndividualTraits {
  walkSpeedOnboard: number;
  boardingDelay: number;
  boardingPatience: number;
  seatPreference: SeatPreference;
  waitingBehavior: WaitingBehavior;
}

function detRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates deterministic, light individual variation for each passenger
 * without introducing complex personality/memory systems.
 */
export function generateIndividualTraits(
  archetype: PassengerArchetypeId,
  seed: number
): IndividualTraits {
  const r1 = detRand(seed * 17 + 3);
  const r2 = detRand(seed * 29 + 7);
  const r3 = detRand(seed * 41 + 11);

  // Archetype-grounded walking speed (elderly & priority riders walk gently, youth briskly)
  let baseSpeed = 114;
  if (
    archetype === 'buda_bajey' ||
    archetype === 'elderly_ama' ||
    archetype === 'apanga_rider'
  ) {
    baseSpeed = 94;
  } else if (archetype === 'parent_child' || archetype === 'tarkari_didi') {
    baseSpeed = 104;
  } else if (
    archetype === 'college_boy' ||
    archetype === 'college_girl' ||
    archetype === 'sneaky_evader'
  ) {
    baseSpeed = 126;
  }
  const walkSpeedOnboard = Math.round(baseSpeed + (r1 - 0.5) * 16);

  // Waiting behavior & hesitant autonomous boarding delay (9.0s..14.2s)
  // Calling out as Khalasi (C / Call) pulls waiting riders straight to the door!
  const waitingBehavior: WaitingBehavior =
    r2 < 0.34 ? 'watchful' : r2 < 0.72 ? 'calm' : 'impatient';
  const baseDelay =
    waitingBehavior === 'impatient'
      ? 9.0
      : waitingBehavior === 'watchful'
        ? 11.0
        : 12.6;
  // Unprompted boarding is slow on purpose: the khalasi is meant to spot and wave people in.
  const boardingDelay = Number(((baseDelay + r3 * 1.6) * 3.4).toFixed(2));

  const boardingPatience = Math.round(
    waitingBehavior === 'impatient'
      ? 14 + r1 * 6
      : waitingBehavior === 'watchful'
        ? 22 + r1 * 8
        : 30 + r1 * 10
  );

  const prefs: SeatPreference[] = ['window', 'aisle', 'front', 'back', 'any'];
  const seatPreference = prefs[Math.floor(r3 * prefs.length)] ?? 'any';

  return {
    walkSpeedOnboard,
    boardingDelay,
    boardingPatience,
    seatPreference,
    waitingBehavior,
  };
}

/**
 * Computes a valid route destination 2–5 stops ahead along KATHMANDU_STOPS.
 */
export function assignRouteDestination(
  boardingStopIndex: number,
  seed: number,
  forcedStops?: number
): { destinationStopIndex: number; stopsRemaining: number } {
  const stopCount = KATHMANDU_STOPS.length;
  const rawStops =
    forcedStops ?? 2 + Math.floor(detRand(seed * 5) * Math.min(4, stopCount - 1));
  const stopsRemaining = Math.max(1, Math.min(stopCount - 1, Math.floor(rawStops)));
  const destinationStopIndex = (boardingStopIndex + stopsRemaining) % stopCount;
  return { destinationStopIndex, stopsRemaining };
}

/**
 * Ranks free slots inside a candidate pool according to an individual's seating preference.
 */
function pickPreferredSlot(
  candidates: BusSlot[],
  preference: SeatPreference
): BusSlot | null {
  if (candidates.length === 0) return null;
  if (preference === 'any') return candidates[0];

  const sorted = [...candidates].sort((a, b) => {
    if (preference === 'window') {
      const aw = a.row === 'back' ? 0 : 1;
      const bw = b.row === 'back' ? 0 : 1;
      if (aw !== bw) return aw - bw;
    } else if (preference === 'aisle') {
      const aa = a.row === 'front' ? 0 : 1;
      const ba = b.row === 'front' ? 0 : 1;
      if (aa !== ba) return aa - ba;
    } else if (preference === 'front') {
      return b.x - a.x;
    } else if (preference === 'back') {
      return a.x - b.x;
    }
    return 0;
  });
  return sorted[0];
}

/**
 * Checks whether any eligible reserved-category rider currently aboard or
 * waiting/approaching outside requires a seat in the given reserved zone.
 */
export function hasEligibleDemandForReservedZone(
  state: GameState,
  zone: SeatZoneType
): boolean {
  if (!RESERVED_ZONES.has(zone)) return false;

  const aboardNeeds = state.passengers.some(
    (p) =>
      p.state !== 'exiting' &&
      p.needsZone === zone &&
      (p.state === 'standing' || p.needsSeatHelp)
  );
  if (aboardNeeds) return true;

  return state.curbCommuters.some((c) => {
    if (c.intent !== 'waiting_for_route' && c.intent !== 'boarding') return false;
    return PASSENGER_ARCHETYPES[c.archetype].needsZone === zone;
  });
}

/**
 * Allocates an appropriate seat or standing position for a boarding passenger
 * while strictly respecting Buda / Mahila / Apanga / General reserved-seat rules.
 *
 * Ordinary (`general`) passengers NEVER take reserved seats when eligible riders
 * require them (or during normal autonomous boarding when general/standing spots exist).
 */
export function allocateSlotForPassenger(
  state: GameState,
  opts: {
    needsZone: SeatZoneType;
    seatPreference: SeatPreference;
    pickyAboutCrowd?: boolean;
    forceWrongSeat?: boolean;
    allowStanding?: boolean;
  }
): BusSlot | null {
  const slots = getActiveSlots(state.busTierIndex, state.upgrades?.capacity ?? 0);
  const occupied = new Set(
    state.passengers
      .filter((p) => p.state !== 'exiting' && p.slotId !== null)
      .map((p) => p.slotId as string)
  );
  const free = slots.filter((s) => !occupied.has(s.id));
  if (free.length === 0) return null;

  const freeGeneral = free.filter((s) => s.zone === 'general');
  const freeStanding = free.filter((s) => s.zone === 'standing');

  // Explicit scenario override (used by initial seeded seat-swap test / starter bus)
  if (opts.needsZone === 'general' && opts.forceWrongSeat === true) {
    const reservedFree = free.filter((s) => RESERVED_ZONES.has(s.zone));
    if (reservedFree.length > 0) return reservedFree[0];
  }

  // 1. Eligible reserved passenger (Buda / Mahila / Apanga)
  if (RESERVED_ZONES.has(opts.needsZone)) {
    const matchingReserved = free.filter((s) => s.zone === opts.needsZone);
    const preferredExact = pickPreferredSlot(matchingReserved, opts.seatPreference);
    if (preferredExact) return preferredExact;

    // Fallback to general seat if their reserved zone is full
    const preferredGen = pickPreferredSlot(freeGeneral, opts.seatPreference);
    if (preferredGen) return preferredGen;

    // Fallback to standing if allowed and rider isn't refusing crowded standing-only buses
    if (opts.allowStanding !== false && !opts.pickyAboutCrowd && freeStanding.length > 0) {
      return freeStanding[0];
    }
    return null;
  }

  // 2. Ordinary (`general`) passenger — prioritize general seats first
  const preferredGen = pickPreferredSlot(freeGeneral, opts.seatPreference);
  if (preferredGen) return preferredGen;

  // If general seats are full, take a valid standing slot (avoiding reserved seats!)
  if (opts.allowStanding !== false && !opts.pickyAboutCrowd && freeStanding.length > 0) {
    return freeStanding[0];
  }

  return null;
}

/**
 * Evaluates whether a roadside commuter can currently board the microbus
 * (checks route match, capacity, reserved-seat availability, and crowd pickiness).
 */
export function canCommuterBoardNow(
  state: GameState,
  commuter: CurbCommuter
): { eligible: boolean; reason: 'ok' | 'off_route' | 'bus_full' | 'no_seats_picky' } {
  if (
    commuter.intent === 'walking_by' ||
    commuter.intent === 'refused' ||
    commuter.intent === 'exited'
  ) {
    return { eligible: false, reason: 'off_route' };
  }

  const def = PASSENGER_ARCHETYPES[commuter.archetype];
  const slot = allocateSlotForPassenger(state, {
    needsZone: def.needsZone,
    seatPreference: commuter.seatPreference,
    pickyAboutCrowd: commuter.pickyAboutCrowd,
    allowStanding: true,
  });

  if (slot) {
    return { eligible: true, reason: 'ok' };
  }

  // Distinguish between completely full vs standing-only rejection by a picky rider
  const anySlotIfStanding = allocateSlotForPassenger(state, {
    needsZone: def.needsZone,
    seatPreference: commuter.seatPreference,
    pickyAboutCrowd: false,
    allowStanding: true,
  });
  if (anySlotIfStanding && commuter.pickyAboutCrowd) {
    return { eligible: false, reason: 'no_seats_picky' };
  }
  return { eligible: false, reason: 'bus_full' };
}

/**
 * Returns true if any passenger is currently occupying the physical doorway
 * threshold (boarding or exiting), so queued commuters wait politely instead
 * of overlapping at the entrance.
 */
export function isDoorwayBusy(state: GameState): boolean {
  return state.passengers.some(
    (p) =>
      (p.state === 'boarding' || p.state === 'exiting') &&
      p.x >= DOORWAY_CLEARANCE_MIN_X
  );
}

/**
 * Computes non-overlapping queue target X positions outside the open doorway
 * for commuters currently in `APPROACHING` / `BOARDING` state.
 */
export function computeDoorwayQueueTargets(
  commuters: readonly CurbCommuter[],
  exitingNearDoor: boolean
): Map<string, number> {
  const approaching = commuters
    .filter((c) => c.intent === 'boarding')
    .sort((a, b) => Math.abs(a.x - DOORWAY_ZONE.thresholdX) - Math.abs(b.x - DOORWAY_ZONE.thresholdX));

  const targets = new Map<string, number>();
  // When an exiting passenger is stepping out, head of queue waits politely beside the sill
  const leadOffset = exitingNearDoor ? 34 : 0;

  approaching.forEach((c, idx) => {
    const targetX = DOORWAY_ZONE.thresholdX + leadOffset + idx * QUEUE_SPACING_PX;
    targets.set(c.id, Math.min(910, targetX));
  });
  return targets;
}

/**
 * Synchronizes a settled passenger's lifecycle between SEATED / STANDING (at stop)
 * and TRAVELLING (in motion), preserving EXIT_REQUESTED / EXITING / FINDING_SEAT.
 */
export function syncTravellingLifecycle(p: Passenger, busMoving: boolean): void {
  if (
    p.lifecycle === 'BOARDING' ||
    p.lifecycle === 'FINDING_SEAT' ||
    p.lifecycle === 'EXIT_REQUESTED' ||
    p.lifecycle === 'EXITING' ||
    p.lifecycle === 'COMPLETED'
  ) {
    return;
  }
  if (busMoving) {
    p.lifecycle = 'TRAVELLING';
  } else {
    p.lifecycle = p.state === 'standing' ? 'STANDING' : 'SEATED';
  }
}
