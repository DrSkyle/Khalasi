import { getLocationByIndex } from '../data/kathmanduLocations';
import { BUS_TIERS, KATHMANDU_STOPS } from '../data/routes';
import type {
  GameState,
  StreetActivity,
  StreetActivityKind,
  TrafficCongestionLevel,
  TrafficLane,
  TrafficState,
  TrafficVehicle,
  TrafficVehicleType,
} from '../types';
import {
  BUS_FOOTPRINT,
  WORLD_Y,
  isVehicleAllowedInLane,
  overlapsPlayerBusFootprint,
} from '../world/WorldGeometry';

export const ROAD_PX_PER_UNIT = 130; // Matches worldScroll speed scale in driverController.ts
export const BUS_REAR_X = BUS_FOOTPRINT.rearX;
export const BUS_FRONT_X = BUS_FOOTPRINT.frontX;
export const MAX_TRAFFIC_VEHICLES = 9;
export const MAX_STREET_ACTIVITIES = 4;

export const TRAFFIC_BOUNDS = {
  despawnMinX: -240,
  despawnMaxX: 1280,
  spawnBehindX: -95,
  spawnAheadX: 1055,
  safeGapPx: 38,
  minGapPx: 20,
  minBusGapPx: 26,
  blockageHoldSeconds: 6.5,
} as const;

export const VEHICLE_SPECS: Record<
  TrafficVehicleType,
  { length: number; baseSpeed: number; accel: number; decel: number }
> = {
  motorcycle: { length: 48, baseSpeed: 1.46, accel: 1.15, decel: 1.45 },
  scooter: { length: 46, baseSpeed: 1.3, accel: 1.0, decel: 1.35 },
  taxi: { length: 78, baseSpeed: 0.94, accel: 0.72, decel: 1.1 },
  car: { length: 82, baseSpeed: 1.04, accel: 0.78, decel: 1.12 },
  microbus: { length: 108, baseSpeed: 0.86, accel: 0.56, decel: 0.92 },
  delivery: { length: 96, baseSpeed: 0.72, accel: 0.48, decel: 0.88 },
};

const CONGESTION_CYCLE: readonly TrafficCongestionLevel[] = [
  'light',
  'moderate',
  'heavy',
  'blocked',
  'moderate',
  'light',
];

const CONGESTION_DENSITY: Record<TrafficCongestionLevel, number> = {
  light: 0.28,
  moderate: 0.56,
  heavy: 0.84,
  blocked: 1.0,
};

const CONGESTION_TARGET_COUNT: Record<TrafficCongestionLevel, number> = {
  light: 3,
  moderate: 5,
  heavy: 7,
  blocked: 8,
};

const CONGESTION_SPAWN_INTERVAL: Record<TrafficCongestionLevel, number> = {
  light: 3.4,
  moderate: 2.1,
  heavy: 1.35,
  blocked: 1.5,
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function detRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Create a clean, deterministic initial TrafficState.
 * Begins in light free-flowing Kathmandu traffic so initial stop departures stay crisp.
 */
export function createInitialTrafficState(): TrafficState {
  return {
    vehicles: [
      {
        id: 'veh_init_taxi',
        type: 'taxi',
        lane: 'opposite',
        direction: -1,
        x: 920,
        speed: 0.9,
        desiredSpeed: 0.9,
        length: VEHICLE_SPECS.taxi.length,
        state: 'cruising',
        braking: false,
        headlightsOn: true,
        wheelPhase: 0,
        vibrationPhase: 0.7,
        variant: 0,
      },
      {
        id: 'veh_init_scooter',
        type: 'scooter',
        lane: 'same_outer',
        direction: 1,
        x: 240,
        speed: 1.32,
        desiredSpeed: 1.32,
        length: VEHICLE_SPECS.scooter.length,
        state: 'overtaking',
        braking: false,
        headlightsOn: true,
        wheelPhase: 0,
        vibrationPhase: 1.9,
        variant: 1,
      },
    ],
    congestion: 'light',
    congestionTimer: 26.0,
    congestionCycleIndex: 0,
    blockageRemaining: 0,
    spawnTimer: 2.6,
    density: CONGESTION_DENSITY.light,
    leadGapPx: null,
    leadSpeed: null,
    speedCap: 1.0,
    streetActivities: [
      {
        id: 'act_init_vendor',
        kind: 'vendor_stall',
        x: 506,
        y: WORLD_Y.farSidewalkWalk,
        walkDir: -1,
        walkSpeed: 0,
        resting: false,
        variant: 0,
        phase: 0.4,
      },
      {
        id: 'act_init_dog',
        kind: 'street_dog',
        x: 786,
        y: WORLD_Y.farSidewalkWalk + 2,
        walkDir: -1,
        walkSpeed: 0,
        resting: true,
        variant: 0,
        phase: 1.2,
      },
    ],
    activityTimer: 5.5,
  };
}

/**
 * Check whether placing a vehicle of `length` at `x` in `lane` keeps safe separation
 * from all existing vehicles in that lane (and from the player microbus in `same_bus`).
 */
export function isLaneSpotClear(
  vehicles: readonly TrafficVehicle[],
  lane: TrafficLane,
  x: number,
  length: number,
  extraMargin = 16
): boolean {
  if (overlapsPlayerBusFootprint(lane, x, length, TRAFFIC_BOUNDS.minBusGapPx)) {
    return false;
  }
  for (const other of vehicles) {
    if (other.lane !== lane) continue;
    const minSep = (length + other.length) / 2 + TRAFFIC_BOUNDS.minGapPx + extraMargin;
    if (Math.abs(other.x - x) < minSep) {
      return false;
    }
  }
  return true;
}

/**
 * Spawn one deterministic Kathmandu road vehicle if lane clearance and cap allow.
 * Strictly obeys WorldGeometry lane/height rules so tall vehicles never obscure
 * the cutaway cabin in `same_outer`, and `same_bus` traffic never overlaps the player bus.
 */
export function spawnTrafficVehicle(
  state: GameState,
  opts?: {
    type?: TrafficVehicleType;
    lane?: TrafficLane;
    x?: number;
    speed?: number;
    variant?: number;
    force?: boolean;
  }
): TrafficVehicle | null {
  const traffic = state.traffic;
  if (!opts?.force && traffic.vehicles.length >= MAX_TRAFFIC_VEHICLES) {
    return null;
  }

  state.nextSeq += 1;
  const seq = state.nextSeq;
  const rLane = detRand(seq * 19 + 3);
  const rType = detRand(seq * 31 + 7);
  const rSpd = detRand(seq * 43 + 11);
  const loc = getLocationByIndex(state.currentStopIndex);

  let lane: TrafficLane;
  if (opts?.lane) {
    lane = opts.lane;
  } else if (traffic.congestion === 'heavy' || traffic.congestion === 'blocked') {
    lane = rLane < 0.38 ? 'same_bus' : rLane < 0.72 ? 'opposite' : 'same_outer';
  } else if (traffic.congestion === 'moderate') {
    lane = rLane < 0.24 ? 'same_bus' : rLane < 0.62 ? 'opposite' : 'same_outer';
  } else {
    // Light traffic keeps same_bus clear by default so initial cruising feels free
    const outerShare = Math.min(0.55, 0.36 + loc.overtakeLikelihood * 0.2);
    lane = rLane < 1 - outerShare ? 'opposite' : 'same_outer';
  }

  let type: TrafficVehicleType;
  if (opts?.type) {
    type = opts.type;
    // Enforce spatial lane rule unconditionally: tall vehicles cannot ride in foreground same_outer lane
    if (!isVehicleAllowedInLane(type, lane)) {
      lane = 'same_bus';
    }
  } else if (lane === 'same_outer') {
    // Foreground passing lane: low-profile motorcycles, scooters, cars, and taxis ONLY
    type =
      rType < 0.42
        ? 'motorcycle'
        : rType < 0.78
          ? 'scooter'
          : rType < 0.92
            ? 'car'
            : 'taxi';
  } else if (lane === 'same_bus') {
    // Bus lane vehicles ahead/behind: taxis, delivery vans, cars, and other Kathmandu microbuses
    type =
      rType < 0.3
        ? 'taxi'
        : rType < 0.58
          ? 'delivery'
          : rType < 0.82
            ? 'car'
            : 'microbus';
  } else {
    // Opposite lane: full Kathmandu mix (behind bus depth plane)
    type =
      rType < 0.28
        ? 'taxi'
        : rType < 0.5
          ? 'motorcycle'
          : rType < 0.68
            ? 'car'
            : rType < 0.82
              ? 'microbus'
              : rType < 0.93
                ? 'scooter'
                : 'delivery';
  }

  const spec = VEHICLE_SPECS[type];
  const direction: -1 | 1 = lane === 'opposite' ? -1 : 1;

  // Choose spawn position outside the visible stage
  let spawnX: number;
  if (typeof opts?.x === 'number') {
    spawnX = opts.x;
  } else if (lane === 'opposite') {
    spawnX = TRAFFIC_BOUNDS.spawnAheadX + Math.round(rSpd * 70);
  } else if (lane === 'same_outer') {
    // Faster vehicles spawn behind and overtake; slower scooters occasionally enter ahead
    spawnX =
      spec.baseSpeed > 1.05
        ? TRAFFIC_BOUNDS.spawnBehindX - Math.round(rSpd * 40)
        : TRAFFIC_BOUNDS.spawnAheadX + Math.round(rSpd * 40);
  } else {
    // same_bus vehicles mostly spawn ahead, occasionally trailing behind the player microbus
    spawnX =
      rSpd < 0.22 && !state.atStop
        ? TRAFFIC_BOUNDS.spawnBehindX - Math.round(rSpd * 60)
        : TRAFFIC_BOUNDS.spawnAheadX + Math.round(rSpd * 60);
  }

  if (!opts?.force && !isLaneSpotClear(traffic.vehicles, lane, spawnX, spec.length)) {
    return null;
  }

  const rainFactor = state.weather === 'rain' ? 0.88 : 1.0;
  const desiredSpeed = clamp(
    (spec.baseSpeed + (rSpd - 0.5) * 0.14) * rainFactor,
    0.42,
    1.62
  );
  const initialSpeed =
    typeof opts?.speed === 'number'
      ? clamp(opts.speed, 0, 1.65)
      : traffic.congestion === 'blocked' && lane === 'same_bus'
        ? 0.06
        : traffic.congestion === 'heavy' && lane === 'same_bus'
          ? Math.min(desiredSpeed, 0.52)
          : desiredSpeed;

  const headlightsOn =
    state.timeOfDay === 'sunset' ||
    state.timeOfDay === 'evening' ||
    state.timeOfDay === 'night' ||
    state.weather === 'rain' ||
    lane === 'opposite';

  const vehicle: TrafficVehicle = {
    id: `veh_${seq}`,
    type,
    lane,
    direction,
    x: spawnX,
    speed: initialSpeed,
    desiredSpeed,
    length: spec.length,
    state:
      initialSpeed <= 0.06
        ? 'stopped'
        : lane === 'same_outer' && initialSpeed > 1.08
          ? 'overtaking'
          : 'cruising',
    braking: initialSpeed <= 0.12,
    headlightsOn,
    wheelPhase: detRand(seq * 5) * Math.PI * 2,
    vibrationPhase: detRand(seq * 13) * Math.PI * 2,
    variant: opts?.variant ?? seq % 4,
  };

  traffic.vehicles.push(vehicle);
  return vehicle;
}

/**
 * Deterministically transition traffic congestion level (used by both the natural
 * Kathmandu density cycle and deterministic tests/verification scenes).
 */
export function setTrafficCongestion(
  state: GameState,
  level: TrafficCongestionLevel,
  opts?: { holdSeconds?: number; ensureLeadVehicle?: boolean }
): void {
  const traffic = state.traffic;
  traffic.congestion = level;
  traffic.density = CONGESTION_DENSITY[level];

  if (level === 'blocked') {
    const hold = opts?.holdSeconds ?? TRAFFIC_BOUNDS.blockageHoldSeconds;
    traffic.blockageRemaining = Math.max(1.5, hold);
    traffic.congestionTimer = traffic.blockageRemaining;
  } else {
    traffic.blockageRemaining = 0;
    traffic.congestionTimer =
      opts?.holdSeconds ??
      (level === 'heavy' ? 14.0 : level === 'moderate' ? 18.0 : 24.0);
  }

  if (
    opts?.ensureLeadVehicle !== false &&
    (level === 'heavy' || level === 'blocked')
  ) {
    const hasLead = traffic.vehicles.some(
      (v) => v.lane === 'same_bus' && v.x > BUS_FRONT_X + 20 && v.x < 1120
    );
    if (!hasLead) {
      spawnTrafficVehicle(state, {
        type: level === 'blocked' ? 'delivery' : 'taxi',
        lane: 'same_bus',
        x: 968,
        speed: level === 'blocked' ? 0.04 : 0.46,
        force: true,
      });
    }
  }
}

/**
 * Spawn subtle everyday Kathmandu roadside activity (vendor, shopper, crosser, dog, parked taxi).
 * Road crossers begin strictly on the far curb and visibly traverse the road only when clear of the bus!
 */
export function spawnStreetActivity(
  state: GameState,
  opts?: {
    kind?: StreetActivityKind;
    x?: number;
    resting?: boolean;
    variant?: number;
    force?: boolean;
  }
): StreetActivity | null {
  const traffic = state.traffic;
  if (!opts?.force && traffic.streetActivities.length >= MAX_STREET_ACTIVITIES) {
    return null;
  }

  state.nextSeq += 1;
  const seq = state.nextSeq;
  const rKind = detRand(seq * 23 + 5);
  const rVar = detRand(seq * 37 + 9);

  const kind: StreetActivityKind =
    opts?.kind ??
    (rKind < 0.24
      ? 'vendor_stall'
      : rKind < 0.48
        ? 'shopper_walk'
        : rKind < 0.68
          ? 'street_dog'
          : rKind < 0.86
            ? 'roadside_crosser'
            : 'parked_taxi');

  const spawnX = opts?.x ?? (kind === 'shopper_walk' && rVar < 0.35 ? -40 : 1030);
  if (!opts?.force) {
    const tooClose = traffic.streetActivities.some(
      (a) => Math.abs(a.x - spawnX) < 120
    );
    if (tooClose) return null;
  }

  const resting =
    opts?.resting ?? (kind === 'street_dog' ? rVar < 0.55 : false);
  const walkDir: -1 | 1 = spawnX < 0 ? 1 : -1;
  const walkSpeed =
    kind === 'vendor_stall' || kind === 'parked_taxi'
      ? 0
      : kind === 'street_dog'
        ? resting
          ? 0
          : 22 + rVar * 12
        : kind === 'roadside_crosser'
          ? 14 + rVar * 8
          : 26 + rVar * 14;

  const act: StreetActivity = {
    id: `act_${seq}`,
    kind,
    x: spawnX,
    y: WORLD_Y.farSidewalkWalk,
    crossingState: kind === 'roadside_crosser' ? 'waiting_curb' : undefined,
    walkDir,
    walkSpeed,
    resting,
    variant: opts?.variant ?? seq % 4,
    phase: rVar * Math.PI * 2,
  };
  traffic.streetActivities.push(act);
  return act;
}

/**
 * Deterministic step for Kathmandu road traffic, congestion progression,
 * vehicle spacing/overtaking, bus lead-vehicle sensing, and everyday street activity.
 */
export function stepTrafficSystem(state: GameState, dt: number): void {
  if (dt <= 0 || state.paused) return;

  const traffic = state.traffic;
  const tier = BUS_TIERS[state.busTierIndex];
  const busRoadSpeed =
    state.phase === 'TITLE'
      ? 44 / ROAD_PX_PER_UNIT
      : state.atStop
        ? 0
        : state.busSpeed * tier.speedBonus;

  // 1. Gradual deterministic congestion progression (location & rush-hour aware!)
  if (state.phase === 'PLAYING' && !state.atStop) {
    if (traffic.congestion === 'blocked') {
      traffic.blockageRemaining = Math.max(0, traffic.blockageRemaining - dt);
      traffic.congestionTimer = traffic.blockageRemaining;
      if (traffic.blockageRemaining <= 0) {
        traffic.congestionCycleIndex =
          (traffic.congestionCycleIndex + 1) % CONGESTION_CYCLE.length;
        setTrafficCongestion(state, 'moderate', {
          holdSeconds: 16.0,
          ensureLeadVehicle: false,
        });
      }
    } else {
      const stopDemand = KATHMANDU_STOPS[state.nextStopIndex]?.demand ?? 5;
      const rushScale =
        state.timeOfDay === 'morning_rush' || state.timeOfDay === 'evening'
          ? 1.2
          : state.timeOfDay === 'night' || state.timeOfDay === 'early_morning'
            ? 0.72
            : 1.0;
      const demandScale = (stopDemand >= 6 ? 1.15 : 1.0) * rushScale;
      traffic.congestionTimer = Math.max(
        0,
        traffic.congestionTimer - dt * demandScale
      );
      if (traffic.congestionTimer <= 0) {
        traffic.congestionCycleIndex =
          (traffic.congestionCycleIndex + 1) % CONGESTION_CYCLE.length;
        const nextLevel = CONGESTION_CYCLE[traffic.congestionCycleIndex];
        setTrafficCongestion(state, nextLevel);
      }
    }
  }

  // Smooth density indicator
  const targetDensity = CONGESTION_DENSITY[traffic.congestion];
  traffic.density += (targetDensity - traffic.density) * Math.min(1, dt * 1.4);

  // 2. Deterministic spawning ahead/behind visible road region
  const targetCount = CONGESTION_TARGET_COUNT[traffic.congestion];
  traffic.spawnTimer -= dt;
  if (traffic.spawnTimer <= 0) {
    if (traffic.vehicles.length < targetCount) {
      spawnTrafficVehicle(state);
    }
    const baseInt = CONGESTION_SPAWN_INTERVAL[traffic.congestion];
    traffic.spawnTimer = baseInt + detRand(state.nextSeq * 17) * 0.85;
  }

  // 3. Per-lane speed, congestion response, spacing & non-overlap enforcement
  const lanes: TrafficLane[] = ['opposite', 'same_outer', 'same_bus'];
  const headlightsLowLight =
    state.timeOfDay === 'sunset' ||
    state.timeOfDay === 'evening' ||
    state.timeOfDay === 'night' ||
    state.weather === 'rain';

  for (const lane of lanes) {
    const laneVehicles = traffic.vehicles.filter((v) => v.lane === lane);
    if (laneVehicles.length === 0) continue;

    // Sort front-most first along travel direction so followers see updated leader positions
    laneVehicles.sort((a, b) =>
      a.direction === 1 ? b.x - a.x : a.x - b.x
    );

    for (let i = 0; i < laneVehicles.length; i++) {
      const v = laneVehicles[i];
      const spec = VEHICLE_SPECS[v.type];
      const leader = i > 0 ? laneVehicles[i - 1] : null;

      let targetSpeed = v.desiredSpeed;
      if (lane === 'same_bus') {
        if (traffic.congestion === 'blocked') {
          targetSpeed = 0;
        } else if (traffic.congestion === 'heavy') {
          targetSpeed = Math.min(targetSpeed, 0.44);
        } else if (traffic.congestion === 'moderate') {
          targetSpeed = Math.min(targetSpeed, 0.78);
        }
      } else if (lane === 'same_outer') {
        if (traffic.congestion === 'blocked') {
          targetSpeed = Math.min(targetSpeed, 0.48);
        } else if (traffic.congestion === 'heavy') {
          targetSpeed = Math.min(targetSpeed, 0.82);
        }
      } else if (lane === 'opposite') {
        if (traffic.congestion === 'heavy' || traffic.congestion === 'blocked') {
          targetSpeed = Math.min(targetSpeed, 0.65);
        }
      }

      let braking = false;

      // React to leading vehicle in the same lane
      if (leader) {
        const gap =
          v.direction * (leader.x - v.x) - (leader.length + v.length) / 2;
        if (gap < TRAFFIC_BOUNDS.safeGapPx * 2.4) {
          const proximity = clamp(
            (gap - TRAFFIC_BOUNDS.minGapPx) /
              (TRAFFIC_BOUNDS.safeGapPx * 2.4 - TRAFFIC_BOUNDS.minGapPx),
            0,
            1
          );
          const capFromLeader =
            gap <= TRAFFIC_BOUNDS.safeGapPx
              ? Math.min(leader.speed, leader.speed * 0.85)
              : leader.speed + (targetSpeed - leader.speed) * proximity;
          if (capFromLeader < targetSpeed - 0.04) {
            targetSpeed = Math.max(0, capFromLeader);
            braking = true;
          }
        }
      }

      // In same_bus lane, a trailing vehicle behind the player's microbus yields cleanly
      if (lane === 'same_bus' && v.x < BUS_REAR_X) {
        const gapToBus = BUS_REAR_X - (v.x + v.length / 2);
        if (gapToBus < TRAFFIC_BOUNDS.safeGapPx * 2.2) {
          const busCap =
            gapToBus <= TRAFFIC_BOUNDS.minBusGapPx + 10
              ? busRoadSpeed * 0.85
              : busRoadSpeed +
                (targetSpeed - busRoadSpeed) *
                  clamp(
                    (gapToBus - TRAFFIC_BOUNDS.minBusGapPx) /
                      (TRAFFIC_BOUNDS.safeGapPx * 2),
                    0,
                    1
                  );
          if (busCap < targetSpeed - 0.03) {
            targetSpeed = Math.max(0, busCap);
            braking = true;
          }
        }
      }

      // Smoothly accelerate or decelerate toward targetSpeed
      if (v.speed > targetSpeed + 0.01) {
        v.speed = Math.max(targetSpeed, v.speed - spec.decel * dt);
        braking = true;
      } else if (v.speed < targetSpeed - 0.01) {
        v.speed = Math.min(targetSpeed, v.speed + spec.accel * dt);
      } else {
        v.speed = targetSpeed;
      }

      // Relative horizontal motion with respect to the player's microbus
      const relativeUnits =
        v.direction === 1 ? v.speed - busRoadSpeed : -v.speed - busRoadSpeed;
      v.x += relativeUnits * ROAD_PX_PER_UNIT * dt;

      // Hard non-overlap separation clamp with leading vehicle
      if (leader) {
        const minCenterDist =
          (leader.length + v.length) / 2 + TRAFFIC_BOUNDS.minGapPx;
        const currentDist = v.direction * (leader.x - v.x);
        if (currentDist < minCenterDist) {
          v.x = leader.x - v.direction * minCenterDist;
          v.speed = Math.min(v.speed, leader.speed);
          braking = true;
        }
      }

      // Hard non-overlap separation with player microbus in same_bus lane
      if (lane === 'same_bus') {
        const half = v.length / 2;
        if (v.x >= BUS_FRONT_X - 10) {
          const minFrontCenter = BUS_FRONT_X + half + TRAFFIC_BOUNDS.minBusGapPx;
          if (v.x < minFrontCenter) {
            v.x = minFrontCenter;
          }
        } else if (v.x <= BUS_REAR_X + 10) {
          const maxRearCenter = BUS_REAR_X - half - TRAFFIC_BOUNDS.minBusGapPx;
          if (v.x > maxRearCenter) {
            v.x = maxRearCenter;
            v.speed = Math.min(v.speed, busRoadSpeed);
            braking = true;
          }
        }
      }

      // Update vehicle movement state, lights, wheel rotation & subtle vibration clock
      v.braking = braking || v.speed < 0.08;
      v.headlightsOn = headlightsLowLight || v.lane === 'opposite';
      if (v.speed <= 0.04) {
        v.state = traffic.congestion === 'blocked' ? 'stopped' : 'idling';
      } else if (braking) {
        v.state = 'slowing';
      } else if (v.lane === 'same_outer' && v.speed > busRoadSpeed + 0.14) {
        v.state = 'overtaking';
      } else {
        v.state = 'cruising';
      }

      v.wheelPhase =
        (v.wheelPhase + v.speed * ROAD_PX_PER_UNIT * dt * 0.075) % (Math.PI * 200);
      v.vibrationPhase =
        (v.vibrationPhase + dt * (12 + v.speed * 10)) % (Math.PI * 200);
    }
  }

  // 4. Clean up off-screen traffic vehicles to prevent leaks
  traffic.vehicles = traffic.vehicles.filter(
    (v) =>
      v.x >= TRAFFIC_BOUNDS.despawnMinX && v.x <= TRAFFIC_BOUNDS.despawnMaxX
  );

  // 5. Compute closest same_bus vehicle ahead of our microbus & recommended driver speedCap
  let closestGap: number | null = null;
  let closestSpeed: number | null = null;
  for (const v of traffic.vehicles) {
    if (v.lane !== 'same_bus') continue;
    const gap = v.x - v.length / 2 - BUS_FRONT_X;
    if (gap >= 0 && gap <= 320) {
      if (closestGap === null || gap < closestGap) {
        closestGap = gap;
        closestSpeed = v.speed;
      }
    }
  }
  traffic.leadGapPx = closestGap;
  traffic.leadSpeed = closestSpeed;

  if (closestGap !== null && closestSpeed !== null) {
    if (
      closestGap <= 48 &&
      (closestSpeed <= 0.12 || traffic.congestion === 'blocked')
    ) {
      traffic.speedCap = 0;
    } else if (closestGap <= 190) {
      const ratio = clamp((closestGap - 46) / 144, 0, 1);
      const laneCap =
        traffic.congestion === 'blocked'
          ? 0.24 * ratio
          : closestSpeed + (1.0 - closestSpeed) * ratio * 0.55;
      traffic.speedCap = clamp(laneCap, 0, 1);
    } else {
      traffic.speedCap =
        traffic.congestion === 'blocked'
          ? 0.35
          : traffic.congestion === 'heavy'
            ? 0.64
            : traffic.congestion === 'moderate'
              ? 0.88
              : 1.0;
    }
  } else {
    traffic.speedCap =
      traffic.congestion === 'blocked'
        ? 0.42
        : traffic.congestion === 'heavy'
          ? 0.72
          : 1.0;
  }

  // 6. Step lightweight everyday Kathmandu street-level activities with grounded road crossings
  traffic.activityTimer -= dt;
  if (traffic.activityTimer <= 0) {
    if (traffic.streetActivities.length < MAX_STREET_ACTIVITIES) {
      spawnStreetActivity(state);
    }
    traffic.activityTimer = 5.2 + detRand(state.nextSeq * 29) * 3.8;
  }

  const sidewalkScrollPx = busRoadSpeed * ROAD_PX_PER_UNIT * 0.42 * dt;
  for (const act of traffic.streetActivities) {
    act.phase = (act.phase + dt * 3.2) % (Math.PI * 200);
    if (typeof act.y !== 'number') {
      act.y = WORLD_Y.farSidewalkWalk;
    }
    act.x -= sidewalkScrollPx;

    if (act.kind === 'roadside_crosser') {
      // Only cross the road when clearly ahead of the bus (x > BUS_FRONT_X + 26) or behind (x < BUS_REAR_X - 24)
      const clearOfBusBody =
        act.x > BUS_FRONT_X + 26 || act.x < BUS_REAR_X - 24;
      const safeRoadSpeed = state.atStop || state.busSpeed < 0.25;
      if (act.crossingState === 'waiting_curb') {
        act.x += act.walkDir * act.walkSpeed * 0.55 * dt;
        const inCrossingBand =
          (act.x > 875 && act.x < 948) || (act.x > 16 && act.x < BUS_REAR_X - 24);
        if (clearOfBusBody && safeRoadSpeed && inCrossingBand) {
          act.crossingState = 'crossing_far';
        }
      } else if (act.crossingState === 'crossing_far') {
        act.y = Math.min(WORLD_Y.roadCenterLine, act.y + 34 * dt);
        if (act.y >= WORLD_Y.roadCenterLine - 1) {
          act.crossingState = 'crossing_near';
        }
      } else if (act.crossingState === 'crossing_near') {
        act.y = Math.min(WORLD_Y.laneSameOuter + 14, act.y + 38 * dt);
        if (act.y >= WORLD_Y.laneSameOuter + 12) {
          act.crossingState = 'crossed';
        }
      } else {
        act.x += act.walkDir * act.walkSpeed * dt;
      }
    } else if (act.walkSpeed > 0) {
      act.x += act.walkDir * act.walkSpeed * dt;
    }
  }
  traffic.streetActivities = traffic.streetActivities.filter(
    (act) => act.x >= -180 && act.x <= 1180
  );
}
