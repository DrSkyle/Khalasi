import type { TrafficLane, TrafficVehicleType } from '../types';

/**
 * Single authoritative world-coordinate model for KHALASI (960x540 logical stage).
 * Every road surface, traffic lane, bus chassis/wheel, sidewalk, bus-stop apron,
 * pedestrian path, and doorway transition derives its Y depth, scale, and Z-layer
 * from this module so exterior and interior never disagree.
 */

export const STAGE_W = 960;
export const STAGE_H = 540;

export const WORLD_Y = {
  /** Building bases & shopfronts along the far roadside */
  buildingBase: 374,
  /** Far sidewalk top edge (behind the far traffic lane) */
  farSidewalkTop: 364,
  /** Far sidewalk walking line (passersby, vendors, dogs visible through windows) */
  farSidewalkWalk: 378,
  /** Far curb separating far sidewalk from asphalt */
  farCurb: 392,
  /** Asphalt road top edge */
  roadTop: 396,
  /** Opposite-direction lane baseline (far side of road, behind the bus) */
  laneOpposite: 416,
  /** Center dashed divider separating opposite and same-direction traffic */
  roadCenterLine: 432,
  /** Bus lane baseline (player microbus rear/front tires rest squarely here) */
  laneSameBus: 454,
  /** Bus-stop roadside apron / boarding step ground level */
  boardingApron: 448,
  /** Waiting shelter & commuter queue ground level (roadside bus-stop curb, clear of bus wheels) */
  waitingArea: 398,
  /** Near-side outer passing lane (foreground road lane, clearly in front of bus wheels) */
  laneSameOuter: 516,
  /** Asphalt bottom edge */
  roadBottom: 540,
} as const;

export const BUS_FOOTPRINT = {
  rearX: 82,
  frontX: 862,
  bodyTopY: 132,
  bodyBottomY: 412,
  rearWheelX: 220,
  frontWheelX: 752,
  wheelCenterY: 420,
  wheelRadius: 34, // Bottom of wheel = 420 + 34 = 454 === WORLD_Y.laneSameBus!
  doorMinX: 648,
  doorMaxX: 734,
  doorThresholdX: 682,
  cabinFloorY: 376,
  stepMidY: 414,
} as const;

export const WAITING_ZONE = {
  /** Recognizable roadside waiting shelter & stop bay X range (beside shelter, clear of bus wheels) */
  minX: 846,
  maxX: 936,
  preferredWaitX: 882,
  shelterX: 882,
  signPostX: 920,
  /** Curbside sidewalk Y for waiting commuters before approaching the bus */
  sidewalkY: WORLD_Y.farSidewalkWalk,
  /** Boarding apron Y right outside the microbus entrance */
  apronY: WORLD_Y.boardingApron,
} as const;

export type RenderDepthLayer = 'behind_bus' | 'bus_lane' | 'in_front_of_bus';

export interface LaneGeometry {
  lane: TrafficLane;
  baselineY: number;
  scale: number;
  depthLayer: RenderDepthLayer;
  direction: -1 | 1;
  /** Maximum vehicle roof height above baseline so it never obstructs cabin interior */
  maxRoofHeightPx: number;
}

export const LANE_GEOMETRY: Record<TrafficLane, LaneGeometry> = {
  opposite: {
    lane: 'opposite',
    baselineY: WORLD_Y.laneOpposite,
    scale: 0.84,
    depthLayer: 'behind_bus',
    direction: -1,
    maxRoofHeightPx: 54,
  },
  same_bus: {
    lane: 'same_bus',
    baselineY: WORLD_Y.laneSameBus,
    scale: 0.96,
    depthLayer: 'bus_lane',
    direction: 1,
    maxRoofHeightPx: 56,
  },
  same_outer: {
    lane: 'same_outer',
    baselineY: WORLD_Y.laneSameOuter,
    scale: 1.04,
    depthLayer: 'in_front_of_bus',
    direction: 1,
    maxRoofHeightPx: 48,
  },
};

/**
 * Returns the exact render depth layer for a traffic vehicle.
 * - `opposite`: always behind the player bus (far lane).
 * - `same_bus`: same depth plane as player bus (never overlaps BUS_FOOTPRINT.rearX..frontX).
 * - `same_outer`: foreground passing lane (drawn in front of the lower road/wheels,
 *   positioned at y=516 so scooters & cars stay strictly below the cabin windows & bus wheels!).
 */
export function getVehicleRenderLayer(lane: TrafficLane): RenderDepthLayer {
  return LANE_GEOMETRY[lane].depthLayer;
}

/**
 * Checks whether a traffic vehicle type is allowed to overtake in the foreground
 * `same_outer` lane without visually obscuring the cutaway cabin interior.
 * Tall microbuses/delivery trucks stay in `same_bus` or `opposite`; nimble scooters,
 * motorcycles, cars, and taxis overtake cleanly in `same_outer`.
 */
export function isVehicleAllowedInLane(
  type: TrafficVehicleType,
  lane: TrafficLane
): boolean {
  if (lane === 'same_outer') {
    return (
      type === 'motorcycle' ||
      type === 'scooter' ||
      type === 'taxi' ||
      type === 'car'
    );
  }
  return true;
}

/**
 * Returns true if a vehicle at `(x, length)` in `lane` would impossibly overlap
 * the player microbus body or wheels.
 */
export function overlapsPlayerBusFootprint(
  lane: TrafficLane,
  x: number,
  length: number,
  marginPx = 24
): boolean {
  if (lane !== 'same_bus') return false;
  const half = length / 2;
  return (
    x + half > BUS_FOOTPRINT.rearX - marginPx &&
    x - half < BUS_FOOTPRINT.frontX + marginPx
  );
}

/**
 * Computes the continuous Y coordinate for a roadside pedestrian/commuter
 * so they smoothly walk from the roadside waiting area to the boarding apron
 * without ever teleporting vertically across lanes.
 */
export function getCommuterTargetY(
  intent: 'walking_by' | 'waiting_for_route' | 'boarding' | 'refused' | 'exited',
  atStop: boolean
): number {
  if (intent === 'boarding') return WAITING_ZONE.apronY;
  if (intent === 'waiting_for_route' && atStop) return WORLD_Y.waitingArea;
  if (intent === 'exited') return WORLD_Y.farSidewalkWalk + 8;
  return WORLD_Y.farSidewalkWalk;
}

/**
 * Computes the smooth depth layer for a roadside pedestrian based on their continuous Y.
 * Pedestrians walking on the far sidewalk (y < 418) render behind the bus;
 * commuters stepping onto the boarding apron (y >= 418) render in front of the bus sill.
 */
export function getCommuterRenderLayer(y: number): 'far' | 'near' {
  return y >= 418 ? 'near' : 'far';
}
