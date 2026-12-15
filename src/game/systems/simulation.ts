import { getLocationByIndex } from '../data/kathmanduLocations';
import {
  ARCHETYPE_IDS,
  PASSENGER_ARCHETYPES,
  pickLine,
} from '../data/passengers';
import {
  BUS_TIERS,
  DOOR_POS,
  DRIVER_CAREER_COSTS,
  KATHMANDU_STOPS,
  KHALASI_POS,
  NEPALI_MONTHS,
  getActiveSlots,
} from '../data/routes';
import type {
  BusSlot,
  CameraView,
  CurbCommuter,
  GameSettings,
  GameSignal,
  GameState,
  Passenger,
  PassengerArchetypeId,
  SeatPreference,
  SpatialFeedbackKind,
  TimeOfDay,
  WeatherType,
} from '../types';
import {
  WAITING_ZONE,
  WORLD_Y,
  getCommuterTargetY,
} from '../world/WorldGeometry';
import { stepAiKhalasi } from './aiKhalasi';
import {
  createInitialCareerState,
  evaluateCareerProgression,
  grantCareerXp,
} from './careerSystem';
import {
  handleDriverRoofSignal,
  onDriverReachedStop,
  playerDriverSoundHorn,
  playerDriverToggleDoor,
  stepDriverAndVehicle,
} from './driverController';
import {
  createFreshJourneyLedger,
  settleCompletedJourney,
} from './economySystem';
import {
  createInitialDynamicEventState,
  resolveDynamicEvent,
  stepDynamicEvents,
} from './eventSystem';
import {
  generateStudentIdCard,
  isStudentCardLegit,
} from './studentCardSystem';
import {
  computeVehicleModifiers,
  createInitialCondition,
  createInitialCustomization,
  createInitialUpgrades,
} from './garageSystem';
import {
  evaluateAchievements,
  generateDailyObjectives,
  generateWeeklyChallenges,
  getDateKey,
  getWeekKey,
  recordObjectiveMetric,
} from './objectivesSystem';
import {
  buildRegularGreeting,
  getOrCreateRegularMemory,
  getRegularDef,
  pickRegularForStop,
  recordRegularInteraction,
} from './recurringPassengers';
import {
  createInitialTrafficState,
  stepTrafficSystem,
} from './trafficSystem';
import {
  AISLE_MAX_X,
  AISLE_MIN_X,
  BusInterior,
  DOORWAY_ZONE,
  INTERACT_REACH,
  collectAisleObstacles,
} from '../bus/BusInterior';
import {
  PRE_EXIT_STAGING_X,
  allocateSlotForPassenger,
  assignRouteDestination,
  canCommuterBoardNow,
  computeDoorwayQueueTargets,
  generateIndividualTraits,
  isDoorwayBusy,
  syncTravellingLifecycle,
} from './passengerLifecycle';
import { createDefaultProfile, type SavedCareer } from './save';

export { AISLE_MAX_X, AISLE_MIN_X, DOORWAY_ZONE, INTERACT_REACH };

const interiorGeom = new BusInterior(0);

function getInterior(state: GameState): BusInterior {
  interiorGeom.setBusTierIndex(state.busTierIndex);
  return interiorGeom;
}

function setSpatialFeedback(
  state: GameState,
  kind: SpatialFeedbackKind,
  x: number,
  y: number,
  duration = 1.0,
  targetX?: number
): void {
  state.spatialFeedback = {
    kind,
    x,
    y,
    targetX,
    timer: duration,
    maxTimer: duration,
  };
}

export const DEFAULT_SETTINGS: GameSettings = {
  muted: false,
  masterVolume: 0.78,
  sfxVolume: 0.85,
  radioVolume: 0.55,
  reducedMotion: false,
  nepaliScript: 'roman',
};

const OFF_ROUTE_PLACES = ['पाटन', 'लगनखेल', 'चाबहिल', 'स्वयम्भू', 'गोंगबु'];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hashRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function emitSignal(
  state: GameState,
  type: GameSignal['type'],
  payload?: Record<string, unknown>
): void {
  state.pendingSignals.push({ type, payload });
}

export function drainSignals(state: GameState): GameSignal[] {
  if (state.pendingSignals.length === 0) return [];
  const out = state.pendingSignals;
  state.pendingSignals = [];
  return out;
}

export function addNotice(
  state: GameState,
  x: number,
  y: number,
  text: string,
  color = '#f6d67a'
): void {
  state.nextSeq += 1;
  state.notices.push({
    id: `not_${state.nextSeq}`,
    x,
    y,
    text,
    color,
    life: 1.6,
    maxLife: 1.6,
  });
  if (state.notices.length > 8) {
    state.notices.shift();
  }
}

export function getCapacity(state: GameState): {
  seated: number;
  seatedMax: number;
  standing: number;
  standingMax: number;
  total: number;
  max: number;
} {
  const slots = getActiveSlots(state.busTierIndex, state.upgrades?.capacity ?? 0);
  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const active = state.passengers.filter((p) => p.state !== 'exiting');
  let seated = 0;
  let standing = 0;
  for (const p of active) {
    const s = p.slotId ? slotMap.get(p.slotId) : null;
    if (!s) continue;
    if (s.zone === 'standing') standing += 1;
    else seated += 1;
  }
  const seatedMax = slots.filter((s) => s.zone !== 'standing').length;
  const standingMax = slots.filter((s) => s.zone === 'standing').length;
  return {
    seated,
    seatedMax,
    standing,
    standingMax,
    total: active.length,
    max: slots.length,
  };
}

export function addInteractionEffect(
  state: GameState,
  opts: {
    kind: GameState['interactionEffects'][number]['kind'];
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    label: string;
    color: string;
    duration?: number;
  }
): void {
  state.nextSeq += 1;
  const dur = opts.duration ?? 0.95;
  state.interactionEffects.push({
    id: `fx_${state.nextSeq}`,
    kind: opts.kind,
    fromX: opts.fromX,
    fromY: opts.fromY,
    toX: opts.toX,
    toY: opts.toY,
    label: opts.label,
    color: opts.color,
    timer: dur,
    maxTimer: dur,
  });
  if (state.interactionEffects.length > 10) {
    state.interactionEffects.shift();
  }
}

export function getComboMultiplier(streak: number): number {
  if (streak < 2) return 1;
  return Math.min(2, 1 + Math.floor(streak / 2) * 0.25);
}

export function needsStudentCardCheck(p: Passenger | null | undefined): boolean {
  if (!p || p.state === 'exiting') return false;
  return Boolean(p.fareReady && !p.farePaid && p.studentCard && !p.studentCard.inspected);
}

export function needsCashPouch(p: Passenger | null | undefined): boolean {
  if (!p || p.state === 'exiting') return false;
  if (needsStudentCardCheck(p)) return false;
  if (p.pendingShortage > 0) return true;
  return p.fareReady && !p.farePaid && p.tenderedNote !== p.trueFare;
}

export function hasActiveDoorwayTransfer(state: GameState): boolean {
  return state.passengers.some(
    (p) =>
      p.state === 'exiting' ||
      (p.state === 'boarding' && p.x >= DOORWAY_ZONE.minX)
  );
}

function pickBanknote(trueFare: number, seed: number, isEvader = false): number {
  const r = hashRand(seed * 31);
  // Evaders (and occasional forgetful riders) may hand less than the true fare!
  if ((isEvader && r < 0.42) || (!isEvader && r < 0.08 && trueFare >= 25)) {
    const shortBy = r < 0.22 ? 5 : 10;
    return Math.max(10, trueFare - shortBy);
  }
  if (r < 0.34) return trueFare;
  if (r < 0.68) return Math.max(50, Math.ceil(trueFare / 50) * 50);
  if (r < 0.92) return 100;
  return 500;
}

export function createInitialState(saved?: SavedCareer | null): GameState {
  const busTierIndex = saved ? clamp(saved.busTierIndex, 0, BUS_TIERS.length - 1) : 0;
  const today = getDateKey();
  const week = getWeekKey();
  const defaultCustomization = createInitialCustomization();
  const customization = saved?.customization
    ? { ...defaultCustomization, ...saved.customization }
    : defaultCustomization;
  const defaultProfile = createDefaultProfile();
  const profile = saved?.profile
    ? { ...defaultProfile, ...saved.profile }
    : { ...defaultProfile, busName: customization.busName };
  const career = saved?.career
    ? {
        ...createInitialCareerState(saved.hasLicense, saved.ownsBus, saved.driverTrust),
        ...saved.career,
        training: {
          ...createInitialCareerState(saved.hasLicense, saved.ownsBus, saved.driverTrust).training,
          ...(saved.career.training ?? {}),
        },
      }
    : createInitialCareerState(
        saved ? saved.hasLicense : false,
        saved ? saved.ownsBus : false,
        saved ? saved.driverTrust : 68
      );
  const dynamicEvents = createInitialDynamicEventState();
  if (typeof saved?.eventsResolved === 'number') {
    dynamicEvents.eventsResolved = saved.eventsResolved;
  }

  const state: GameState = {
    phase: 'TITLE',
    paused: false,
    view: 'interior',
    viewBlend: 1,
    khalasiX: KHALASI_POS.x,
    khalasiTargetX: null,
    khalasiFacing: -1,
    khalasiMoving: false,
    pendingInteractPassengerId: null,
    pendingBlockedPassengerId: null,
    selectedPassengerId: null,
    spatialFeedback: null,
    callCooldown: 0,
    shoutBeat: 0,
    shoutCombo: 0,
    shoutResult: null,
    comboStreak: 0,
    comboTimer: 0,
    voiceStamina: 100,
    chiyaBoostTimer: 0,
    year: saved ? saved.year : 1,
    month: saved ? saved.month : 1,
    lapsCompleted: saved ? saved.lapsCompleted : 0,
    timeOfDay: 'evening',
    weather: 'clear',
    wiperPhase: 0,
    currentStopIndex: 0,
    nextStopIndex: 1,
    segmentProgress: 0,
    busSpeed: 0.32,
    targetBusSpeed: 0.32,
    busAcceleration: 0,
    suspensionPitch: 0,
    suspensionBounce: 0,
    enginePhase: 0,
    atStop: false,
    isMidRouteStop: false,
    stopWaitRemaining: 25,
    stopWaitTotalElapsed: 0,
    stopRequested: false,
    doorOpen: 0,
    worldScroll: 0,
    shakeTrauma: 0,
    cash: saved ? saved.cash : 120,
    lifetimeEarned: saved ? saved.lifetimeEarned : 120,
    honestyScore: saved ? saved.honestyScore : 75,
    busTierIndex,
    hasLicense: saved ? saved.hasLicense : false,
    ownsBus: saved ? saved.ownsBus : false,
    totalFaresCollected: saved ? saved.totalFaresCollected : 0,
    totalLiesSucceeded: saved ? saved.totalLiesSucceeded : 0,
    totalLiesCaught: saved ? saved.totalLiesCaught : 0,
    totalSeatsMatched: saved ? saved.totalSeatsMatched : 0,
    completedJourneys: 0,
    unpaidExits: 0,
    career,
    driverInput: { throttle: false, brake: false, hornTimer: 0 },
    aiKhalasiTimer: 0.8,
    upgrades: saved?.upgrades ? { ...createInitialUpgrades(), ...saved.upgrades } : createInitialUpgrades(),
    condition: saved?.condition ? { ...createInitialCondition(), ...saved.condition } : createInitialCondition(),
    customization,
    dynamicEvents,
    recurringMemory: saved?.recurringMemory ? { ...saved.recurringMemory } : {},
    journeyLedger: createFreshJourneyLedger((saved?.lapsCompleted ?? 0) + 1, career.role),
    lastSettlement: null,
    dailyDateKey: saved?.dailyDateKey === today ? today : today,
    dailyObjectives:
      saved?.dailyDateKey === today && saved.dailyObjectives?.length
        ? saved.dailyObjectives.map((o) => ({ ...o }))
        : generateDailyObjectives(today),
    weeklyKey: saved?.weeklyKey === week ? week : week,
    weeklyChallenges:
      saved?.weeklyKey === week && saved.weeklyChallenges?.length
        ? saved.weeklyChallenges.map((o) => ({ ...o }))
        : generateWeeklyChallenges(week),
    achievements: saved?.achievements ? [...saved.achievements] : [],
    recentAchievementBanner: null,
    profile,
    driver: {
      name: saved ? saved.driverName : 'माइला दाइ',
      age: saved ? saved.driverAge : 46,
      retired: saved ? saved.driverRetired : false,
      generation: saved ? saved.driverGeneration : 1,
      trust: saved ? saved.driverTrust : 68,
      mood: 'calm',
      state: 'CRUISING',
      stateTimer: 0,
      departureSignaled: false,
      lastReactionTag: null,
      reactionCooldown: 0,
      steeringPhase: 0,
      postureLean: 0,
      speech: null,
      speechTimer: 0,
    },
    khalasiSpeech: null,
    khalasiSpeechTimer: 0,
    khalasiActionTimer: 0,
    passengers: [],
    curbCommuters: [],
    traffic: createInitialTrafficState(),
    notices: [],
    interactionEffects: [],
    pedestrianSpawnTimer: 4.5,
    monthBannerText: null,
    monthBannerTimer: 0,
    nextSeq: 20,
    settings: saved ? { ...DEFAULT_SETTINGS, ...saved.settings } : { ...DEFAULT_SETTINGS },
    pendingSignals: [],
  };

  // Quiet sunset title riders
  const titleSeed: Array<{ arch: PassengerArchetypeId; slotId: string }> = [
    { arch: 'lama_monk', slotId: 's_buda_1' },
    { arch: 'college_boy', slotId: 's_gen_1' },
    { arch: 'mahila_market', slotId: 's_gen_3' },
    { arch: 'buda_bajey', slotId: 's_buda_2' },
  ];
  const slots = getActiveSlots(state.busTierIndex);
  titleSeed.forEach((item, idx) => {
    const def = PASSENGER_ARCHETYPES[item.arch];
    const slot = slots.find((s) => s.id === item.slotId);
    if (!slot) return;
    state.passengers.push({
      id: `title_${idx}`,
      name: def.names[0],
      roleLabel: def.roleLabel,
      archetype: item.arch,
      appearance: { ...def.appearance },
      needsZone: def.needsZone,
      knowsDestination: true,
      boardingStopIndex: 0,
      destinationStopIndex: 3,
      stopsRemaining: 3,
      stopsTraveled: 0,
      midRouteStopProgress: null,
      midRouteStopTriggered: false,
      midRouteMissed: false,
      trueFare: 25,
      tenderedNote: 25,
      fareWaitTimer: 0,
      fareReady: false,
      farePaid: true,
      underpaid: false,
      pendingShortage: 0,
      isStudent: false,
      isEvader: false,
      alertness: def.alertness,
      liedTo: false,
      wantsExit: false,
      slotId: slot.id,
      sittingWrongSeat: false,
      needsSeatHelp: false,
      assisted: false,
      interactCooldown: 0,
      lastDialogueTag: null,
      boardingX: DOORWAY_ZONE.thresholdX,
      x: slot.x,
      y: slot.y,
      targetX: slot.x,
      targetY: slot.y,
      walkSpeed: 112,
      seatPreference: 'any',
      lifecycle: 'TRAVELLING',
      state: 'seated',
      mood: 'calm',
      patience: 100,
      speech: null,
      speechTimer: 0,
      popAnim: 0,
    });
  });

  return state;
}

export function setCameraView(state: GameState, view: CameraView): void {
  state.view = view;
  if (view === 'exterior') {
    state.selectedPassengerId = null;
    state.pendingInteractPassengerId = null;
    state.pendingBlockedPassengerId = null;
  }
}

export function toggleCameraView(state: GameState): void {
  setCameraView(state, state.view === 'exterior' ? 'interior' : 'exterior');
}

/**
 * Returns the nearest valid passenger currently within physical interaction
 * reach and unobstructed line-of-contact from the Khalasi, preferring targets
 * in the direction the Khalasi is facing.
 */
export function getNearestReachablePassenger(state: GameState): Passenger | null {
  const interior = getInterior(state);
  const candidates = state.passengers
    .filter((p) => {
      if (p.state === 'exiting') return false;
      const obstacles = collectAisleObstacles(state.passengers, p.id);
      return interior.canInteractWithTarget(state.khalasiX, p.x, obstacles);
    })
    .sort((a, b) => {
      const aInFront = (a.x - state.khalasiX) * state.khalasiFacing >= -4 ? 0 : 1;
      const bInFront = (b.x - state.khalasiX) * state.khalasiFacing >= -4 ? 0 : 1;
      if (aInFront !== bInFront) return aInFront - bInFront;
      return Math.abs(a.x - state.khalasiX) - Math.abs(b.x - state.khalasiX);
    });
  return candidates[0] ?? null;
}

/** Walk the Khalasi smoothly along the aisle via A/D or arrows with physical collision */
export function moveKhalasiByInput(state: GameState, dir: -1 | 0 | 1, dt: number): void {
  if (dir === 0 || state.phase !== 'PLAYING') {
    if (state.khalasiTargetX === null) state.khalasiMoving = false;
    return;
  }
  const interior = getInterior(state);
  const prevX = state.khalasiX;
  const wasNearDoor = interior.isNearDoorway(prevX);

  state.khalasiTargetX = null;
  state.pendingInteractPassengerId = null;
  state.pendingBlockedPassengerId = null;
  state.khalasiFacing = dir;

  const obstacles = collectAisleObstacles(state.passengers);
  const walkSpeedMult = state.chiyaBoostTimer > 0 ? 1.25 : 1.0;
  const desiredX = prevX + dir * 210 * walkSpeedMult * dt;
  const resolved = interior.resolveAisleMovement(prevX, desiredX, obstacles);
  state.khalasiX = resolved.x;
  const moved = Math.abs(resolved.x - prevX) > 0.05;
  state.khalasiMoving = moved;

  if (resolved.blockedBy) {
    if (
      !state.spatialFeedback ||
      state.spatialFeedback.kind !== 'blocked' ||
      state.spatialFeedback.timer < 0.35
    ) {
      setSpatialFeedback(
        state,
        'blocked',
        resolved.blockedBy.x,
        KHALASI_POS.y,
        1.0
      );
      if (!state.khalasiSpeech) {
        state.khalasiSpeech = 'अलि साइड दिनुस् न, बाटो रोकियो।';
        state.khalasiSpeechTimer = 1.9;
      }
    }
  } else if (moved && !wasNearDoor && interior.isNearDoorway(state.khalasiX)) {
    setSpatialFeedback(
      state,
      'reached_doorway',
      DOORWAY_ZONE.thresholdX,
      DOORWAY_ZONE.interiorY,
      0.85
    );
  }

  // Auto-close passenger interaction if Khalasi walks out of physical reach
  if (state.selectedPassengerId) {
    const sel = state.passengers.find((p) => p.id === state.selectedPassengerId);
    if (!sel || Math.abs(sel.x - state.khalasiX) > INTERACT_REACH + 6) {
      state.selectedPassengerId = null;
    }
  }
}

/**
 * Click a passenger: compute a valid natural stand-off position along the
 * walkable aisle, walk there cleanly, face the passenger, and open interaction
 * only upon reaching them. If blocked by an aisle obstacle, stop at the nearest
 * valid spot and communicate that interaction is unavailable.
 */
export function walkToPassenger(state: GameState, passengerId: string | null): void {
  if (!passengerId) {
    state.selectedPassengerId = null;
    state.pendingInteractPassengerId = null;
    state.pendingBlockedPassengerId = null;
    return;
  }
  const p = state.passengers.find((x) => x.id === passengerId && x.state !== 'exiting');
  if (!p) {
    state.selectedPassengerId = null;
    state.pendingInteractPassengerId = null;
    state.pendingBlockedPassengerId = null;
    return;
  }

  // Do not restart or spam while already walking to this same passenger
  if (
    state.pendingInteractPassengerId === p.id &&
    state.khalasiTargetX !== null &&
    state.khalasiMoving
  ) {
    return;
  }

  const interior = getInterior(state);
  const obstacles = collectAisleObstacles(state.passengers, p.id);
  const plan = interior.planPassengerApproach(state.khalasiX, p.x, obstacles);

  if (plan.reachable) {
    const alreadyInPosition =
      Math.abs(state.khalasiX - plan.targetX) <= 10 &&
      interior.canInteractWithTarget(state.khalasiX, p.x, obstacles);

    if (alreadyInPosition) {
      state.khalasiTargetX = null;
      state.pendingInteractPassengerId = null;
      state.pendingBlockedPassengerId = null;
      state.khalasiMoving = false;
      state.khalasiFacing = p.x >= state.khalasiX ? 1 : -1;
      setSpatialFeedback(state, 'reached_passenger', p.x, KHALASI_POS.y, 0.75);
      openPassengerInteraction(state, p);
      return;
    }

    state.selectedPassengerId = null;
    state.pendingBlockedPassengerId = null;
    state.khalasiTargetX = plan.targetX;
    state.pendingInteractPassengerId = p.id;
    state.khalasiFacing = plan.targetX >= state.khalasiX ? 1 : -1;
    state.khalasiMoving = true;
    return;
  }

  // Blocked by an aisle obstacle: walk to nearest valid position, then notify
  state.selectedPassengerId = null;
  state.pendingInteractPassengerId = null;
  if (Math.abs(plan.targetX - state.khalasiX) <= 6) {
    state.khalasiTargetX = null;
    state.khalasiMoving = false;
    state.pendingBlockedPassengerId = null;
    state.khalasiFacing = p.x >= state.khalasiX ? 1 : -1;
    setSpatialFeedback(
      state,
      'blocked',
      plan.blockedBy ? plan.blockedBy.x : state.khalasiX,
      KHALASI_POS.y,
      1.2,
      p.x
    );
    state.khalasiSpeech = 'बाटो रोकियो, त्यहाँ पुग्न मिलेन!';
    state.khalasiSpeechTimer = 2.2;
  } else {
    state.khalasiTargetX = plan.targetX;
    state.pendingBlockedPassengerId = p.id;
    state.khalasiFacing = plan.targetX >= state.khalasiX ? 1 : -1;
    state.khalasiMoving = true;
  }
}

/** Walk the Khalasi to any valid X spot in the walkable aisle */
export function walkKhalasiToX(state: GameState, wx: number): void {
  state.selectedPassengerId = null;
  state.pendingInteractPassengerId = null;
  state.pendingBlockedPassengerId = null;

  const interior = getInterior(state);
  const obstacles = collectAisleObstacles(state.passengers);
  const resolved = interior.resolveAisleMovement(state.khalasiX, wx, obstacles);

  if (Math.abs(resolved.x - state.khalasiX) <= 4) {
    state.khalasiTargetX = null;
    state.khalasiMoving = false;
    if (resolved.blockedBy) {
      state.khalasiFacing = resolved.blockedBy.x >= state.khalasiX ? 1 : -1;
      setSpatialFeedback(state, 'blocked', resolved.blockedBy.x, KHALASI_POS.y, 1.1);
      state.khalasiSpeech = 'बाटो रोकियो, अगाडि जान मिलेन।';
      state.khalasiSpeechTimer = 2.0;
    }
    return;
  }

  state.khalasiTargetX = resolved.x;
  state.khalasiFacing = resolved.x >= state.khalasiX ? 1 : -1;
  state.khalasiMoving = true;
}

export function cancelPassengerInteraction(state: GameState): void {
  state.selectedPassengerId = null;
  state.pendingInteractPassengerId = null;
  state.pendingBlockedPassengerId = null;
}

function openPassengerInteraction(state: GameState, p: Passenger): void {
  // 1. Active shortchange dispute -> open Cash Pouch resolution immediately
  if (p.pendingShortage > 0) {
    state.selectedPassengerId = p.id;
    return;
  }

  // 1b. Student ID Card inspection ("Papers, Please" on a microbus!)
  if (needsStudentCardCheck(p)) {
    state.selectedPassengerId = p.id;
    emitSignal(state, 'note_rustle');
    p.speech = 'दाइ, विद्यार्थी कार्ड छ — ४५% छुट दिनुस् है!';
    p.speechTimer = 3.0;
    return;
  }

  // 2. Ready to pay fare
  if (p.fareReady && !p.farePaid) {
    // Exact fare: collect seamlessly in-world WITHOUT popping up a card!
    if (p.tenderedNote === p.trueFare) {
      state.khalasiSpeech = 'धन्यवाद दाइ!';
      state.khalasiSpeechTimer = 1.8;
      emitSignal(state, 'note_rustle');
      handBackChange(state, p.id, 0);
      return;
    }
    // Overpayment needing change OR underpayment shortage -> open tactile Cash Pouch
    state.selectedPassengerId = p.id;
    emitSignal(state, 'note_rustle');
    if (p.tenderedNote < p.trueFare) {
      p.speech = `ल है भाइ, रू ${p.tenderedNote} छ।`;
      p.speechTimer = 2.8;
    } else if (!p.speech && p.lastDialogueTag !== 'offer_note') {
      p.speech = 'ल भाइ, पैसा फिर्ता दिनुस् है।';
      p.speechTimer = 2.6;
      p.lastDialogueTag = 'offer_note';
    }
    return;
  }

  // 3. Stop request active while moving -> acknowledge & signal driver directly!
  if (p.wantsExit && !state.atStop && !state.stopRequested) {
    state.khalasiSpeech = 'हुन्छ, अलि अगाडि रोकिदिन्छु।';
    state.khalasiSpeechTimer = 2.2;
    slapRoofAction(state);
    return;
  }

  // 4. Reserved-seat help or hogging -> resolve directly in-world without popup!
  if (p.needsSeatHelp || p.sittingWrongSeat) {
    askPassengerToMoveSeat(state, p.id);
    return;
  }

  // 5. Confused about destination -> guide directly in-world without popup!
  if (!p.knowsDestination) {
    guidePassenger(state, p.id);
    return;
  }

  // 6. Elderly / priority gentle assistance -> help directly in-world without popup!
  if ((p.needsZone === 'buda' || p.needsZone === 'apanga') && !p.assisted) {
    assistPassenger(state, p.id);
    return;
  }

  // 7. Not ready to pay yet -> politely ask for fare in Devanagari (no Cash Pouch popup until note is out!)
  if (!p.farePaid && !p.fareReady) {
    state.selectedPassengerId = p.id;
    if (p.interactCooldown <= 0) {
      state.khalasiSpeech = 'दाइ, भाडा दिनुस् न।';
      state.khalasiSpeechTimer = 2.0;
      if (p.fareWaitTimer > 2.5) {
        p.fareWaitTimer = 2.2;
      }
      if (p.lastDialogueTag !== 'asking_fare') {
        p.speech = 'एकैछिन है, पैसा निकाल्दैछु।';
        p.speechTimer = 2.6;
        p.lastDialogueTag = 'asking_fare';
      }
      p.interactCooldown = 3.5;
    }
    return;
  }

  // 8. Settled passenger -> brief friendly Nepali check-in without popup or repetition
  state.selectedPassengerId = null;
  if (p.interactCooldown <= 0) {
    const dest = KATHMANDU_STOPS[p.destinationStopIndex];
    state.khalasiSpeech = 'कहाँसम्म जाने हो?';
    state.khalasiSpeechTimer = 1.9;
    p.speech = `${dest.nepaliName} मा झर्ने हो।`;
    p.speechTimer = 2.4;
    p.interactCooldown = 5.0;
    p.lastDialogueTag = 'dest_checkin';
  }
}

export function interactNearestPassenger(state: GameState): boolean {
  // Prevent repeatedly triggering interactions while actively auto-walking across the aisle
  if (state.khalasiMoving && state.khalasiTargetX !== null) {
    return false;
  }

  const target = getNearestReachablePassenger(state);
  if (target) {
    // Already interacting with this passenger — do not spam-retrigger
    if (state.selectedPassengerId === target.id) {
      return false;
    }
    state.khalasiTargetX = null;
    state.khalasiMoving = false;
    state.khalasiFacing = target.x >= state.khalasiX ? 1 : -1;
    setSpatialFeedback(state, 'reached_passenger', target.x, KHALASI_POS.y, 0.75);
    openPassengerInteraction(state, target);
    return true;
  }

  // No reachable passenger — distinguish between blocked vs too far away
  const interior = getInterior(state);
  const activePax = state.passengers.filter((p) => p.state !== 'exiting');
  if (activePax.length === 0) return false;

  const inRangeBlocked = activePax
    .filter((p) => interior.isWithinInteractReach(state.khalasiX, p.x))
    .sort((a, b) => Math.abs(a.x - state.khalasiX) - Math.abs(b.x - state.khalasiX))[0];

  if (inRangeBlocked) {
    state.khalasiFacing = inRangeBlocked.x >= state.khalasiX ? 1 : -1;
    setSpatialFeedback(state, 'blocked', state.khalasiX, KHALASI_POS.y, 1.1, inRangeBlocked.x);
    state.khalasiSpeech = 'बाटो रोकियो, छुन मिलेन!';
    state.khalasiSpeechTimer = 2.0;
    return false;
  }

  const closestOutOfReach = [...activePax].sort(
    (a, b) => Math.abs(a.x - state.khalasiX) - Math.abs(b.x - state.khalasiX)
  )[0];
  if (closestOutOfReach) {
    state.khalasiFacing = closestOutOfReach.x >= state.khalasiX ? 1 : -1;
    setSpatialFeedback(
      state,
      'too_far',
      state.khalasiX,
      KHALASI_POS.y,
      1.15,
      closestOutOfReach.x
    );
    state.khalasiSpeech = 'अलि नजिक जानुपर्छ।';
    state.khalasiSpeechTimer = 1.9;
  }
  return false;
}

export function refreshSeatFlags(state: GameState): void {
  const slots = getActiveSlots(state.busTierIndex);
  const slotMap = new Map(slots.map((s) => [s.id, s]));

  const standingPriority = new Set<string>();
  for (const p of state.passengers) {
    if (p.state === 'exiting' || !p.slotId) continue;
    const slot = slotMap.get(p.slotId);
    if (
      slot &&
      slot.zone === 'standing' &&
      (p.needsZone === 'buda' || p.needsZone === 'mahila' || p.needsZone === 'apanga')
    ) {
      p.needsSeatHelp = true;
      standingPriority.add(p.needsZone);
    } else {
      p.needsSeatHelp = false;
    }
  }

  for (const p of state.passengers) {
    if (p.state === 'exiting' || !p.slotId) {
      p.sittingWrongSeat = false;
      continue;
    }
    const slot = slotMap.get(p.slotId);
    if (
      slot &&
      (slot.zone === 'buda' || slot.zone === 'mahila' || slot.zone === 'apanga') &&
      p.needsZone === 'general'
    ) {
      p.sittingWrongSeat = standingPriority.has(slot.zone) || standingPriority.size > 0;
    } else {
      p.sittingWrongSeat = false;
    }
  }
}

export function boardPassenger(
  state: GameState,
  opts?: {
    archetype?: PassengerArchetypeId;
    fromCommuter?: CurbCommuter;
    seatPreference?: SeatPreference;
    pickyAboutCrowd?: boolean;
    forceFareReady?: boolean;
    forceTenderedNote?: number;
    forceWrongSeat?: boolean;
    forceConfused?: boolean;
    forceStopsRemaining?: number;
    forceMidRouteProgress?: number | null;
    forceAlertness?: number;
    skipStudentCard?: boolean;
    forceStudentCard?: boolean;
  }
): Passenger | null {
  state.nextSeq += 1;
  const seq = state.nextSeq;
  const arch: PassengerArchetypeId =
    opts?.archetype ??
    opts?.fromCommuter?.archetype ??
    ARCHETYPE_IDS[Math.floor(hashRand(seq * 13 + state.lapsCompleted) * ARCHETYPE_IDS.length)];
  const def = PASSENGER_ARCHETYPES[arch];
  const traits = generateIndividualTraits(arch, seq);
  const seatPreference =
    opts?.seatPreference ?? opts?.fromCommuter?.seatPreference ?? traits.seatPreference;
  const walkSpeed = opts?.fromCommuter?.walkSpeedOnboard ?? traits.walkSpeedOnboard;

  const slot = allocateSlotForPassenger(state, {
    needsZone: def.needsZone,
    seatPreference,
    pickyAboutCrowd: opts?.pickyAboutCrowd ?? opts?.fromCommuter?.pickyAboutCrowd ?? false,
    forceWrongSeat: opts?.forceWrongSeat,
    allowStanding: true,
  });
  if (!slot) return null;

  const stop = KATHMANDU_STOPS[state.currentStopIndex];
  const tier = BUS_TIERS[state.busTierIndex];
  const mods = computeVehicleModifiers(state.upgrades, state.condition, state.weather === 'rain');
  const regularId = opts?.fromCommuter?.regularId ?? null;
  const regularDef = regularId ? getRegularDef(regularId) : null;
  const regularMem = regularId ? getOrCreateRegularMemory(state, regularId) : null;

  // REALISTIC MULTI-STOP RIDES: valid destination 2 to 4 stops ahead on KATHMANDU_STOPS
  const routeDest = assignRouteDestination(
    state.currentStopIndex,
    seq,
    opts?.forceStopsRemaining ?? opts?.fromCommuter?.stopsPlanned
  );
  const stopsRemaining = routeDest.stopsRemaining;
  const destIndex = routeDest.destinationStopIndex;
  const isStudent = hashRand(seq * 11) < def.studentChance;
  const isEvader = regularDef ? false : hashRand(seq * 17) < def.evaderChance;
  const knowsDest = opts?.forceConfused
    ? false
    : regularDef
      ? true
      : hashRand(seq * 23) < def.knowsDestChance;

  const rawFare =
    stop.baseFare + tier.fareBonus + mods.comfortFareBonus + Math.min(3, stopsRemaining - 1) * 5;
  const studentName =
    regularDef?.nepaliName ?? opts?.fromCommuter?.name ?? def.names[seq % def.names.length];
  const wantsCardCheck =
    !opts?.skipStudentCard &&
    (opts?.forceStudentCard ||
      ((arch === 'college_boy' || arch === 'college_girl') &&
        isStudent &&
        hashRand(seq * 59) < 0.55));
  const studentCard = wantsCardCheck
    ? generateStudentIdCard(studentName, rawFare, seq)
    : null;
  const trueFare = studentCard
    ? rawFare
    : isStudent
      ? Math.max(15, Math.round((rawFare * 0.65) / 5) * 5)
      : rawFare;
  const tenderedNote =
    opts?.forceTenderedNote ??
    (studentCard ? rawFare : pickBanknote(trueFare, seq, isEvader));

  // Realistic delay (16–32s) after settling in before reaching for their wallet!
  const fareWaitTimer = opts?.forceFareReady ? 0 : 16 + Math.floor(hashRand(seq * 37) * 16);

  // Mid-route dropoff ONLY triggers on their final stretch (stopsRemaining === 1), never on the first stretch!
  let midRouteStopProgress: number | null = null;
  if (opts?.forceMidRouteProgress !== undefined) {
    midRouteStopProgress = opts.forceMidRouteProgress;
  } else if (hashRand(seq * 41) < 0.45) {
    midRouteStopProgress = 0.35 + hashRand(seq * 43) * 0.45;
  }

  const p: Passenger = {
    id: `pax_${seq}`,
    name: regularDef?.nepaliName ?? opts?.fromCommuter?.name ?? def.names[seq % def.names.length],
    roleLabel: regularDef?.occupation ?? def.roleLabel,
    archetype: arch,
    appearance: regularDef ? { ...regularDef.appearance } : { ...def.appearance },
    needsZone: def.needsZone,
    knowsDestination: knowsDest,
    boardingStopIndex: state.currentStopIndex,
    destinationStopIndex: destIndex,
    stopsRemaining,
    stopsTraveled: 0,
    midRouteStopProgress,
    midRouteStopTriggered: false,
    midRouteMissed: false,
    trueFare,
    tenderedNote,
    fareWaitTimer,
    fareReady: Boolean(opts?.forceFareReady),
    farePaid: false,
    underpaid: tenderedNote < trueFare,
    pendingShortage: 0,
    isStudent,
    studentCard,
    isEvader,
    alertness: opts?.forceAlertness ?? def.alertness,
    liedTo: false,
    wantsExit: false,
    slotId: slot.id,
    sittingWrongSeat: false,
    needsSeatHelp: false,
    assisted: false,
    interactCooldown: 0,
    lastDialogueTag: null,
    regularId,
    boardingX: DOORWAY_ZONE.thresholdX,
    x: DOORWAY_ZONE.thresholdX,
    y: DOORWAY_ZONE.interiorY,
    targetX: slot.x,
    targetY: slot.y,
    walkSpeed,
    seatPreference: regularDef?.seatPreference ?? seatPreference,
    lifecycle: 'BOARDING',
    state: 'boarding',
    mood: knowsDest ? 'calm' : 'confused',
    patience: 94,
    speech: regularDef && regularMem ? buildRegularGreeting(regularDef, regularMem) : null,
    speechTimer: regularDef && regularMem ? 3.8 : 0,
    popAnim: 0,
  };

  state.passengers.push(p);
  refreshSeatFlags(state);
  return p;
}

/**
 * Spawns ONE realistic sidewalk pedestrian strolling in from the edge of the street.
 * Grounded to location identity (Kalanki, Balkhu, Teku, Ratnapark, Koteshwor) & recurring regulars.
 */
export function spawnStreetPedestrian(
  state: GameState,
  opts?: {
    archetype?: PassengerArchetypeId;
    forceIntent?: CurbCommuter['intent'];
    x?: number;
    boardingDelay?: number;
    pickyAboutCrowd?: boolean;
    forcedStops?: number;
    forceRegular?: boolean;
  }
): CurbCommuter | null {
  if (state.curbCommuters.length >= 5) return null;
  state.nextSeq += 1;
  const seq = state.nextSeq;
  const loc = getLocationByIndex(state.currentStopIndex);
  const mods = computeVehicleModifiers(state.upgrades, state.condition, state.weather === 'rain');

  // ~24% chance a waiting commuter at this stop is a recurring Kathmandu regular
  const wantsRegular =
    opts?.forceRegular || (!opts?.archetype && hashRand(seq * 19 + state.currentStopIndex) < 0.24);
  const regular = wantsRegular ? pickRegularForStop(state, loc.id, seq) : null;

  const arch: PassengerArchetypeId =
    opts?.archetype ??
    regular?.archetype ??
    (hashRand(seq * 29 + state.worldScroll) < 0.65 && loc.featuredArchetypes.length > 0
      ? loc.featuredArchetypes[seq % loc.featuredArchetypes.length]
      : ARCHETYPE_IDS[Math.floor(hashRand(seq * 29 + state.worldScroll) * ARCHETYPE_IDS.length)]);
  const def = PASSENGER_ARCHETYPES[arch];
  const traits = generateIndividualTraits(arch, seq);
  const routeDest = assignRouteDestination(state.currentStopIndex, seq, opts?.forcedStops);

  const fromRight = hashRand(seq * 53) > 0.35;
  const spawnX = opts?.x ?? (fromRight ? 920 : 40);
  const walkDir: -1 | 1 = fromRight ? -1 : 1;

  // Location demand + exterior curb appeal boost waiting ratio naturally
  const stopDemandBoost = (loc.demand - 4) * 0.06 + mods.curbAttractionBonus;
  const intent: CurbCommuter['intent'] =
    opts?.forceIntent ??
    (regular || hashRand(seq * 61) < 0.44 + stopDemandBoost ? 'waiting_for_route' : 'walking_by');

  const propRoll = hashRand(seq * 73);
  const activityProp: CurbCommuter['activityProp'] =
    arch === 'tarkari_didi' || arch === 'mahila_market'
      ? 'tarkari_basket'
      : propRoll < 0.36
        ? 'shopping_bags'
        : 'none';

  const ped: CurbCommuter = {
    id: `ped_${seq}`,
    archetype: arch,
    appearance: regular ? { ...regular.appearance } : { ...def.appearance },
    name: regular ? regular.nepaliName : def.names[seq % def.names.length],
    x: spawnX,
    y:
      intent === 'waiting_for_route' && state.atStop && spawnX >= WAITING_ZONE.minX - 20
        ? WORLD_Y.waitingArea
        : WORLD_Y.farSidewalkWalk,
    walkDir,
    walkSpeed: 24 + hashRand(seq * 67) * 26,
    walkSpeedOnboard: traits.walkSpeedOnboard,
    intent,
    lifecycle: 'WAITING',
    boardingStopIndex: state.currentStopIndex,
    destinationStopIndex: routeDest.destinationStopIndex,
    stopsPlanned: routeDest.stopsRemaining,
    boardingDelay: opts?.boardingDelay ?? traits.boardingDelay,
    boardingPatience: traits.boardingPatience,
    seatPreference: regular?.seatPreference ?? traits.seatPreference,
    waitingBehavior: traits.waitingBehavior,
    offRoutePlace: OFF_ROUTE_PLACES[seq % OFF_ROUTE_PLACES.length],
    pickyAboutCrowd:
      opts?.pickyAboutCrowd ??
      (def.needsZone !== 'general' || arch === 'office_dai' || hashRand(seq * 71) < 0.35),
    waving: intent === 'waiting_for_route' && traits.waitingBehavior !== 'calm',
    lookingAtBus: intent === 'waiting_for_route',
    activityProp,
    regularId: regular?.id ?? null,
    speech: null,
    speechTimer: 0,
  };

  state.curbCommuters.push(ped);
  return ped;
}

export function startGame(state: GameState, startInside = false): void {
  state.phase = 'PLAYING';
  state.paused = false;
  state.view = startInside ? 'interior' : 'exterior';
  state.viewBlend = startInside ? 1 : 0;
  state.khalasiX = KHALASI_POS.x;
  state.khalasiTargetX = null;
  state.khalasiFacing = -1;
  state.khalasiMoving = false;
  state.pendingInteractPassengerId = null;
  state.pendingBlockedPassengerId = null;
  state.selectedPassengerId = null;
  state.spatialFeedback = null;
  state.callCooldown = 0;
  state.shoutBeat = 0;
  state.shoutCombo = 0;
  state.shoutResult = null;
  state.comboStreak = 0;
  state.comboTimer = 0;
  state.voiceStamina = 100;
  state.chiyaBoostTimer = 0;
  state.completedJourneys = 0;
  state.unpaidExits = 0;
  state.passengers = [];
  state.curbCommuters = [];
  state.traffic = createInitialTrafficState();
  state.notices = [];
  state.interactionEffects = [];
  state.currentStopIndex = 0;
  state.nextStopIndex = 1;
  state.segmentProgress = 0;
  state.atStop = true;
  state.isMidRouteStop = false;
  state.stopWaitRemaining = 25;
  state.stopWaitTotalElapsed = 0;
  state.stopRequested = false;
  state.doorOpen = 1;
  state.busSpeed = 0;
  state.targetBusSpeed = 0;
  state.busAcceleration = 0;
  state.suspensionPitch = 0;
  state.suspensionBounce = 0;
  state.enginePhase = 0;
  state.driver.state = 'WAITING_AT_STOP';
  state.driver.stateTimer = 0;
  state.driver.departureSignaled = false;
  state.driver.lastReactionTag = 'start_kalanki';
  state.driver.reactionCooldown = 4.0;
  state.driver.postureLean = 0;
  state.driver.mood = 'calm';
  state.timeOfDay = 'evening';
  state.weather = 'clear';
  state.wiperPhase = 0;
  state.driverInput = { throttle: false, brake: false, hornTimer: 0 };
  state.dynamicEvents.active = null;
  state.dynamicEvents.cooldown = 14;
  state.lastSettlement = null;
  state.journeyLedger = createFreshJourneyLedger(state.lapsCompleted + 1, state.career.role);

  // Seed ONLY 3 realistic passengers already settled in the bus (multi-stop journeys!)
  boardPassenger(state, {
    archetype: 'lama_monk',
    forceFareReady: true,
    forceTenderedNote: 50,
    forceStopsRemaining: 3,
    forceWrongSeat: false,
    skipStudentCard: true,
  });
  boardPassenger(state, {
    archetype: 'college_boy',
    forceWrongSeat: true,
    forceFareReady: false,
    forceTenderedNote: 100,
    forceStopsRemaining: 2,
    skipStudentCard: true,
  });
  boardPassenger(state, {
    archetype: 'mahila_market',
    forceFareReady: false,
    forceTenderedNote: 100,
    forceStopsRemaining: 4,
    skipStudentCard: true,
  });

  for (const p of state.passengers) {
    p.x = p.targetX;
    p.y = p.targetY;
    p.state = p.slotId?.startsWith('st_') ? 'standing' : 'seated';
    p.lifecycle = p.state === 'standing' ? 'STANDING' : 'SEATED';
    p.speech = null;
    p.speechTimer = 0;
  }
  refreshSeatFlags(state);

  // Realistic street: 1 commuter waiting for our route + 1 passerby going elsewhere (NOT a flood!)
  const starterWaiter = spawnStreetPedestrian(state, {
    forceIntent: 'waiting_for_route',
    x: 745,
  });
  if (starterWaiter) {
    const destNep = KATHMANDU_STOPS[starterWaiter.destinationStopIndex].nepaliName;
    starterWaiter.speech = `${destNep} जाने हो?`;
    starterWaiter.speechTimer = 3.2;
  }
  spawnStreetPedestrian(state, { forceIntent: 'walking_by', x: 540 });

  state.driver.speech = 'कलङ्कीमा छौँ — अलि कुर्ने कि जाने भाइ?';
  state.driver.speechTimer = 3.8;
  emitSignal(state, 'door_open');
}

export function setStopWaitDuration(state: GameState, seconds: number): void {
  if (!state.atStop) return;
  state.stopWaitRemaining = clamp(seconds, 5, 90);
}

export function extendStopWait(state: GameState, extraSeconds: number): void {
  if (!state.atStop) return;
  state.stopWaitRemaining = clamp(state.stopWaitRemaining + extraSeconds, 5, 120);
  state.khalasiSpeech = 'अलि कुरौँ गुरुजी।';
  state.khalasiSpeechTimer = 2.0;
}

/**
 * REALISTIC KHALASI CALL-OUT:
 * - Has a real 3.8-second voice cooldown (cannot spam-click!).
 * - NEVER spawns magical NPCs out of thin air!
 * - Only convinces an existing sidewalk pedestrian near the bus who is ACTUALLY going our route.
 * - Picky commuters refuse if no seats are left!
 */
function CURB_BANTER(dest: string, behavior: string): string[] {
  const common = [
    `दाइ, ${dest} जान्छ?`,
    'ए खलासी! ठाउँ छ?',
    `${dest}! ${dest}!`,
    'रोक्नुस् न दाइ, चढ्छु!',
  ];
  return behavior === 'impatient'
    ? [...common, 'छिटो गर्नुस् ल, ढिलो भइसक्यो!', 'कति कुराउनुहुन्छ यार!']
    : behavior === 'calm'
      ? [...common, 'आरामले, म आइहालें।']
      : common;
}

export const SHOUT_BEAT_SECONDS = 1.1;
const SHOUT_PERFECT_WINDOW = 0.09;
const SHOUT_GOOD_WINDOW = 0.2;

export function callOutToStreet(
  state: GameState,
  specificPedId?: string
): { called: boolean; reason: string } {
  // Pressing C / Megaphone during a Rival Microbus Race counts directly as a competitive shout!
  if (state.dynamicEvents.active?.kind === 'rival_microbus_race') {
    const res = resolveDynamicEvent(state, 'primary');
    return {
      called: res.ok,
      reason: res.summary || 'Shouted against rival microbus!',
    };
  }

  if (state.callCooldown > 0) {
    return { called: false, reason: 'Catching breath...' };
  }

  if (state.voiceStamina < 12) {
    state.khalasiSpeech = 'खोक्यो... आवाज बस्यो! चिया पिउनुपर्‍यो!';
    state.khalasiSpeechTimer = 2.4;
    return { called: false, reason: 'Voice hoarse — take a Masala Chiya break!' };
  }

  const cap = getCapacity(state);
  if (cap.total >= cap.max) {
    state.khalasiSpeech = 'गाडी भरिइसक्यो!';
    state.khalasiSpeechTimer = 2.0;
    return { called: false, reason: 'Microbus is completely full.' };
  }

  // Broad shouts are a rhythm game: land the shout on the downbeat for a Perfect.
  const rhythmShout = !specificPedId;
  const beatDist = Math.min(state.shoutBeat, 1 - state.shoutBeat);
  const shoutKind: 'perfect' | 'good' | 'miss' = !rhythmShout
    ? 'good'
    : beatDist < SHOUT_PERFECT_WINDOW
      ? 'perfect'
      : beatDist < SHOUT_GOOD_WINDOW
        ? 'good'
        : 'miss';
  if (rhythmShout) {
    state.shoutCombo = shoutKind === 'perfect' ? state.shoutCombo + 1 : 0;
    state.shoutResult = { kind: shoutKind, timer: 1.1 };
  }
  const baseCost = state.chiyaBoostTimer > 0 ? 14 : 18;
  const voiceCost = !rhythmShout
    ? baseCost
    : shoutKind === 'perfect'
      ? 5
      : shoutKind === 'good'
        ? 10
        : baseCost;
  state.callCooldown = !rhythmShout
    ? 3.8
    : shoutKind === 'perfect'
      ? 0.6
      : shoutKind === 'good'
        ? 1.2
        : 2.4;
  state.voiceStamina = Math.max(0, state.voiceStamina - voiceCost);
  state.khalasiActionTimer = 0.7;
  const nextStop = KATHMANDU_STOPS[state.nextStopIndex];
  const destAfter = KATHMANDU_STOPS[(state.nextStopIndex + 1) % KATHMANDU_STOPS.length];
  state.khalasiSpeech = `${nextStop.nepaliName}! ${destAfter.nepaliName}! आउनुस् है!`;
  state.khalasiSpeechTimer = 2.4;
  emitSignal(state, 'call_rider');

  // Nudge onboard passengers who haven't pulled out their fare yet ("भाडा दिनुस् है!")
  let nudgedFares = 0;
  for (const p of state.passengers) {
    if (p.state !== 'exiting' && p.state !== 'boarding' && !p.farePaid && !p.fareReady) {
      p.fareWaitTimer = Math.max(0.4, p.fareWaitTimer - 6);
      nudgedFares += 1;
    }
  }

  // If clicked a specific pedestrian, evaluate only them; otherwise call ALL nearby waiting riders!
  if (specificPedId) {
    const target = state.curbCommuters.find((c) => c.id === specificPedId);
    if (!target) {
      return { called: false, reason: 'Nobody nearby is going your route.' };
    }
    if (target.intent === 'walking_by') {
      target.speech = `होइन, म ${target.offRoutePlace} जाने हो।`;
      target.speechTimer = 2.6;
      target.intent = 'refused';
      return { called: false, reason: `Going to ${target.offRoutePlace}, not your route.` };
    }
    if (target.intent !== 'waiting_for_route') {
      return { called: false, reason: 'Already busy.' };
    }

    const eligibility = canCommuterBoardNow(state, target);
    if (!eligibility.eligible) {
      target.waving = false;
      target.lifecycle = 'WAITING';
      if (eligibility.reason === 'no_seats_picky') {
        target.intent = 'refused';
        target.speech = 'धेरै भीड छ, अर्कोमा जान्छु।';
        target.speechTimer = 2.8;
        return { called: false, reason: 'Declined because seats are full.' };
      }
      target.speech = 'भित्र ठाउँ छैन, अर्को कुर्छु।';
      target.speechTimer = 2.6;
      return { called: false, reason: 'No valid seat or standing space for this rider.' };
    }

    const targetDestNep = KATHMANDU_STOPS[target.destinationStopIndex].nepaliName;
    state.khalasiSpeech = `हो दाइ, ${targetDestNep} जान्छ! आउनुस्!`;
    state.khalasiSpeechTimer = 2.2;
    target.intent = 'boarding';
    target.lifecycle = 'APPROACHING';
    target.boardingDelay = 0;
    target.walkSpeed = Math.max(target.walkSpeed, 58);
    target.waving = false;
    if (state.atStop && state.stopWaitRemaining < 6) {
      state.stopWaitRemaining = 6;
    }
    const hustleBonus = 10;
    state.cash += hustleBonus;
    state.lifetimeEarned += hustleBonus;
    state.journeyLedger.bonusEarned += hustleBonus;
    state.driver.trust = clamp(state.driver.trust + 1, 0, 100);
    grantCareerXp(state, 8);
    addNotice(state, DOOR_POS.x, 310, `+रू ${hustleBonus} · यात्रु बोलाइयो!`, '#f5ca69');
    return { called: true, reason: `${target.name} is walking over to board.` };
  }

  // Broad megaphone shout (C key / Call button): pulls ALL eligible waiting commuters on the sidewalk!
  const waitingList = state.curbCommuters.filter(
    (c) => c.intent === 'waiting_for_route' && c.x >= 200 && c.x <= 950
  );

  let calledCount = 0;
  let lastCalledName = '';
  let lastDestNep = nextStop.nepaliName;
  let remainingSpace = cap.max - cap.total;

  for (const target of waitingList) {
    if (remainingSpace <= 0) break;
    const eligibility = canCommuterBoardNow(state, target);
    if (!eligibility.eligible) {
      target.waving = false;
      target.lifecycle = 'WAITING';
      if (eligibility.reason === 'no_seats_picky') {
        target.intent = 'refused';
        target.speech = 'धेरै भीड छ, अर्कोमा जान्छु।';
        target.speechTimer = 2.8;
      }
      continue;
    }
    target.intent = 'boarding';
    target.lifecycle = 'APPROACHING';
    target.boardingDelay = 0;
    target.walkSpeed = Math.max(target.walkSpeed, 58);
    target.waving = false;
    calledCount += 1;
    remainingSpace -= 1;
    lastCalledName = target.name;
    lastDestNep = KATHMANDU_STOPS[target.destinationStopIndex].nepaliName;
  }

  if (calledCount > 0) {
    state.khalasiSpeech =
      calledCount > 1
        ? `${lastDestNep} जान्छ! सबै जना छिटो चढ्नुस्!`
        : `हो दाइ, ${lastDestNep} जान्छ! आउनुस्!`;
    state.khalasiSpeechTimer = 2.4;
    if (state.atStop && state.stopWaitRemaining < 6) {
      state.stopWaitRemaining = 6;
    }
    const comboMult = 1 + Math.min(4, state.shoutCombo) * 0.25;
    const hustleBonus = Math.round(
      calledCount * 10 * (shoutKind === 'perfect' ? comboMult : shoutKind === 'miss' ? 0.5 : 1)
    );
    state.cash += hustleBonus;
    state.lifetimeEarned += hustleBonus;
    state.journeyLedger.bonusEarned += hustleBonus;
    state.driver.trust = clamp(state.driver.trust + Math.min(3, calledCount), 0, 100);
    grantCareerXp(state, calledCount * 8);
    addNotice(
      state,
      DOOR_POS.x,
      310,
      `${shoutKind === 'perfect' ? (state.shoutCombo > 1 ? `परफेक्ट x${state.shoutCombo}! ` : 'परफेक्ट! ') : ''}+रू ${hustleBonus} · ${calledCount} यात्रु बोलाइयो!`,
      '#f5ca69'
    );
    return {
      called: true,
      reason:
        calledCount > 1
          ? `${calledCount} commuters are hustling over to board!`
          : `${lastCalledName} is walking over to board.`,
    };
  }

  // Nobody waiting outside — check if a passerby reacts or onboard riders were nudged for fares
  const passer = state.curbCommuters.find(
    (c) => c.intent === 'walking_by' && c.x >= 420 && c.x <= 860
  );
  if (passer) {
    passer.speech = `${passer.offRoutePlace} जाने होइन?`;
    passer.speechTimer = 2.4;
  } else if (nudgedFares > 0 && !state.atStop) {
    state.khalasiSpeech = 'भाडा निकाल्नुस् है, अगाडि सर्नुस्!';
    state.khalasiSpeechTimer = 2.2;
    addNotice(state, state.khalasiX, KHALASI_POS.y - 72, 'भाडा छिटो तयार!', '#8cd4e8');
  }
  return { called: false, reason: 'Nobody nearby is going your route.' };
}

export function buyChiyaBreak(state: GameState): {
  ok: boolean;
  reason: string;
} {
  if (state.phase !== 'PLAYING') {
    return { ok: false, reason: 'Not in active shift.' };
  }
  const cost = 25;
  if (state.cash < cost) {
    if (state.voiceStamina < 12) {
      // Emergency free water sip so a completely broke player never softlocks
      state.voiceStamina = 35;
      state.khalasiSpeech = 'चियालाई पैसा पुगेन — पानी पिएर काम चलाएँ!';
      state.khalasiSpeechTimer = 2.4;
      addNotice(state, state.khalasiX, KHALASI_POS.y - 76, 'पानी पिएँ · 35% आवाज', '#8cd4e8');
      emitSignal(state, 'help_chime');
      return { ok: true, reason: 'Free water sip restored 35% voice.' };
    }
    state.khalasiSpeech = 'चिया खान रू २५ पनि पुगेन!';
    state.khalasiSpeechTimer = 2.2;
    return { ok: false, reason: 'Need Rs. 25 for Masala Chiya.' };
  }
  if (state.voiceStamina >= 96 && state.chiyaBoostTimer > 10) {
    return { ok: false, reason: 'Already refreshed!' };
  }
  state.cash -= cost;
  state.voiceStamina = 100;
  state.chiyaBoostTimer = 35;
  state.khalasiSpeech = 'आहा! तातो मसला चिया — आवाज खुल्यो!';
  state.khalasiSpeechTimer = 2.6;
  addNotice(
    state,
    state.khalasiX,
    KHALASI_POS.y - 76,
    'मसला चिया! 100% आवाज +25% स्पीड',
    '#f5ca69'
  );
  emitSignal(state, 'help_chime');
  return { ok: true, reason: 'Voice restored to 100% + 35s boost!' };
}

export function resolveStudentCard(
  state: GameState,
  passengerId: string,
  decision: 'accept_discount' | 'reject_full'
): {
  ok: boolean;
  earned: number;
  wasLegit: boolean;
  caughtFake: boolean;
  outcomeText: string;
} {
  const p = state.passengers.find((x) => x.id === passengerId && x.state !== 'exiting');
  if (!p || !needsStudentCardCheck(p) || !p.studentCard) {
    return {
      ok: false,
      earned: 0,
      wasLegit: false,
      caughtFake: false,
      outcomeText: 'No student ID pending.',
    };
  }

  const card = p.studentCard;
  const wasLegit = isStudentCardLegit(card);
  card.inspected = true;
  p.farePaid = true;
  p.fareReady = false;
  p.underpaid = false;
  p.pendingShortage = 0;
  p.popAnim = 0.75;
  state.khalasiActionTimer = 0.5;
  state.selectedPassengerId = null;

  const isDriverMode = state.career.role === 'driver';
  const scale = (amt: number) => (isDriverMode ? Math.max(5, Math.round(amt * 0.6)) : amt);

  let earned = 0;
  let caughtFake = false;
  let outcomeText = '';

  if (decision === 'accept_discount') {
    const base = scale(card.discountFare);
    if (wasLegit) {
      state.comboStreak += 1;
      state.comboTimer = 20;
      const mult = getComboMultiplier(state.comboStreak);
      const comboTip = mult > 1 ? Math.round(base * (mult - 1)) : 0;
      earned = base + comboTip;
      state.honestyScore = clamp(state.honestyScore + 3, 0, 100);
      state.driver.trust = clamp(state.driver.trust + 2, 0, 100);
      grantCareerXp(state, 18);
      p.mood = 'happy';
      p.speech = 'धन्यवाद दाइ! विद्यार्थी छुट दिनुभएकोमा!';
      p.speechTimer = 2.8;
      state.khalasiSpeech = 'ल ठीक छ भाइ, सक्कली कार्ड रहेछ!';
      state.khalasiSpeechTimer = 2.2;
      addNotice(
        state,
        p.x,
        p.y - 76,
        comboTip > 0 ? `+रू ${earned} (${mult}x)` : `+रू ${earned} · विद्यार्थी`,
        '#8cd994'
      );
      emitSignal(state, 'coin_clink', { earned });
      outcomeText = `Valid student ID honored (+Rs. ${earned})`;
    } else {
      earned = base;
      state.comboStreak = 0;
      state.comboTimer = 0;
      state.honestyScore = clamp(state.honestyScore - 1, 0, 100);
      grantCareerXp(state, 6);
      p.mood = 'happy';
      p.speech = 'हाहा, पुरानो कार्ड पनि चल्यो!';
      p.speechTimer = 3.0;
      state.khalasiSpeech = 'ए... कार्ड राम्रोसँग हेर्नुपर्ने थियो!';
      state.khalasiSpeechTimer = 2.4;
      addNotice(state, p.x, p.y - 76, `+रू ${earned} (नक्कली कार्ड!)`, '#f4c762');
      emitSignal(state, 'coin_clink', { earned });
      outcomeText = `Fake/expired ID slipped past (+Rs. ${earned})`;
    }
  } else {
    if (!wasLegit) {
      caughtFake = true;
      state.comboStreak += 1;
      state.comboTimer = 20;
      const base = scale(card.fullFare);
      const sharpBonus = 20;
      const mult = getComboMultiplier(state.comboStreak);
      const comboTip = mult > 1 ? Math.round(base * (mult - 1)) : 0;
      earned = base + sharpBonus + comboTip;
      state.honestyScore = clamp(state.honestyScore + 4, 0, 100);
      state.driver.trust = clamp(state.driver.trust + 3, 0, 100);
      grantCareerXp(state, 26);
      p.mood = 'annoyed';
      p.speech = 'लौ दाइ, थाहा पाइहाल्नुभयो! पूरा भाडा लिनुस्!';
      p.speechTimer = 3.0;
      state.khalasiSpeech =
        card.issueReason === 'expired'
          ? 'यो त म्याद सकिएको कार्ड हो भाइ! पूरा भाडा दिनुस्!'
          : 'नक्कली कार्ड चल्दैन है, पूरा भाडा दिनुस्!';
      state.khalasiSpeechTimer = 2.6;
      addNotice(state, p.x, p.y - 76, `+रू ${earned} · नक्कली समातियो!`, '#8cd994');
      emitSignal(state, 'help_chime');
      outcomeText = `Caught ${card.issueReason} student ID! (+Rs. ${earned})`;
    } else {
      earned = scale(card.discountFare);
      state.comboStreak = 0;
      state.comboTimer = 0;
      state.honestyScore = clamp(state.honestyScore - 5, 0, 100);
      state.driver.trust = clamp(state.driver.trust - 3, 0, 100);
      grantCareerXp(state, 4);
      p.mood = 'annoyed';
      p.speech = 'सक्कली विद्यार्थी कार्ड छ त दाइ! किन नमान्नुभएको?';
      p.speechTimer = 3.2;
      state.khalasiSpeech = 'ओहो, माफ गर्नुस् है — म्याद रहेछ!';
      state.khalasiSpeechTimer = 2.4;
      addNotice(state, p.x, p.y - 76, `+रू ${earned} (-5 Rep)`, '#e8746b');
      emitSignal(state, 'caught_lying');
      outcomeText = `Wrongly rejected a valid student ID (-5 Rep)`;
    }
  }

  state.cash += earned;
  state.lifetimeEarned += earned;
  state.totalFaresCollected += 1;
  state.journeyLedger.faresEarned += earned;
  state.journeyLedger.passengersServed += 1;
  if ((decision === 'accept_discount' && wasLegit) || caughtFake) {
    state.journeyLedger.honestFares += 1;
    recordObjectiveMetric(state, 'honest_fares', 1);
  }
  recordObjectiveMetric(state, 'collect_fares', 1);
  recordObjectiveMetric(state, 'earn_cash', earned);
  evaluateAchievements(state);

  return { ok: true, earned, wasLegit, caughtFake, outcomeText };
}

/**
 * TACTILE CASH-POUCH CHANGE HAND-BACK:
 * Player literally chooses how many rupees of change to hand back from their cash pouch!
 * - Hand back exact (tenderedNote - trueFare): Honest & respectful.
 * - Hand back LESS than true change (shortchanging): Keeps the difference — risk based on rider alertness!
 * - Hand back MORE than true change (discount / kindness): Costs the difference, boosts respect & trust!
 */
export function handBackChange(
  state: GameState,
  passengerId: string,
  changeGiven: number,
  deterministicRoll?: number
): {
  ok: boolean;
  kept: number;
  caught: boolean;
  shortage: number;
  outcomeText: string;
} {
  const p = state.passengers.find((x) => x.id === passengerId && x.state !== 'exiting');
  if (!p || p.farePaid || !p.fareReady) {
    return { ok: false, kept: 0, caught: false, shortage: 0, outcomeText: 'Not ready yet.' };
  }
  // Underpayments must be settled via resolveUnderpayment so balance stays accurate
  if (p.tenderedNote < p.trueFare) {
    return {
      ok: false,
      kept: 0,
      caught: false,
      shortage: p.trueFare - p.tenderedNote,
      outcomeText: `Underpaid by Rs. ${p.trueFare - p.tenderedNote}.`,
    };
  }

  const def = PASSENGER_ARCHETYPES[p.archetype];
  const safeChange = Math.max(0, Math.min(p.tenderedNote, Math.round(changeGiven)));
  const trueChange = Math.max(0, p.tenderedNote - p.trueFare);
  const kept = p.tenderedNote - safeChange;
  const shortage = trueChange - safeChange; // > 0 means you shortchanged them! < 0 means you gave a discount!

  state.khalasiActionTimer = 0.45;
  p.popAnim = 0.7;

  // Case 1: Honest exact change (or exact fare with zero change)
  if (shortage === 0) {
    const baseKept =
      state.career.role === 'driver'
        ? Math.max(5, Math.round(kept * 0.6))
        : kept;
    state.comboStreak += 1;
    state.comboTimer = 20;
    const comboMult = getComboMultiplier(state.comboStreak);
    const comboBonus = comboMult > 1 ? Math.round(baseKept * (comboMult - 1)) : 0;
    const netKept = baseKept + comboBonus;
    p.farePaid = true;
    p.fareReady = false;
    if (p.studentCard) p.studentCard.inspected = true;
    p.underpaid = false;
    p.pendingShortage = 0;
    p.mood = 'happy';
    state.cash += netKept;
    state.lifetimeEarned += netKept;
    state.totalFaresCollected += 1;
    state.journeyLedger.faresEarned += baseKept;
    if (comboBonus > 0) {
      state.journeyLedger.bonusEarned += comboBonus;
    }
    state.journeyLedger.passengersServed += 1;
    state.journeyLedger.honestFares += 1;
    state.honestyScore = clamp(state.honestyScore + 2, 0, 100);
    state.driver.trust = clamp(state.driver.trust + 2, 0, 100);
    const stopId = KATHMANDU_STOPS[state.currentStopIndex].id;
    const regOutcome = recordRegularInteraction(state, p, 'honest', stopId);
    if (regOutcome.bonusTip > 0) {
      state.cash += regOutcome.bonusTip;
      state.lifetimeEarned += regOutcome.bonusTip;
      state.journeyLedger.bonusEarned += regOutcome.bonusTip;
    }
    grantCareerXp(state, 14);
    recordObjectiveMetric(state, 'collect_fares', 1);
    recordObjectiveMetric(state, 'honest_fares', 1);
    recordObjectiveMetric(state, 'earn_cash', netKept);
    evaluateAchievements(state);
    p.speech = pickLine(def.lines.paidHonest, state.nextSeq);
    p.speechTimer = 2.6;
    addNotice(
      state,
      p.x,
      p.y - 76,
      comboBonus > 0 ? `+रू ${netKept} (${comboMult}x!)` : `+रू ${netKept}`,
      '#8cd994'
    );
    addInteractionEffect(state, {
      kind: 'note_received',
      fromX: p.x,
      fromY: p.y - 44,
      toX: state.khalasiX,
      toY: KHALASI_POS.y - 42,
      label: `रू ${p.tenderedNote}`,
      color: '#8cd994',
    });
    if (safeChange > 0) {
      addInteractionEffect(state, {
        kind: 'change_given',
        fromX: state.khalasiX,
        fromY: KHALASI_POS.y - 46,
        toX: p.x,
        toY: p.y - 48,
        label: `फिर्ता रू ${safeChange}`,
        color: '#f5d27b',
        duration: 1.05,
      });
    }
    emitSignal(state, 'coin_clink', { earned: netKept });
    state.selectedPassengerId = null;
    return { ok: true, kept: netKept, caught: false, shortage: 0, outcomeText: `Settled +Rs. ${netKept}` };
  }

  // Case 2: Generous discount (handed back extra change!)
  if (shortage < 0) {
    p.farePaid = true;
    p.fareReady = false;
    p.underpaid = false;
    p.pendingShortage = 0;
    p.mood = 'happy';
    state.cash += kept;
    state.lifetimeEarned += kept;
    state.totalFaresCollected += 1;
    state.journeyLedger.faresEarned += kept;
    state.journeyLedger.passengersServed += 1;
    state.honestyScore = clamp(state.honestyScore + 5, 0, 100);
    state.driver.trust = clamp(state.driver.trust + 4, 0, 100);
    recordRegularInteraction(state, p, 'helpful', KATHMANDU_STOPS[state.currentStopIndex].id);
    grantCareerXp(state, 18);
    recordObjectiveMetric(state, 'collect_fares', 1);
    recordObjectiveMetric(state, 'honest_fares', 1);
    recordObjectiveMetric(state, 'earn_cash', kept);
    evaluateAchievements(state);
    p.speech = pickLine(def.lines.discountThanks, state.nextSeq);
    p.speechTimer = 2.8;
    addNotice(state, p.x, p.y - 76, `+रू ${kept} · छुट`, '#8cd4e8');
    addInteractionEffect(state, {
      kind: 'change_given',
      fromX: state.khalasiX,
      fromY: KHALASI_POS.y - 44,
      toX: p.x,
      toY: p.y - 46,
      label: `फिर्ता रू ${safeChange}`,
      color: '#8cd4e8',
    });
    emitSignal(state, 'coin_clink', { earned: kept });
    state.selectedPassengerId = null;
    return { ok: true, kept, caught: false, shortage, outcomeText: `Kind discount (+Rs. ${kept})` };
  }

  // Case 3: Short-changing / Lying! Bigger shortage = MUCH easier to get caught!
  const roll = deterministicRoll ?? hashRand(state.nextSeq * 47 + p.x + shortage);
  const catchChance = clamp(p.alertness + (shortage >= 20 ? 0.45 : shortage >= 10 ? 0.15 : 0), 0.1, 0.98);
  const caught = roll < catchChance;
  p.liedTo = true;

  if (caught) {
    // Rider counts the notes in their hand and calls you out immediately!
    p.pendingShortage = shortage;
    p.mood = 'annoyed';
    state.comboStreak = 0;
    state.comboTimer = 0;
    state.totalLiesCaught += 1;
    state.honestyScore = clamp(state.honestyScore - 6, 0, 100);
    state.shakeTrauma = state.settings.reducedMotion ? 0 : 0.22;
    p.speech = `ओइ! रू ${shortage} कम भयो नि! पैसा फिर्ता दिनुस् है।`;
    p.speechTimer = 4.2;
    addInteractionEffect(state, {
      kind: 'dispute',
      fromX: p.x,
      fromY: p.y - 54,
      toX: state.khalasiX,
      toY: KHALASI_POS.y - 52,
      label: `रू ${shortage} कम!`,
      color: '#e8746b',
      duration: 1.1,
    });
    emitSignal(state, 'caught_lying');
    // Keep Cash Pouch open so player must decide: Return missing Rs. OR Argue/Bluff!
    return {
      ok: true,
      kept: 0,
      caught: true,
      shortage,
      outcomeText: `Caught short-changing Rs. ${shortage}!`,
    };
  }

  // Got away with keeping the extra rupees!
  p.farePaid = true;
  p.fareReady = false;
  p.underpaid = false;
  p.pendingShortage = 0;
  state.cash += kept;
  state.lifetimeEarned += kept;
  state.totalFaresCollected += 1;
  state.journeyLedger.faresEarned += kept;
  state.journeyLedger.passengersServed += 1;
  state.totalLiesSucceeded += 1;
  state.honestyScore = clamp(state.honestyScore - 3, 0, 100);
  recordRegularInteraction(state, p, 'shortchanged', KATHMANDU_STOPS[state.currentStopIndex].id);
  grantCareerXp(state, 8);
  recordObjectiveMetric(state, 'collect_fares', 1);
  recordObjectiveMetric(state, 'earn_cash', kept);
  evaluateAchievements(state);
  p.speech = pickLine(def.lines.fooledLie, state.nextSeq);
  p.speechTimer = 2.6;
  addNotice(state, p.x, p.y - 76, `+रू ${kept} (+${shortage})`, '#f4c762');
  addInteractionEffect(state, {
    kind: 'note_received',
    fromX: p.x,
    fromY: p.y - 44,
    toX: state.khalasiX,
    toY: KHALASI_POS.y - 42,
    label: `+रू ${kept}`,
    color: '#f4c762',
  });
  emitSignal(state, 'coin_clink', { earned: kept });
  state.selectedPassengerId = null;
  return { ok: true, kept, caught: false, shortage, outcomeText: `Pocketed +Rs. ${shortage} extra!` };
}

/**
 * Resolve an underpayment (`tenderedNote < trueFare`):
 * - `'request_balance'`: Politely ask for the missing rupees -> passenger pays the full fare!
 * - `'forgive'`: Let the shortage slide -> keep only what they gave, boost honesty & kindness!
 */
export function resolveUnderpayment(
  state: GameState,
  passengerId: string,
  action: 'request_balance' | 'forgive'
): { ok: boolean; earned: number; shortage: number } {
  const p = state.passengers.find((x) => x.id === passengerId && x.state !== 'exiting');
  if (!p || p.farePaid || !p.fareReady || p.tenderedNote >= p.trueFare) {
    return { ok: false, earned: 0, shortage: 0 };
  }

  const shortage = p.trueFare - p.tenderedNote;
  state.khalasiActionTimer = 0.45;
  p.popAnim = 0.7;
  p.farePaid = true;
  p.fareReady = false;
  p.underpaid = false;
  p.pendingShortage = 0;

  if (action === 'request_balance') {
    state.comboStreak += 1;
    state.comboTimer = 20;
    const earned =
      state.career.role === 'driver'
        ? Math.max(5, Math.round(p.trueFare * 0.6))
        : p.trueFare;
    state.cash += earned;
    state.lifetimeEarned += earned;
    state.totalFaresCollected += 1;
    state.honestyScore = clamp(state.honestyScore + 2, 0, 100);
    state.driver.trust = clamp(state.driver.trust + 2, 0, 100);
    state.khalasiSpeech = `दाइ, रू ${shortage} कम भयो नि।`;
    state.khalasiSpeechTimer = 2.0;
    p.mood = p.isEvader ? 'annoyed' : 'calm';
    p.speech = p.isEvader
      ? 'ल ल, बाँकी पनि दिएँ नि!'
      : 'माफ गर्नुस् है, बिर्सेछु! ल बाँकी लिनुस्।';
    p.speechTimer = 2.8;
    addNotice(state, p.x, p.y - 76, `+रू ${earned}`, '#8cd994');
    addInteractionEffect(state, {
      kind: 'note_received',
      fromX: p.x,
      fromY: p.y - 44,
      toX: state.khalasiX,
      toY: KHALASI_POS.y - 42,
      label: `रू ${earned}`,
      color: '#8cd994',
    });
    emitSignal(state, 'coin_clink', { earned });
    state.selectedPassengerId = null;
    return { ok: true, earned, shortage };
  }

  // Forgive shortage -> keep only tenderedNote, gain warmth & honesty
  const earned = p.tenderedNote;
  state.cash += earned;
  state.lifetimeEarned += earned;
  state.totalFaresCollected += 1;
  state.honestyScore = clamp(state.honestyScore + 4, 0, 100);
  state.driver.trust = clamp(state.driver.trust + 2, 0, 100);
  state.khalasiSpeech = 'ठिकै छ, छोडिदिनुस्।';
  state.khalasiSpeechTimer = 2.0;
  p.mood = 'happy';
  p.speech = 'धेरै धन्यवाद भाइ!';
  p.speechTimer = 2.8;
  addNotice(state, p.x, p.y - 76, `+रू ${earned} · माफ`, '#8cd4e8');
  addInteractionEffect(state, {
    kind: 'help_thanks',
    fromX: state.khalasiX,
    fromY: KHALASI_POS.y - 44,
    toX: p.x,
    toY: p.y - 48,
    label: 'धन्यवाद!',
    color: '#8cd4e8',
  });
  emitSignal(state, 'help_chime');
  state.selectedPassengerId = null;
  return { ok: true, earned, shortage };
}

/** Resolve when caught short-changing: apologize & return exact change, OR bluff/argue! */
export function resolveCaughtDispute(
  state: GameState,
  passengerId: string,
  action: 'apologize' | 'bluff',
  deterministicRoll?: number
): { earned: number; bluffed: boolean } {
  const p = state.passengers.find((x) => x.id === passengerId && x.state !== 'exiting');
  if (!p || p.pendingShortage <= 0) return { earned: 0, bluffed: false };

  const shortage = p.pendingShortage;
  p.pendingShortage = 0;
  p.farePaid = true;
  p.fareReady = false;
  p.underpaid = false;

  if (action === 'apologize') {
    const earned = p.trueFare;
    state.cash += earned;
    state.lifetimeEarned += earned;
    state.totalFaresCollected += 1;
    p.mood = 'calm';
    state.khalasiSpeech = 'माफ गर्नुस् दाइ, झुक्किएछु।';
    state.khalasiSpeechTimer = 2.0;
    p.speech = 'अर्को पटक हेरेर दिनुस् है।';
    p.speechTimer = 2.8;
    addNotice(state, p.x, p.y - 76, `+रू ${earned}`, '#d9d0b8');
    addInteractionEffect(state, {
      kind: 'change_given',
      fromX: state.khalasiX,
      fromY: KHALASI_POS.y - 44,
      toX: p.x,
      toY: p.y - 46,
      label: `फिर्ता रू ${shortage}`,
      color: '#f5d27b',
    });
    emitSignal(state, 'coin_clink', { earned });
    state.selectedPassengerId = null;
    return { earned, bluffed: false };
  }

  // Bluff: "तेलको भाउ बढ्यो!" (low chance on sharp locals, big driver trust penalty if it fails!)
  const roll = deterministicRoll ?? hashRand(state.nextSeq * 79 + p.x);
  const bluffSucceeds = roll > p.alertness + 0.15;
  if (bluffSucceeds) {
    const earned = p.trueFare + shortage;
    state.cash += earned;
    state.lifetimeEarned += earned;
    state.totalFaresCollected += 1;
    state.totalLiesSucceeded += 1;
    state.honestyScore = clamp(state.honestyScore - 5, 0, 100);
    p.speech = 'अरे... सबै महँगो भइसक्यो।';
    p.speechTimer = 3.0;
    addNotice(state, p.x, p.y - 76, `+रू ${earned}`, '#f4c762');
    state.selectedPassengerId = null;
    return { earned, bluffed: true };
  }

  // Bluff backfired — Maila Dai steps in and forces honest fare!
  const earned = p.trueFare;
  state.cash += earned;
  state.lifetimeEarned += earned;
  state.totalFaresCollected += 1;
  state.driver.trust = clamp(state.driver.trust - 8, 0, 100);
  state.honestyScore = clamp(state.honestyScore - 6, 0, 100);
  p.mood = 'annoyed';
  p.speech = 'गुरुजी, यो खलासी हेर्नुस् त!';
  p.speechTimer = 3.5;
  state.driver.speech = 'ओइ भाइ! पैसा ठिक फिर्ता दे, झगडा नगर!';
  state.driver.speechTimer = 3.8;
  addNotice(state, p.x, p.y - 76, `+रू ${earned}`, '#e8746b');
  emitSignal(state, 'caught_lying');
  state.selectedPassengerId = null;
  return { earned, bluffed: false };
}

export function guidePassenger(state: GameState, passengerId: string): boolean {
  const p = state.passengers.find((x) => x.id === passengerId && x.state !== 'exiting');
  if (!p || p.knowsDestination) return false;
  p.knowsDestination = true;
  p.mood = 'happy';
  p.popAnim = 0.7;
  const destNep = KATHMANDU_STOPS[p.destinationStopIndex].nepaliName;
  state.khalasiSpeech = `${destNep} आएपछि म बोलाउँछु, ढुक्क बस्नुस्।`;
  state.khalasiSpeechTimer = 2.4;
  p.speech = `ए, ${destNep}! भन्दिनुभएकोमा धन्यवाद भाइ।`;
  p.speechTimer = 3.0;
  state.driver.trust = clamp(state.driver.trust + 2, 0, 100);
  state.honestyScore = clamp(state.honestyScore + 2, 0, 100);
  addInteractionEffect(state, {
    kind: 'help_thanks',
    fromX: state.khalasiX,
    fromY: KHALASI_POS.y - 44,
    toX: p.x,
    toY: p.y - 50,
    label: destNep,
    color: '#8cd4e8',
  });
  emitSignal(state, 'help_chime');
  state.selectedPassengerId = null;
  return true;
}

/** Gently assist an elderly or priority passenger (e.g. steady hand, comfort check). */
export function assistPassenger(state: GameState, passengerId: string): boolean {
  const p = state.passengers.find((x) => x.id === passengerId && x.state !== 'exiting');
  if (!p || p.assisted) return false;
  if (p.needsZone !== 'buda' && p.needsZone !== 'apanga') return false;

  p.assisted = true;
  p.mood = 'happy';
  p.patience = 100;
  p.popAnim = 0.75;
  state.khalasiActionTimer = 0.45;
  state.khalasiSpeech = 'बिस्तारै जानुस्, हजुर। आरामले बस्नुस् है।';
  state.khalasiSpeechTimer = 2.4;
  p.speech = pickLine(PASSENGER_ARCHETYPES[p.archetype].lines.paidHonest, state.nextSeq);
  p.speechTimer = 3.0;
  state.driver.trust = clamp(state.driver.trust + 2, 0, 100);
  state.honestyScore = clamp(state.honestyScore + 2, 0, 100);
  addInteractionEffect(state, {
    kind: 'help_thanks',
    fromX: state.khalasiX,
    fromY: KHALASI_POS.y - 44,
    toX: p.x,
    toY: p.y - 52,
    label: 'धन्यवाद!',
    color: '#f5d27b',
  });
  emitSignal(state, 'help_chime');
  state.selectedPassengerId = null;
  return true;
}

export function askPassengerToMoveSeat(
  state: GameState,
  passengerId: string
): boolean {
  const p = state.passengers.find((x) => x.id === passengerId && x.state !== 'exiting');
  if (!p || (!p.sittingWrongSeat && !p.needsSeatHelp)) return false;

  const slots = getActiveSlots(state.busTierIndex);
  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const occupiedMap = new Map<string, Passenger>();
  for (const r of state.passengers) {
    if (r.state !== 'exiting' && r.slotId) occupiedMap.set(r.slotId, r);
  }

  const move = (rider: Passenger, slot: BusSlot) => {
    rider.slotId = slot.id;
    rider.targetX = slot.x;
    rider.targetY = slot.y;
    rider.state = slot.zone === 'standing' ? 'standing' : 'seated';
    rider.lifecycle =
      !state.atStop && state.busSpeed > 0.08
        ? 'TRAVELLING'
        : slot.zone === 'standing'
          ? 'STANDING'
          : 'SEATED';
    rider.popAnim = 0.7;
  };

  let moved = false;
  if (p.needsSeatHelp) {
    const freeMatch = slots.find((s) => s.zone === p.needsZone && !occupiedMap.has(s.id));
    if (freeMatch) {
      move(p, freeMatch);
      moved = true;
    } else {
      const hogSlot = slots.find((s) => {
        if (s.zone !== p.needsZone) return false;
        const occ = occupiedMap.get(s.id);
        return occ && occ.needsZone === 'general';
      });
      if (hogSlot) {
        const hog = occupiedMap.get(hogSlot.id)!;
        const oldSlot = p.slotId ? slotMap.get(p.slotId) : null;
        const freeGen = slots.find((s) => s.zone === 'general' && !occupiedMap.has(s.id));
        move(p, hogSlot);
        if (freeGen) move(hog, freeGen);
        else if (oldSlot) move(hog, oldSlot);
        hog.speech = 'हुन्छ दाइ, सर्छु।';
        hog.speechTimer = 2.4;
        moved = true;
      }
    }
    if (moved) {
      p.assisted = true;
      p.mood = 'happy';
      state.khalasiSpeech = 'बिस्तारै बस्नुस्, हजुर।';
      state.khalasiSpeechTimer = 2.2;
      p.speech = pickLine(PASSENGER_ARCHETYPES[p.archetype].lines.seatThanks, state.nextSeq);
      p.speechTimer = 3.0;
    }
  } else if (p.sittingWrongSeat && p.slotId) {
    const currentSlot = slotMap.get(p.slotId);
    const needy =
      state.passengers.find(
        (x) =>
          x.state !== 'exiting' &&
          x.needsSeatHelp &&
          currentSlot &&
          x.needsZone === currentSlot.zone
      ) ?? state.passengers.find((x) => x.state !== 'exiting' && x.needsSeatHelp);
    const freeGen = slots.find((s) => s.zone === 'general' && !occupiedMap.has(s.id));
    const freeStand = slots.find((s) => s.zone === 'standing' && !occupiedMap.has(s.id));
    if (currentSlot && needy && needy.slotId) {
      const needyOld = slotMap.get(needy.slotId);
      move(needy, currentSlot);
      if (freeGen) move(p, freeGen);
      else if (needyOld) move(p, needyOld);
      needy.assisted = true;
      needy.mood = 'happy';
      state.khalasiSpeech = 'भाइ, अलि सिट छोडिदिनुस् न।';
      state.khalasiSpeechTimer = 2.2;
      needy.speech = pickLine(PASSENGER_ARCHETYPES[needy.archetype].lines.seatThanks, state.nextSeq);
      needy.speechTimer = 3.0;
      p.speech = 'माफ गर्नुस् दाइ, सर्छु।';
      p.speechTimer = 2.4;
      moved = true;
    } else if (freeGen || freeStand) {
      move(p, (freeGen ?? freeStand)!);
      moved = true;
    }
  }

  if (moved) {
    state.totalSeatsMatched += 1;
    state.honestyScore = clamp(state.honestyScore + 3, 0, 100);
    state.driver.trust = clamp(state.driver.trust + 3, 0, 100);
    grantCareerXp(state, 16);
    recordObjectiveMetric(state, 'seat_matches', 1);
    evaluateAchievements(state);
    addInteractionEffect(state, {
      kind: 'help_thanks',
      fromX: state.khalasiX,
      fromY: KHALASI_POS.y - 44,
      toX: p.x,
      toY: p.y - 50,
      label: 'सिट मिल्यो!',
      color: '#f5d27b',
    });
    emitSignal(state, 'seat_move');
    refreshSeatFlags(state);
    state.selectedPassengerId = null;
  }
  return moved;
}

export function slapRoofAction(state: GameState): void {
  if (state.phase !== 'PLAYING') return;
  emitSignal(state, 'roof_slap');
  state.khalasiActionTimer = 0.6;
  // Quick reflex: slapping roof / pressing Space during a Traffic Police check closes the door & passes!
  if (state.dynamicEvents.active?.kind === 'traffic_police_check') {
    resolveDynamicEvent(state, 'primary');
    return;
  }
  handleDriverRoofSignal(state, {
    hasActiveDoorwayTransfer,
    emitSignal,
  });
}

export function toggleDriverDoorAction(state: GameState): { ok: boolean; message: string } {
  if (state.phase !== 'PLAYING') return { ok: false, message: 'Not playing.' };
  const res = playerDriverToggleDoor(state, {
    hasActiveDoorwayTransfer,
    emitSignal,
    onPullOverStop: performPullOverStop,
  });
  if (res.ok) {
    evaluateCareerProgression(state);
    evaluateAchievements(state);
  }
  return res;
}

export function soundDriverHornAction(state: GameState): void {
  if (state.phase !== 'PLAYING') return;
  playerDriverSoundHorn(state, emitSignal);
}

function performPullOverStop(state: GameState, isMajorStop: boolean): void {
  state.atStop = true;
  state.isMidRouteStop = !isMajorStop;
  state.stopRequested = false;
  state.targetBusSpeed = 0;
  state.stopWaitRemaining = isMajorStop ? 25 : 14;
  state.stopWaitTotalElapsed = 0;
  emitSignal(state, 'door_open');

  // Drop off ONLY passengers who reached their destination or requested a mid-route stop!
  let dropped = 0;
  for (const p of state.passengers) {
    if (p.state === 'exiting') continue;
    const reachedDestination = isMajorStop && p.stopsRemaining <= 0;
    const midRouteExit = p.wantsExit && p.midRouteStopTriggered;
    const shouldExit = reachedDestination || midRouteExit;

    if (shouldExit) {
      if (!p.farePaid) {
        state.unpaidExits += 1;
        state.comboStreak = 0;
        state.comboTimer = 0;
        addNotice(state, DOOR_POS.x, 300, `${p.name} भाडा नदिई झर्‍यो!`, '#e8746b');
        state.driver.trust = clamp(state.driver.trust - 4, 0, 100);
        state.honestyScore = clamp(state.honestyScore - 1, 0, 100);
      } else {
        dropped += 1;
      }
      if (state.selectedPassengerId === p.id) state.selectedPassengerId = null;
      if (state.pendingInteractPassengerId === p.id) state.pendingInteractPassengerId = null;
      if (state.pendingBlockedPassengerId === p.id) state.pendingBlockedPassengerId = null;
      p.state = 'exiting';
      p.lifecycle = 'EXITING';
      p.slotId = null;
      p.targetX = DOORWAY_ZONE.thresholdX;
      p.targetY = DOORWAY_ZONE.exitThresholdY;
    } else {
      syncTravellingLifecycle(p, false);
    }
  }

  if (isMajorStop) {
    // Authentic Kathmandu stop crowd: 2-3 commuters waiting along the sidewalk for you to shout!
    const spots = [740, 815, 885];
    let idx = 0;
    while (state.curbCommuters.length < 3 && idx < spots.length) {
      const spawned = spawnStreetPedestrian(state, {
        forceIntent: idx < 2 ? 'waiting_for_route' : undefined,
        x: spots[idx],
      });
      if (idx === 0 && spawned && spawned.intent === 'waiting_for_route') {
        const destNep = KATHMANDU_STOPS[spawned.destinationStopIndex].nepaliName;
        spawned.speech = `${destNep} जाने हो?`;
        spawned.speechTimer = 3.0;
      }
      idx += 1;
    }
    if (dropped > 0) {
      state.driver.trust = clamp(state.driver.trust + 2, 0, 100);
    }
  } else if (dropped > 0) {
    state.driver.trust = clamp(state.driver.trust + 2, 0, 100);
  }
  onDriverReachedStop(state, isMajorStop, emitSignal);

  refreshSeatFlags(state);
}

export function advanceInGameMonth(state: GameState): void {
  state.lapsCompleted += 1;
  state.month += 1;
  const settlement = settleCompletedJourney(state);
  let banner = `${NEPALI_MONTHS[(state.month - 1) % 12]} · Year ${state.year} — Route Net +Rs. ${settlement.netEarnings}`;

  if (state.month > 12) {
    state.month = 1;
    state.year += 1;
    state.driver.age += 1;

    if (!state.driver.retired && state.driver.age >= 60) {
      state.driver.retired = true;
      state.cash += 1500;
      state.lifetimeEarned += 1500;
      banner = `Maila Dai retired at Age 60 and gifted Rs. 1,500 for your License. Raju Dai takes the wheel.`;
      state.driver.name = 'Raju Dai';
      state.driver.age = 29;
      state.driver.generation = 2;
      state.driver.speech = 'Maila Dai spoke warmly of you. Let us keep rolling!';
      state.driver.speechTimer = 5.5;
    } else {
      banner = `New Year ${state.year} — ${state.driver.name} is now Age ${state.driver.age}.`;
    }
  }

  const todOrder: TimeOfDay[] = [
    'early_morning',
    'morning_rush',
    'midday',
    'afternoon',
    'evening',
    'night',
  ];
  state.timeOfDay = todOrder[state.lapsCompleted % todOrder.length];
  const weatherOrder: WeatherType[] = ['clear', 'cloudy', 'rain'];
  state.weather =
    state.month === 3 || state.month === 4
      ? 'rain'
      : weatherOrder[state.lapsCompleted % weatherOrder.length];
  state.monthBannerText = banner;
  state.monthBannerTimer = 5.5;
  evaluateAchievements(state);
  emitSignal(state, 'month_passed', { year: state.year, month: state.month });
}

export function buyBusUpgrade(state: GameState, tierIndex: number): boolean {
  if (tierIndex <= state.busTierIndex || tierIndex >= BUS_TIERS.length) return false;
  const tier = BUS_TIERS[tierIndex];
  if (state.cash < tier.cost) return false;
  state.cash -= tier.cost;
  state.busTierIndex = tierIndex;
  evaluateCareerProgression(state);
  evaluateAchievements(state);
  emitSignal(state, 'level_up', { bus: tier.name });
  return true;
}

export function buyDrivingLicense(state: GameState): boolean {
  if (state.hasLicense || state.cash < DRIVER_CAREER_COSTS.drivingLicense) return false;
  state.cash -= DRIVER_CAREER_COSTS.drivingLicense;
  state.hasLicense = true;
  state.career.driverUnlocked = true;
  evaluateCareerProgression(state);
  evaluateAchievements(state);
  emitSignal(state, 'level_up', { milestone: 'license' });
  return true;
}

export function buyOwnMicrobusAndPromote(state: GameState): boolean {
  if (!state.hasLicense || state.ownsBus || state.cash < DRIVER_CAREER_COSTS.ownMicrobus) {
    return false;
  }
  state.cash -= DRIVER_CAREER_COSTS.ownMicrobus;
  state.ownsBus = true;
  state.career.operatorUnlocked = true;
  state.career.driverUnlocked = true;
  evaluateCareerProgression(state);
  evaluateAchievements(state);
  state.phase = 'DRIVER_PROMOTED';
  emitSignal(state, 'level_up', { milestone: 'driver_promoted' });
  return true;
}

export function arriveAtNextStop(state: GameState): void {
  const prevIndex = state.currentStopIndex;
  state.currentStopIndex = state.nextStopIndex;
  state.nextStopIndex = (state.currentStopIndex + 1) % KATHMANDU_STOPS.length;
  state.segmentProgress = 0;

  // Decrement stopsRemaining for every active passenger!
  for (const p of state.passengers) {
    if (p.state !== 'exiting') {
      p.stopsTraveled += 1;
      p.stopsRemaining = Math.max(0, p.stopsRemaining - 1);
    }
  }

  if (state.currentStopIndex === 0 && prevIndex === KATHMANDU_STOPS.length - 1) {
    advanceInGameMonth(state);
  }
  performPullOverStop(state, true);
}

export function stepSimulation(state: GameState, rawDt: number): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (state.paused) return;

  if (state.shakeTrauma > 0) {
    state.shakeTrauma = Math.max(0, state.shakeTrauma - dt * 2.0);
  }

  const targetBlend = state.view === 'interior' ? 1 : 0;
  state.viewBlend += (targetBlend - state.viewBlend) * Math.min(1, dt * 6.5);
  if (Math.abs(targetBlend - state.viewBlend) < 0.002) {
    state.viewBlend = targetBlend;
  }

  for (const n of state.notices) {
    n.life -= dt;
    n.y -= 22 * dt;
  }
  state.notices = state.notices.filter((n) => n.life > 0);

  for (const fx of state.interactionEffects) {
    fx.timer = Math.max(0, fx.timer - dt);
  }
  state.interactionEffects = state.interactionEffects.filter((fx) => fx.timer > 0);

  if (state.phase === 'TITLE') {
    state.worldScroll += dt * 44;
    stepTrafficSystem(state, dt);
    return;
  }
  if (state.phase !== 'PLAYING') return;

  if (state.callCooldown > 0) {
    state.callCooldown = Math.max(0, state.callCooldown - dt);
  }
  state.shoutBeat = (state.shoutBeat + dt / SHOUT_BEAT_SECONDS) % 1;
  if (state.shoutResult) {
    state.shoutResult.timer -= dt;
    if (state.shoutResult.timer <= 0) state.shoutResult = null;
  }
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) {
      state.comboStreak = 0;
    }
  }
  if (state.chiyaBoostTimer > 0) {
    state.chiyaBoostTimer = Math.max(0, state.chiyaBoostTimer - dt);
  }
  // Voice stamina NEVER auto-refills — once your throat dries out, you must drink Chiya!
  if (state.driver.speechTimer > 0) {
    state.driver.speechTimer = Math.max(0, state.driver.speechTimer - dt);
    if (state.driver.speechTimer === 0) state.driver.speech = null;
  }
  if (state.khalasiSpeechTimer > 0) {
    state.khalasiSpeechTimer = Math.max(0, state.khalasiSpeechTimer - dt);
    if (state.khalasiSpeechTimer === 0) state.khalasiSpeech = null;
  }
  if (state.khalasiActionTimer > 0) {
    state.khalasiActionTimer = Math.max(0, state.khalasiActionTimer - dt);
  }
  if (state.monthBannerTimer > 0) {
    state.monthBannerTimer = Math.max(0, state.monthBannerTimer - dt);
    if (state.monthBannerTimer === 0) state.monthBannerText = null;
  }
  if (state.spatialFeedback) {
    state.spatialFeedback.timer = Math.max(0, state.spatialFeedback.timer - dt);
    if (state.spatialFeedback.timer === 0) {
      state.spatialFeedback = null;
    }
  }
  if (state.recentAchievementBanner) {
    state.recentAchievementBanner.timer = Math.max(
      0,
      state.recentAchievementBanner.timer - dt
    );
    if (state.recentAchievementBanner.timer === 0) {
      state.recentAchievementBanner = null;
    }
  }
  if (state.weather === 'rain' && !state.settings.reducedMotion) {
    state.wiperPhase = (state.wiperPhase + dt * 3.8) % (Math.PI * 200);
  }

  // Smooth click-to-walk Khalasi aisle movement with continuous physical collision enforcement
  const interior = getInterior(state);
  if (state.khalasiTargetX !== null) {
    const prevX = state.khalasiX;
    const wasNearDoor = interior.isNearDoorway(prevX);
    const ignoreId = state.pendingInteractPassengerId ?? state.pendingBlockedPassengerId;
    const obstacles = collectAisleObstacles(state.passengers, ignoreId);
    const dx = state.khalasiTargetX - prevX;

    if (Math.abs(dx) <= 4) {
      const snapped = interior.resolveAisleMovement(prevX, state.khalasiTargetX, obstacles);
      state.khalasiX = snapped.x;
      state.khalasiTargetX = null;
      state.khalasiMoving = false;

      if (state.pendingInteractPassengerId) {
        const targetPax = state.passengers.find(
          (p) => p.id === state.pendingInteractPassengerId && p.state !== 'exiting'
        );
        state.pendingInteractPassengerId = null;
        if (targetPax) {
          state.khalasiFacing = targetPax.x >= state.khalasiX ? 1 : -1;
          const paxObs = collectAisleObstacles(state.passengers, targetPax.id);
          if (interior.canInteractWithTarget(state.khalasiX, targetPax.x, paxObs)) {
            setSpatialFeedback(state, 'reached_passenger', targetPax.x, KHALASI_POS.y, 0.75);
            openPassengerInteraction(state, targetPax);
          } else {
            setSpatialFeedback(state, 'blocked', state.khalasiX, KHALASI_POS.y, 1.15, targetPax.x);
            state.khalasiSpeech = 'बाटो रोकियो, त्यहाँ पुग्न मिलेन!';
            state.khalasiSpeechTimer = 2.2;
          }
        }
      } else if (state.pendingBlockedPassengerId) {
        const blockedPax = state.passengers.find(
          (p) => p.id === state.pendingBlockedPassengerId && p.state !== 'exiting'
        );
        state.pendingBlockedPassengerId = null;
        if (blockedPax) {
          state.khalasiFacing = blockedPax.x >= state.khalasiX ? 1 : -1;
          setSpatialFeedback(state, 'blocked', state.khalasiX, KHALASI_POS.y, 1.2, blockedPax.x);
          state.khalasiSpeech = 'बाटो रोकियो, त्यहाँ पुग्न मिलेन!';
          state.khalasiSpeechTimer = 2.2;
        }
      } else if (!wasNearDoor && interior.isNearDoorway(state.khalasiX)) {
        setSpatialFeedback(
          state,
          'reached_doorway',
          DOORWAY_ZONE.thresholdX,
          DOORWAY_ZONE.interiorY,
          0.85
        );
      }
    } else {
      const walkSpeedMult = state.chiyaBoostTimer > 0 ? 1.25 : 1.0;
      const desiredNext =
        prevX + Math.sign(dx) * Math.min(Math.abs(dx), 235 * walkSpeedMult * dt);
      const resolved = interior.resolveAisleMovement(prevX, desiredNext, obstacles);
      state.khalasiX = resolved.x;
      const moved = Math.abs(resolved.x - prevX) > 0.05;

      if (resolved.blockedBy && !moved) {
        // Obstacle blocked us mid-walk -> stop cleanly at nearest valid spot and communicate
        state.khalasiTargetX = null;
        state.khalasiMoving = false;
        const targetId = state.pendingInteractPassengerId ?? state.pendingBlockedPassengerId;
        state.pendingInteractPassengerId = null;
        state.pendingBlockedPassengerId = null;
        const targetPax = targetId
          ? state.passengers.find((p) => p.id === targetId && p.state !== 'exiting')
          : null;
        state.khalasiFacing =
          (targetPax ? targetPax.x : resolved.blockedBy.x) >= state.khalasiX ? 1 : -1;
        setSpatialFeedback(
          state,
          'blocked',
          resolved.blockedBy.x,
          KHALASI_POS.y,
          1.2,
          targetPax?.x
        );
        state.khalasiSpeech = 'बाटो रोकियो, अगाडि जान मिलेन।';
        state.khalasiSpeechTimer = 2.1;
      } else {
        state.khalasiFacing = dx >= 0 ? 1 : -1;
        state.khalasiMoving = moved;
        if (moved && !wasNearDoor && interior.isNearDoorway(state.khalasiX)) {
          setSpatialFeedback(
            state,
            'reached_doorway',
            DOORWAY_ZONE.thresholdX,
            DOORWAY_ZONE.interiorY,
            0.85
          );
        }
      }
    }
  }

  // Auto-close passenger interaction if passenger moved out of reach
  if (state.selectedPassengerId) {
    const sel = state.passengers.find(
      (p) => p.id === state.selectedPassengerId && p.state !== 'exiting'
    );
    if (!sel || Math.abs(sel.x - state.khalasiX) > INTERACT_REACH + 8) {
      state.selectedPassengerId = null;
    }
  }

  const doorTarget = state.atStop ? 1 : 0;
  state.doorOpen += (doorTarget - state.doorOpen) * Math.min(1, dt * 5.5);

  // Living Kathmandu Traffic Simulation, Congestion & Roadside Street Activity
  stepTrafficSystem(state, dt);

  // Autonomous Driver / Playable Driver Mode & Deterministic Vehicle Kinematics
  stepDriverAndVehicle(state, dt, {
    hasActiveDoorwayTransfer,
    emitSignal,
    onPullOverStop: performPullOverStop,
    onArriveAtNextStop: arriveAtNextStop,
  });

  // Dynamic Kathmandu Events (cooldown-controlled & location-aware)
  stepDynamicEvents(state, dt);

  // Competent AI Khalasi when player is driving in Driver Mode
  if (state.career.role === 'driver') {
    stepAiKhalasi(state, dt, {
      walkToX: walkKhalasiToX,
      handBackChange,
      resolveUnderpayment,
      moveSeat: askPassengerToMoveSeat,
      guidePassenger,
      assistPassenger,
      callOutToStreet,
      emitSignal: (s, t) => emitSignal(s, t),
    });
  }

  if (state.atStop) {
    // Realistic slow street foot traffic strolling past the bus stop (every ~8–11s, NOT flooding!)
    state.pedestrianSpawnTimer -= dt;
    if (state.pedestrianSpawnTimer <= 0) {
      spawnStreetPedestrian(state);
      state.pedestrianSpawnTimer = 8.5 + hashRand(state.nextSeq * 83) * 4;
    }
  } else {
    // Occasional living sidewalk pedestrians while cruising or approaching the next stop
    state.pedestrianSpawnTimer -= dt;
    if (state.pedestrianSpawnTimer <= 0) {
      const approachingStop = state.segmentProgress >= 0.87;
      spawnStreetPedestrian(state, {
        forceIntent: approachingStop ? 'waiting_for_route' : 'walking_by',
        x: 945,
      });
      state.pedestrianSpawnTimer = approachingStop
        ? 4.2
        : 7.5 + hashRand(state.nextSeq * 89) * 3.5;
    }
    // Mid-route "रोक्नुस्!" ONLY triggers on a passenger's FINAL stretch (stopsRemaining === 1, stopsTraveled >= 1)!
    for (const p of state.passengers) {
      if (p.state === 'exiting') continue;
      if (
        p.stopsRemaining === 1 &&
        p.stopsTraveled >= 1 &&
        p.midRouteStopProgress !== null &&
        !p.midRouteStopTriggered &&
        state.segmentProgress >= p.midRouteStopProgress
      ) {
        p.midRouteStopTriggered = true;
        p.wantsExit = true;
        p.lifecycle = 'EXIT_REQUESTED';
        p.speech = pickLine(PASSENGER_ARCHETYPES[p.archetype].lines.wantStop, state.nextSeq);
        p.speechTimer = 4.5;
        emitSignal(state, 'stop_bell');
      } else if (
        p.midRouteStopProgress !== null &&
        p.midRouteStopTriggered &&
        !p.midRouteMissed &&
        p.wantsExit &&
        state.segmentProgress >= p.midRouteStopProgress + 0.14
      ) {
        p.midRouteMissed = true;
        p.mood = 'annoyed';
        p.patience = clamp(p.patience - 25, 0, 100);
        state.driver.trust = clamp(state.driver.trust - 2, 0, 100);
        p.speech = 'अरे! मेरो झर्ने ठाउँ छुट्यो त!';
        p.speechTimer = 3.8;
      }
    }

    // Approaching major stop reminder (ONLY for passengers whose stopsRemaining === 1)
    if (state.segmentProgress >= 0.86) {
      for (const p of state.passengers) {
        if (
          p.state !== 'exiting' &&
          p.stopsRemaining === 1 &&
          !p.wantsExit
        ) {
          p.wantsExit = true;
          p.lifecycle = 'EXIT_REQUESTED';
          p.speech = `${KATHMANDU_STOPS[state.nextStopIndex].nepaliName} आयो, अलि अगाडि रोकिदिनुस्!`;
          p.speechTimer = 3.5;
          emitSignal(state, 'stop_bell');
        }
      }
    }
  }

  // Autonomous roadside commuters: waiting, non-overlapping doorway queue, and boarding
  const exitingNearDoor = state.passengers.some(
    (p) => p.state === 'exiting' && p.x >= 560
  );
  const queueTargets = computeDoorwayQueueTargets(
    state.curbCommuters,
    exitingNearDoor
  );
  const removePeds = new Set<string>();
  for (const ped of state.curbCommuters) {
    if (ped.speechTimer > 0) {
      ped.speechTimer = Math.max(0, ped.speechTimer - dt);
      if (ped.speechTimer === 0) ped.speech = null;
    }
    if (typeof ped.y !== 'number') {
      ped.y = WORLD_Y.farSidewalkWalk;
    }

    // Street personality: people at the curb call to the bus, one voice at a time
    if (
      ped.intent === 'waiting_for_route' &&
      !ped.speech &&
      (state.atStop || state.segmentProgress > 0.85) &&
      !state.curbCommuters.some((c) => c.speechTimer > 0)
    ) {
      state.nextSeq += 1;
      if (hashRand(state.nextSeq * 31 + ped.x) < dt * 0.1) {
        const dest = KATHMANDU_STOPS[ped.destinationStopIndex].nepaliName;
        const lines = CURB_BANTER(dest, ped.waitingBehavior);
        ped.speech = lines[Math.floor(hashRand(state.nextSeq * 7) * lines.length)];
        ped.speechTimer = 2.8;
        ped.waving = true;
      }
    }

    // Smooth continuous Y interpolation between far sidewalk & bus-stop boarding apron (zero teleporting!)
    const targetPedY = getCommuterTargetY(ped.intent, state.atStop);
    const dyPed = targetPedY - ped.y;
    if (Math.abs(dyPed) > 0.6) {
      ped.y += Math.sign(dyPed) * Math.min(Math.abs(dyPed), 78 * dt);
    } else {
      ped.y = targetPedY;
    }

    if (ped.intent === 'exited') {
      // Recently exited passenger walks cleanly from doorway apron back to roadside and departs
      ped.lookingAtBus = false;
      ped.waving = false;
      const scrollShift = state.atStop ? 0 : state.busSpeed * dt * 85;
      ped.x += ped.walkDir * ped.walkSpeed * dt - scrollShift;
      if (ped.x < -55 || ped.x > 1030) removePeds.add(ped.id);
    } else if (ped.intent === 'boarding') {
      if (!state.atStop) {
        ped.intent = 'refused';
        ped.lifecycle = 'WAITING';
        ped.walkDir = -1;
        ped.speech = 'अरे, गाडी छुट्यो!';
        ped.speechTimer = 2.2;
      } else {
        ped.lifecycle = 'APPROACHING';
        const queueX = queueTargets.get(ped.id) ?? DOORWAY_ZONE.thresholdX;
        const dx = queueX - ped.x;
        if (Math.abs(dx) > 6) {
          ped.walkDir = dx >= 0 ? 1 : -1;
          ped.x += Math.sign(dx) * Math.min(Math.abs(dx), 95 * dt);
        } else {
          ped.x = queueX;
          ped.walkDir = -1;
          const isHeadAtDoor = Math.abs(ped.x - DOORWAY_ZONE.thresholdX) <= 10;
          if (
            isHeadAtDoor &&
            !exitingNearDoor &&
            !isDoorwayBusy(state) &&
            interior.isDoorwayPassable(state.atStop, state.doorOpen)
          ) {
            const check = canCommuterBoardNow(state, ped);
            if (check.eligible) {
              ped.lifecycle = 'BOARDING';
              const boarded = boardPassenger(state, {
                archetype: ped.archetype,
                fromCommuter: ped,
              });
              if (boarded) {
                removePeds.add(ped.id);
              }
            } else {
              ped.intent = 'waiting_for_route';
              ped.lifecycle = 'WAITING';
              ped.boardingDelay = 6.0;
              ped.waving = false;
              ped.speech =
                check.reason === 'no_seats_picky'
                  ? 'सिट छैन, अर्को बस कुर्छु।'
                  : 'गाडी फुल छ, अर्को बस कुर्छु।';
              ped.speechTimer = 2.6;
            }
          }
        }
      }
    } else if (state.atStop) {
      if (ped.intent === 'waiting_for_route') {
        ped.lifecycle = 'WAITING';
        ped.lookingAtBus = true;
        // Stroll into the recognizable roadside waiting shelter zone (710..940)
        const waitSpot = WAITING_ZONE.preferredWaitX;
        const inWaitingBay = ped.x >= 710 && ped.x <= 940;
        if (!inWaitingBay) {
          ped.walkDir = waitSpot >= ped.x ? 1 : -1;
          ped.x += Math.sign(waitSpot - ped.x) * ped.walkSpeed * dt;
        } else {
          ped.walkDir = -1; // face toward the microbus door
          const patienceRate = ped.waitingBehavior === 'impatient' ? 1.15 : 0.65;
          ped.boardingPatience = Math.max(0, ped.boardingPatience - dt * patienceRate);

          if (
            !ped.speech &&
            ped.waving &&
            ped.boardingDelay > 1.2 &&
            ped.boardingDelay < 2.2
          ) {
            const destNep = KATHMANDU_STOPS[ped.destinationStopIndex].nepaliName;
            ped.speech = `${destNep} जाने हो?`;
            ped.speechTimer = 2.6;
          }

          if (interior.isDoorwayPassable(state.atStop, state.doorOpen)) {
            ped.boardingDelay = Math.max(0, ped.boardingDelay - dt);
            if (ped.boardingDelay <= 0) {
              const check = canCommuterBoardNow(state, ped);
              if (check.eligible) {
                ped.intent = 'boarding';
                ped.lifecycle = 'APPROACHING';
                ped.waving = false;
              } else {
                ped.boardingDelay = 6.0;
                ped.waving = false;
                if (!ped.speech) {
                  ped.speech =
                    check.reason === 'no_seats_picky'
                      ? 'धेरै भीड छ, अर्को कुर्छु।'
                      : 'गाडी फुल छ, अर्को बस कुर्छु।';
                  ped.speechTimer = 2.6;
                }
                if (ped.boardingPatience <= 0) {
                  ped.intent = 'refused';
                  ped.walkDir = 1;
                }
              }
            }
          }
        }
      } else {
        ped.lookingAtBus = false;
        ped.x += ped.walkDir * ped.walkSpeed * dt;
        if (ped.x < -50 || ped.x > 1010) removePeds.add(ped.id);
      }
    } else {
      const sidewalkScroll = state.busSpeed * dt * 85;
      if (ped.intent === 'waiting_for_route') {
        ped.lookingAtBus = true;
        ped.walkDir = -1;
        ped.waving = true;
        ped.x -= sidewalkScroll;
        if (!ped.speech && ped.x <= 880 && ped.x >= 720 && state.segmentProgress >= 0.88) {
          const destNep = KATHMANDU_STOPS[ped.destinationStopIndex].nepaliName;
          ped.speech = `${destNep} पुग्छ भाइ?`;
          ped.speechTimer = 2.8;
        }
      } else {
        ped.lookingAtBus = false;
        ped.x += ped.walkDir * ped.walkSpeed * 0.65 * dt - sidewalkScroll;
      }
      if (ped.x < -60 || ped.x > 1060) removePeds.add(ped.id);
    }
  }
  if (removePeds.size > 0) {
    state.curbCommuters = state.curbCommuters.filter((c) => !removePeds.has(c.id));
  }

  // Update onboard passengers with autonomous lifecycle & physical aisle-and-doorway routing
  const busMoving = !state.atStop && state.busSpeed > 0.08;
  const toRemove: string[] = [];
  let preExitStagedCount = 0;

  for (const p of state.passengers) {
    if (p.popAnim > 0) p.popAnim = Math.max(0, p.popAnim - dt * 4);
    if (p.interactCooldown > 0) {
      p.interactCooldown = Math.max(0, p.interactCooldown - dt);
    }
    if (p.speechTimer > 0) {
      p.speechTimer = Math.max(0, p.speechTimer - dt);
      if (p.speechTimer === 0) p.speech = null;
    }

    const spd =
      p.state === 'exiting' ? Math.max(125, p.walkSpeed * 1.15) : p.walkSpeed;
    let stepTargetX = p.targetX;
    let stepTargetY = p.targetY;

    if (p.state === 'boarding') {
      if (p.x <= DOORWAY_ZONE.minX && p.lifecycle === 'BOARDING') {
        p.lifecycle = 'FINDING_SEAT';
      }
      // Stage 1: walk horizontally along the aisle until aligned with seat X; Stage 2: step into seat
      if (Math.abs(p.x - p.targetX) > 6) {
        stepTargetX = p.targetX;
        stepTargetY = DOORWAY_ZONE.interiorY;
      }
    } else if (p.state === 'exiting') {
      p.lifecycle = 'EXITING';
      // Stage 1: step out of seat into aisle; Stage 2: walk aisle to doorway; Stage 3: step down out once open
      if (Math.abs(p.x - DOORWAY_ZONE.thresholdX) > 8) {
        if (Math.abs(p.y - DOORWAY_ZONE.interiorY) > 6) {
          stepTargetX = p.x;
          stepTargetY = DOORWAY_ZONE.interiorY;
        } else {
          stepTargetX = DOORWAY_ZONE.thresholdX;
          stepTargetY = DOORWAY_ZONE.interiorY;
        }
      } else if (interior.isDoorwayPassable(state.atStop, state.doorOpen)) {
        stepTargetX = DOORWAY_ZONE.thresholdX;
        stepTargetY = DOORWAY_ZONE.exitThresholdY;
      } else {
        // Wait cleanly inside the sill until the sliding door is open at a stop
        stepTargetX = DOORWAY_ZONE.thresholdX;
        stepTargetY = DOORWAY_ZONE.interiorY;
      }
    } else if (
      p.lifecycle === 'EXIT_REQUESTED' &&
      p.stopsRemaining === 1 &&
      state.segmentProgress >= 0.94 &&
      p.state === 'standing'
    ) {
      // Destination imminent: standing rider edges toward doorway staging area without entering closed doorway
      const stagingX = Math.max(
        AISLE_MIN_X + 20,
        PRE_EXIT_STAGING_X - preExitStagedCount * 34
      );
      preExitStagedCount += 1;
      if (p.x < stagingX) {
        stepTargetX = stagingX;
        stepTargetY = p.y;
      }
    }

    const dx = stepTargetX - p.x;
    const dy = stepTargetY - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1.5) {
      p.x += (dx / dist) * Math.min(dist, spd * dt);
      p.y += (dy / dist) * Math.min(dist, spd * dt);
    } else {
      p.x = stepTargetX;
      p.y = stepTargetY;
      const reachedFinal =
        Math.abs(p.x - p.targetX) <= 2 && Math.abs(p.y - p.targetY) <= 2;
      if (reachedFinal) {
        p.x = p.targetX;
        p.y = p.targetY;
        if (p.state === 'boarding') {
          p.state = p.slotId?.startsWith('st_') ? 'standing' : 'seated';
          p.lifecycle = busMoving
            ? 'TRAVELLING'
            : p.state === 'standing'
              ? 'STANDING'
              : 'SEATED';
          // Natural subtle arrival cue for confused riders (never spammed)
          if (!p.knowsDestination && p.lastDialogueTag !== 'confused_ask') {
            const destNep = KATHMANDU_STOPS[p.destinationStopIndex].nepaliName;
            p.speech = pickLine(
              PASSENGER_ARCHETYPES[p.archetype].lines.askDest,
              state.nextSeq,
              destNep
            );
            p.speechTimer = 3.0;
            p.lastDialogueTag = 'confused_ask';
          }
        } else if (
          p.state === 'exiting' &&
          interior.isDoorwayPassable(state.atStop, state.doorOpen)
        ) {
          p.lifecycle = 'COMPLETED';
          state.completedJourneys += 1;
          recordObjectiveMetric(state, 'complete_journeys', 1);
          // Spawn continuous departing pedestrian right outside doorway apron (zero teleport/vanish!)
          state.nextSeq += 1;
          state.curbCommuters.push({
            id: `exit_${state.nextSeq}`,
            archetype: p.archetype,
            appearance: { ...p.appearance },
            name: p.name,
            x: DOORWAY_ZONE.thresholdX + 12,
            y: WAITING_ZONE.apronY,
            walkDir: 1,
            walkSpeed: Math.max(36, p.walkSpeed * 0.45),
            walkSpeedOnboard: p.walkSpeed,
            intent: 'exited',
            lifecycle: 'COMPLETED',
            boardingStopIndex: p.boardingStopIndex,
            destinationStopIndex: p.destinationStopIndex,
            stopsPlanned: 0,
            boardingDelay: 0,
            boardingPatience: 0,
            seatPreference: p.seatPreference,
            waitingBehavior: 'calm',
            offRoutePlace: '',
            pickyAboutCrowd: false,
            waving: false,
            lookingAtBus: false,
            activityProp: 'none',
            regularId: p.regularId ?? null,
            speech: p.farePaid ? 'धन्यवाद भाइ!' : null,
            speechTimer: p.farePaid ? 1.8 : 0,
          });
          toRemove.push(p.id);
          continue;
        }
      }
    }

    syncTravellingLifecycle(p, busMoving);

    if (
      !p.farePaid &&
      !p.fareReady &&
      p.state !== 'boarding' &&
      (!state.atStop || state.selectedPassengerId === p.id)
    ) {
      p.fareWaitTimer -= dt;
      if (p.fareWaitTimer <= 0) {
        p.fareReady = true;
        if (!p.speech && p.lastDialogueTag !== 'fare_offer_ready') {
          p.speech = p.studentCard
            ? 'दाइ, विद्यार्थी कार्ड छ — ४५% छुट!'
            : p.tenderedNote > p.trueFare
              ? 'भाइ, भाडा लिनुस्, फिर्ता दिनुस् है।'
              : 'दाइ, भाडा लिनुस् न।';
          p.speechTimer = 2.8;
          p.lastDialogueTag = 'fare_offer_ready';
        }
      }
    }
  }

  if (toRemove.length > 0) {
    const rm = new Set(toRemove);
    state.passengers = state.passengers.filter((p) => !rm.has(p.id));
    if (state.selectedPassengerId && rm.has(state.selectedPassengerId)) {
      state.selectedPassengerId = null;
    }
    refreshSeatFlags(state);
  }
}
