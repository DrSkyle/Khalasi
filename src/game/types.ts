export type GamePhase = 'TITLE' | 'PLAYING' | 'DRIVER_PROMOTED';

export type CameraView = 'exterior' | 'interior';

export type WeatherType = 'clear' | 'cloudy' | 'rain' | 'dusty';

export type TimeOfDay =
  | 'early_morning'
  | 'morning_rush'
  | 'midday'
  | 'afternoon'
  | 'evening'
  | 'night'
  // Legacy aliases retained for backwards compatibility with earlier tests/saves
  | 'morning'
  | 'sunset';

export type SeatZoneType = 'buda' | 'mahila' | 'apanga' | 'general' | 'standing';

export interface BusSlot {
  id: string;
  zone: SeatZoneType;
  label: string;
  x: number; // Logical 960x540 interior coordinates
  y: number;
  row: 'back' | 'front';
}

export interface BusTierDef {
  id: string;
  name: string;
  subtitle: string;
  cost: number;
  seatCount: number;
  fareBonus: number;
  bodyColor: string;
  stripeColor: string;
  trimColor: string;
  speedBonus: number;
}

export type PassengerArchetypeId =
  | 'buda_bajey'
  | 'elderly_ama'
  | 'mahila_market'
  | 'mahila_office'
  | 'parent_child'
  | 'apanga_rider'
  | 'college_boy'
  | 'college_girl'
  | 'lama_monk'
  | 'guitar_youth'
  | 'office_dai'
  | 'tarkari_didi'
  | 'sneaky_evader'
  | 'tourist_trekker';

export interface PassengerAppearance {
  skin: string;
  skinShadow: string;
  hair: string;
  hairStyle: 'short' | 'messy' | 'bun' | 'long' | 'bald' | 'bob';
  top: string;
  topShadow: string;
  bottom: string;
  accent: string;
  hat: 'topi' | 'cap' | 'sunhat' | 'scarf' | 'goggles' | 'none';
  prop:
    | 'beads'
    | 'headphones'
    | 'basket'
    | 'briefcase'
    | 'child'
    | 'cane'
    | 'guitar'
    | 'backpack'
    | 'glasses'
    | 'none';
}

export type PassengerLifecycleState =
  | 'WAITING'
  | 'APPROACHING'
  | 'BOARDING'
  | 'FINDING_SEAT'
  | 'SEATED'
  | 'STANDING'
  | 'TRAVELLING'
  | 'EXIT_REQUESTED'
  | 'EXITING'
  | 'COMPLETED';

export type SeatPreference = 'window' | 'aisle' | 'front' | 'back' | 'any';
export type WaitingBehavior = 'watchful' | 'calm' | 'impatient';

export interface StudentIdCard {
  studentName: string;
  collegeName: string;
  validUntilBS: number; // Current B.S. year is 2083; >= 2083 valid, < 2083 expired
  issueReason: 'valid' | 'expired' | 'fake_college' | 'photocopy';
  stampText: string;
  discountFare: number; // 45% student discount fare
  fullFare: number;
  inspected: boolean;
}

export interface Passenger {
  id: string;
  name: string;
  roleLabel: string;
  archetype: PassengerArchetypeId;
  appearance: PassengerAppearance;
  needsZone: SeatZoneType;
  knowsDestination: boolean;
  boardingStopIndex: number;
  destinationStopIndex: number;
  // Realistic multi-stop tracking: riders stay aboard for 2–4 stops!
  stopsRemaining: number;
  stopsTraveled: number;
  // Only triggers mid-route on their FINAL stretch (never right after boarding!)
  midRouteStopProgress: number | null;
  midRouteStopTriggered: boolean;
  midRouteMissed: boolean;
  // Authentic cash-bag fare & change economy
  trueFare: number;
  tenderedNote: number; // e.g., 25, 30, 50, 100, 500
  fareWaitTimer: number; // realistic delay before reaching for wallet
  fareReady: boolean;
  farePaid: boolean;
  underpaid: boolean; // offered note is less than trueFare
  pendingShortage: number; // if caught shortchanging, how much the rider demands back!
  isStudent: boolean;
  studentCard?: StudentIdCard | null;
  isEvader: boolean;
  alertness: number; // 0..1 chance to count change and catch shortchanging
  liedTo: boolean;
  wantsExit: boolean;
  slotId: string | null;
  sittingWrongSeat: boolean;
  needsSeatHelp: boolean;
  assisted: boolean; // elderly/priority passenger gently assisted by Khalasi
  interactCooldown: number; // avoids repeating identical dialogue lines
  lastDialogueTag: string | null;
  // Recurring passenger & dynamic event hooks
  regularId?: string | null;
  eventTag?: DynamicEventKind | null;
  carryingHeavyBag?: boolean;
  forgotUmbrella?: boolean;
  wrongBus?: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  boardingX: number;
  walkSpeed: number; // individual walking speed inside aisle (px/s)
  seatPreference: SeatPreference;
  lifecycle: PassengerLifecycleState;
  state: 'boarding' | 'seated' | 'standing' | 'exiting';
  mood: 'happy' | 'calm' | 'confused' | 'annoyed';
  patience: number; // 0..100
  speech: string | null;
  speechTimer: number;
  popAnim: number;
}

export type StreetPedestrianIntent =
  | 'walking_by' // going elsewhere (Patan/Chabahil/home) — won't board even if you shout!
  | 'waiting_for_route' // actually going along our route — boards autonomously or when called
  | 'boarding' // approaching the open microbus doorway in queue
  | 'refused' // turned away because bus is too packed or wrong route
  | 'exited'; // just stepped out of our microbus and walking away onto roadside

export interface CurbCommuter {
  id: string;
  archetype: PassengerArchetypeId;
  appearance: PassengerAppearance;
  name: string;
  x: number;
  y: number; // continuous roadside Y coordinate (smooth transition sidewalk <-> apron)
  walkDir: -1 | 1;
  walkSpeed: number;
  walkSpeedOnboard: number;
  intent: StreetPedestrianIntent;
  lifecycle: PassengerLifecycleState;
  boardingStopIndex: number;
  destinationStopIndex: number;
  stopsPlanned: number;
  boardingDelay: number; // natural pause before autonomously approaching open door
  boardingPatience: number;
  seatPreference: SeatPreference;
  waitingBehavior: WaitingBehavior;
  offRoutePlace: string; // e.g. 'पाटन', 'चाबहिल' when walking_by
  pickyAboutCrowd: boolean; // refuses if no seats left
  waving: boolean;
  lookingAtBus: boolean;
  activityProp: 'none' | 'shopping_bags' | 'tarkari_basket';
  regularId?: string | null;
  speech: string | null;
  speechTimer: number;
}

export type TrafficVehicleType =
  | 'motorcycle'
  | 'scooter'
  | 'taxi'
  | 'microbus'
  | 'car'
  | 'delivery';

export type TrafficLane = 'same_bus' | 'same_outer' | 'opposite';

export type TrafficVehicleState =
  | 'cruising'
  | 'overtaking'
  | 'slowing'
  | 'stopped'
  | 'idling';

export type TrafficCongestionLevel = 'light' | 'moderate' | 'heavy' | 'blocked';

export interface TrafficVehicle {
  id: string;
  type: TrafficVehicleType;
  lane: TrafficLane;
  direction: -1 | 1; // 1 = same direction as player microbus, -1 = opposite direction
  x: number; // screen-relative world X (player bus spans x=82..862)
  speed: number; // current road speed in normalized bus units (1.0 = bus cruise)
  desiredSpeed: number; // target road speed before congestion/spacing
  length: number; // vehicle footprint length in logical px for non-overlapping spacing
  state: TrafficVehicleState;
  braking: boolean;
  headlightsOn: boolean;
  wheelPhase: number;
  vibrationPhase: number;
  variant: number; // visual color/rider variation (0..3)
}

export type StreetActivityKind =
  | 'vendor_stall'
  | 'shopper_walk'
  | 'roadside_crosser'
  | 'street_dog'
  | 'parked_taxi';

export interface StreetActivity {
  id: string;
  kind: StreetActivityKind;
  x: number; // logical world X along the far roadside / sidewalk
  y?: number; // continuous Y for pedestrians visibly traversing road crossings
  crossingState?: 'waiting_curb' | 'crossing_far' | 'crossing_near' | 'crossed';
  walkDir: -1 | 1;
  walkSpeed: number; // 0 for stationary vendor/resting dog/parked taxi
  resting: boolean; // used by street dog (resting vs walking)
  variant: number;
  phase: number;
}

export interface TrafficState {
  vehicles: TrafficVehicle[];
  congestion: TrafficCongestionLevel;
  congestionTimer: number;
  congestionCycleIndex: number;
  blockageRemaining: number;
  spawnTimer: number;
  density: number; // 0.25..1.0 smoothed traffic density
  leadGapPx: number | null; // distance from player bus nose to closest same_bus vehicle ahead
  leadSpeed: number | null; // road speed of closest same_bus vehicle ahead
  speedCap: number; // recommended max bus speed (0..1) based on same_bus traffic ahead
  streetActivities: StreetActivity[];
  activityTimer: number;
}

export interface FloatingNotice {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export type KathmanduStopId =
  | 'kalanki'
  | 'balkhu'
  | 'teku'
  | 'ratnapark'
  | 'koteshwor';

export interface RouteStop {
  id: KathmanduStopId;
  name: string;
  nepaliName: string;
  vibe: 'junction' | 'market' | 'workshop' | 'park' | 'hub';
  demand: number;
  baseFare: number;
  tagline: string;
}

export type DriverState =
  | 'WAITING_AT_STOP'
  | 'PREPARING_TO_DEPART'
  | 'ACCELERATING'
  | 'CRUISING'
  | 'APPROACHING_STOP'
  | 'BRAKING'
  | 'STOPPED';

export interface DriverPerson {
  name: string;
  age: number;
  retired: boolean;
  generation: number; // 1 = Maila Dai, 2 = Raju Dai
  trust: number; // 0..100
  mood: 'happy' | 'calm' | 'grumpy';
  state: DriverState;
  stateTimer: number;
  departureSignaled: boolean;
  lastReactionTag: string | null;
  reactionCooldown: number;
  steeringPhase: number;
  postureLean: number; // -1 (lean back on accel) .. +1 (lean forward on braking)
  speech: string | null;
  speechTimer: number;
}

export interface GameSettings {
  muted: boolean;
  masterVolume: number;
  sfxVolume: number;
  radioVolume: number;
  reducedMotion: boolean;
  nepaliScript?: 'roman' | 'devanagari';
}

export type GameSignalType =
  | 'coin_clink'
  | 'note_rustle'
  | 'help_chime'
  | 'seat_move'
  | 'call_rider'
  | 'roof_slap'
  | 'door_open'
  | 'door_close'
  | 'stop_bell'
  | 'caught_lying'
  | 'engine_engage'
  | 'engine_accel'
  | 'engine_brake'
  | 'driver_ack'
  | 'level_up'
  | 'month_passed'
  | 'bus_horn'
  | 'event_chime'
  | 'garage_wrench'
  | 'achievement_unlock';

export interface GameSignal {
  type: GameSignalType;
  payload?: Record<string, unknown>;
}

export type InteractionEffectKind =
  | 'note_received'
  | 'change_given'
  | 'help_thanks'
  | 'dispute';

export interface InteractionEffect {
  id: string;
  kind: InteractionEffectKind;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  label: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export type SpatialFeedbackKind =
  | 'reached_passenger'
  | 'reached_doorway'
  | 'too_far'
  | 'blocked';

export interface SpatialFeedback {
  kind: SpatialFeedbackKind;
  x: number;
  y: number;
  targetX?: number;
  timer: number;
  maxTimer: number;
}

/* ========================================================================
 * DYNAMIC EVENTS, RECURRING PASSENGERS, CAREER, DRIVER MODE, GARAGE & META
 * ======================================================================== */

export type DynamicEventKind =
  | 'late_exam_student'
  | 'elderly_boarding_help'
  | 'forgotten_umbrella'
  | 'wrong_bus_rider'
  | 'insufficient_fare'
  | 'landmark_stop_request'
  | 'vendor_chiya_offer'
  | 'seat_disagreement'
  | 'heavy_bag_assist'
  | 'recurring_reunion'
  | 'traffic_police_check'
  | 'rival_microbus_race'
  | 'pickpocket_alert'
  | 'drunk_uncle_mahila'
  | 'tourist_foreign_cash'
  | 'tarkari_sack_aisle';

export interface ActiveDynamicEvent {
  id: string;
  kind: DynamicEventKind;
  titleNepali: string;
  summary: string;
  actionLabel: string;
  secondaryActionLabel?: string;
  passengerId?: string | null;
  stopId: KathmanduStopId;
  timeRemaining: number;
  maxDuration: number;
  resolved: boolean;
  rewardCash?: number;
  costCash?: number;
  urgent?: boolean;
  shoutCount?: number;
  shoutTarget?: number;
}

export interface DynamicEventSystemState {
  active: ActiveDynamicEvent | null;
  cooldown: number;
  recentKinds: DynamicEventKind[];
  eventsResolved: number;
  eventsCompletedByKind: Partial<Record<DynamicEventKind, number>>;
}

export interface RecurringPassengerMemory {
  id: string;
  encounters: number;
  relationship: number; // 0..100
  storyStage: number; // 0..3
  lastStopId: KathmanduStopId | null;
  lastOutcome: 'helpful' | 'honest' | 'shortchanged' | 'neutral' | null;
  rememberedTags: string[];
}

export type CareerStageId =
  | 'naya_khalasi'
  | 'anubhavi_khalasi'
  | 'baristha_khalasi'
  | 'driver_training'
  | 'driver'
  | 'bus_operator';

export type PlayerRole = 'khalasi' | 'driver';

export interface DriverInputState {
  throttle: boolean;
  brake: boolean;
  hornTimer: number;
}

export interface DriverTrainingMetrics {
  smoothStops: number;
  cleanDepartures: number;
  safeCruisingSeconds: number;
  harshBrakes: number;
  completed: boolean;
}

export interface CareerState {
  stage: CareerStageId;
  xp: number;
  reputation: number; // 0..100
  role: PlayerRole;
  driverUnlocked: boolean;
  operatorUnlocked: boolean;
  training: DriverTrainingMetrics;
  routeLoopsCompleted: number;
  successfulJourneys: number;
}

export type UpgradeCategory =
  | 'engine'
  | 'brakes'
  | 'suspension'
  | 'tyres'
  | 'transmission'
  | 'cooling'
  | 'interior'
  | 'exterior'
  | 'capacity';

export type GarageUpgrades = Record<UpgradeCategory, number>; // 0..3 per category

export interface BusCondition {
  engine: number; // 0..100
  brakes: number; // 0..100
  tyres: number; // 0..100
  suspension: number; // 0..100
  cleanliness: number; // 0..100
}

export type BusPaintId =
  | 'kalanki_cream'
  | 'himal_teal'
  | 'sajha_green'
  | 'pokhara_saffron'
  | 'valley_crimson';

export interface BusCustomization {
  busName: string;
  paintId: BusPaintId;
}

export interface JourneyLedger {
  journeyIndex: number;
  startedAtMs: number;
  faresEarned: number;
  bonusEarned: number;
  fuelExpense: number;
  maintenanceExpense: number;
  khalasiWageExpense: number;
  passengersServed: number;
  honestFares: number;
  eventsHandled: number;
  distanceUnits: number;
  smoothDrivingBonus: number;
  rolePlayed: PlayerRole;
}

export interface JourneySettlement {
  journeyId: string;
  journeyIndex: number;
  completedAtMs: number;
  durationSec: number;
  rolePlayed: PlayerRole;
  faresEarned: number;
  bonusEarned: number;
  fuelExpense: number;
  maintenanceExpense: number;
  khalasiWageExpense: number;
  netEarnings: number;
  passengersServed: number;
  eventsHandled: number;
  xpEarned: number;
  reputationDelta: number;
  careerStageAfter: CareerStageId;
  nextMilestoneHint: string;
}

export interface ObjectiveProgress {
  id: string;
  title: string;
  nepaliTitle: string;
  kind:
    | 'collect_fares'
    | 'honest_fares'
    | 'complete_journeys'
    | 'resolve_events'
    | 'seat_matches'
    | 'earn_cash'
    | 'driver_stops';
  target: number;
  progress: number;
  rewardCash: number;
  rewardXp: number;
  claimed: boolean;
}

export type AchievementId =
  | 'first_fare'
  | 'honest_conductor'
  | 'kalanki_to_koteshwor'
  | 'seat_guardian'
  | 'kathmandu_friend'
  | 'monsoon_rider'
  | 'night_shift'
  | 'event_helper'
  | 'upgrade_enthusiast'
  | 'driver_license_earned'
  | 'behind_the_wheel'
  | 'bus_owner';

export interface PlayerProfile {
  playerId: string;
  displayName: string;
  busName: string;
  avatarColor: string;
}

export interface GameState {
  phase: GamePhase;
  paused: boolean;
  view: CameraView;
  viewBlend: number; // 0 = exterior street view, 1 = full interior cutaway
  // Embodied Walkable Khalasi inside the microbus aisle!
  khalasiX: number; // 134 (back of bus) .. 656 (doorway)
  khalasiTargetX: number | null; // walk target when clicking a passenger or aisle spot
  khalasiFacing: -1 | 1;
  khalasiMoving: boolean;
  pendingInteractPassengerId: string | null; // opens interaction automatically once Khalasi walks over!
  pendingBlockedPassengerId: string | null; // target passenger that was blocked by an aisle obstacle
  selectedPassengerId: string | null;
  spatialFeedback: SpatialFeedback | null;
  callCooldown: number; // real 3.8s voice cooldown — no spam calling!
  // Rhythm shouting: a beat that cycles 0..1; shouting near the downbeat is a "Perfect"
  shoutBeat: number;
  shoutCombo: number;
  shoutResult: { kind: 'perfect' | 'good' | 'miss'; timer: number } | null;
  // Rush Combo, Voice Stamina & Chiya Boost
  comboStreak: number;
  comboTimer: number;
  voiceStamina: number; // 0..100
  chiyaBoostTimer: number; // seconds of Masala Chiya hustle boost remaining
  // Life & Time Progression
  year: number;
  month: number; // 1..12
  lapsCompleted: number;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  wiperPhase: number;
  // Route & Realistic Bus Motion
  currentStopIndex: number;
  nextStopIndex: number;
  segmentProgress: number; // 0..1 (~55s per stretch between major stops)
  busSpeed: number; // 0..1
  targetBusSpeed: number;
  busAcceleration: number; // normalized longitudinal accel (-1..+1)
  suspensionPitch: number; // subtle chassis pitch in radians
  suspensionBounce: number; // deterministic vertical suspension offset (px)
  enginePhase: number; // deterministic engine/road oscillation clock (rad)
  atStop: boolean;
  isMidRouteStop: boolean;
  stopWaitRemaining: number;
  stopWaitTotalElapsed: number;
  stopRequested: boolean;
  doorOpen: number;
  worldScroll: number;
  shakeTrauma: number;
  // Economy, Honesty & Driver Career
  cash: number;
  lifetimeEarned: number;
  honestyScore: number; // 0..100
  busTierIndex: number;
  hasLicense: boolean;
  ownsBus: boolean;
  totalFaresCollected: number;
  totalLiesSucceeded: number;
  totalLiesCaught: number;
  totalSeatsMatched: number;
  completedJourneys: number;
  unpaidExits: number;
  // Expanded Systems: Career, Driver Mode, Garage, Events, Regulars, Objectives, Economy
  career: CareerState;
  driverInput: DriverInputState;
  aiKhalasiTimer: number;
  upgrades: GarageUpgrades;
  condition: BusCondition;
  customization: BusCustomization;
  dynamicEvents: DynamicEventSystemState;
  recurringMemory: Record<string, RecurringPassengerMemory>;
  journeyLedger: JourneyLedger;
  lastSettlement: JourneySettlement | null;
  dailyDateKey: string;
  dailyObjectives: ObjectiveProgress[];
  weeklyKey: string;
  weeklyChallenges: ObjectiveProgress[];
  achievements: AchievementId[];
  recentAchievementBanner: { id: AchievementId; title: string; timer: number } | null;
  profile: PlayerProfile;
  // Actors
  driver: DriverPerson;
  khalasiSpeech: string | null;
  khalasiSpeechTimer: number;
  khalasiActionTimer: number;
  passengers: Passenger[];
  curbCommuters: CurbCommuter[];
  traffic: TrafficState;
  notices: FloatingNotice[];
  interactionEffects: InteractionEffect[];
  // Timers
  pedestrianSpawnTimer: number;
  monthBannerText: string | null;
  monthBannerTimer: number;
  nextSeq: number;
  settings: GameSettings;
  pendingSignals: GameSignal[];
}
