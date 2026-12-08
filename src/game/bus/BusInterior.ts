import {
  BUS_TIERS,
  DOOR_POS,
  DRIVER_POS,
  FULL_BUS_SLOTS,
  KHALASI_POS,
  getActiveSlots,
} from '../data/routes';
import type { BusSlot, Passenger, SeatZoneType } from '../types';

export interface Point2D {
  x: number;
  y: number;
}

export interface AisleBounds {
  minX: number;
  maxX: number;
  floorY: number;
  interactReach: number;
}

export interface CabinDimensions {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export interface DoorwayZone {
  minX: number;
  maxX: number;
  thresholdX: number;
  interiorY: number;
  exteriorY: number;
  exitThresholdY: number;
  entranceStandX: number;
  proximityMinX: number;
  minDoorOpenRatio: number;
}

export interface AisleObstacle {
  id: string;
  x: number;
  radius: number;
}

export interface AisleMovementResult {
  x: number;
  clampedToBoundary: boolean;
  boundaryHit: 'rear_wall' | 'door_bulkhead' | null;
  blockedBy: AisleObstacle | null;
}

export interface PassengerApproachPlan {
  targetX: number;
  facing: -1 | 1;
  reachable: boolean;
  blockedBy: AisleObstacle | null;
  distanceFromPassenger: number;
}

export const AISLE_MIN_X = 134;
export const AISLE_MAX_X = KHALASI_POS.x; // 656 (sliding doorway entrance)
export const INTERACT_REACH = 58;
export const APPROACH_STANDOFF = 24;
export const KHALASI_BODY_RADIUS = 14;
export const STANDING_OBSTACLE_RADIUS = 18;
export const DOORWAY_PROXIMITY_MIN_X = 622;

export const CABIN_DIMENSIONS: CabinDimensions = {
  left: 96,
  right: 844,
  top: 152,
  bottom: 396,
  width: 748,
  height: 244,
};

export const DOORWAY_ZONE: DoorwayZone = {
  minX: 648,
  maxX: 734,
  thresholdX: DOOR_POS.x, // 682
  interiorY: KHALASI_POS.y, // 376
  exteriorY: 444,
  exitThresholdY: 416,
  entranceStandX: AISLE_MAX_X, // 656
  proximityMinX: DOORWAY_PROXIMITY_MIN_X, // 622
  minDoorOpenRatio: 0.45,
};

/**
 * Extracts physical aisle obstacles from onboard passengers.
 * Seated passengers occupy bench rows (never blocking aisle traversal);
 * standing riders in the aisle occupy physical standing footprints.
 */
export function collectAisleObstacles(
  passengers: readonly Passenger[],
  ignorePassengerId?: string | null
): AisleObstacle[] {
  const obstacles: AisleObstacle[] = [];
  for (const p of passengers) {
    if (p.id === ignorePassengerId) continue;
    if (p.state === 'standing') {
      obstacles.push({
        id: p.id,
        x: p.x,
        radius: STANDING_OBSTACLE_RADIUS,
      });
    }
  }
  return obstacles;
}

/**
 * Spatial model of the Kathmandu microbus interior.
 * Reuses the existing FULL_BUS_SLOTS geometry so coordinates stay 100% aligned
 * with MicrobusRenderer and current bus tiers.
 */
export class BusInterior {
  private busTierIndex: number;

  constructor(busTierIndex = 0) {
    this.busTierIndex = this.clampTier(busTierIndex);
  }

  private clampTier(index: number): number {
    return Math.max(0, Math.min(BUS_TIERS.length - 1, Math.floor(index)));
  }

  public getBusTierIndex(): number {
    return this.busTierIndex;
  }

  public setBusTierIndex(tierIndex: number): void {
    this.busTierIndex = this.clampTier(tierIndex);
  }

  public getCabinDimensions(): CabinDimensions {
    return { ...CABIN_DIMENSIONS };
  }

  public getAisleBounds(): AisleBounds {
    return {
      minX: AISLE_MIN_X,
      maxX: AISLE_MAX_X,
      floorY: KHALASI_POS.y,
      interactReach: INTERACT_REACH,
    };
  }

  public getDoorwayZone(): DoorwayZone {
    return { ...DOORWAY_ZONE };
  }

  public clampAisleX(x: number): number {
    if (!Number.isFinite(x)) return AISLE_MAX_X;
    return Math.max(AISLE_MIN_X, Math.min(AISLE_MAX_X, x));
  }

  public isValidAisleX(x: number): boolean {
    return Number.isFinite(x) && x >= AISLE_MIN_X && x <= AISLE_MAX_X;
  }

  public isInsideCabin(x: number, y: number): boolean {
    return (
      x >= CABIN_DIMENSIONS.left &&
      x <= CABIN_DIMENSIONS.right &&
      y >= CABIN_DIMENSIONS.top &&
      y <= CABIN_DIMENSIONS.bottom
    );
  }

  public isNearDoorway(khalasiX: number): boolean {
    return khalasiX >= DOORWAY_ZONE.proximityMinX && khalasiX <= AISLE_MAX_X;
  }

  public isDoorwayPassable(atStop: boolean, doorOpen: number): boolean {
    return atStop && doorOpen >= DOORWAY_ZONE.minDoorOpenRatio;
  }

  public isWithinDoorwayOpening(x: number): boolean {
    return x >= DOORWAY_ZONE.minX && x <= DOORWAY_ZONE.maxX;
  }

  public getDoorPosition(): Point2D {
    return { ...DOOR_POS };
  }

  public getDriverPosition(): Point2D {
    return { ...DRIVER_POS };
  }

  public getKhalasiSpawnPosition(): Point2D {
    return { ...KHALASI_POS };
  }

  /** All slots (seats + standing) across the maximum bus configuration. */
  public getAllSlots(): readonly BusSlot[] {
    return FULL_BUS_SLOTS;
  }

  /** Active slots unlocked for the current microbus tier. */
  public getActiveSlots(): BusSlot[] {
    return getActiveSlots(this.busTierIndex);
  }

  /** Active seated slots only (excludes standing grab-rail spots). */
  public getSeats(): BusSlot[] {
    return this.getActiveSlots().filter((s) => s.zone !== 'standing');
  }

  /** Active standing grab-rail positions only. */
  public getStandingPositions(): BusSlot[] {
    return this.getActiveSlots().filter((s) => s.zone === 'standing');
  }

  /** Active slots matching a specific passenger category / seat zone. */
  public getSlotsByZone(zone: SeatZoneType): BusSlot[] {
    return this.getActiveSlots().filter((s) => s.zone === zone);
  }

  public getSlotById(slotId: string): BusSlot | undefined {
    return this.getActiveSlots().find((s) => s.id === slotId);
  }

  /**
   * Returns the aisle X position where the khalasi stands to interact with
   * a passenger occupying the given slot.
   */
  public getInteractionPositionForSlot(slotId: string): Point2D | null {
    const slot = this.getSlotById(slotId);
    if (!slot) return null;
    return {
      x: this.clampAisleX(slot.x),
      y: KHALASI_POS.y,
    };
  }

  public isWithinInteractReach(khalasiX: number, targetX: number): boolean {
    return Math.abs(targetX - khalasiX) <= INTERACT_REACH;
  }

  /**
   * Resolves 1D aisle movement from `fromX` toward `desiredX` while enforcing
   * physical cabin walls and standing-passenger collision footprints.
   */
  public resolveAisleMovement(
    fromX: number,
    desiredX: number,
    obstacles: readonly AisleObstacle[] = []
  ): AisleMovementResult {
    const startX = this.clampAisleX(fromX);
    let boundaryHit: AisleMovementResult['boundaryHit'] = null;
    if (desiredX < AISLE_MIN_X) boundaryHit = 'rear_wall';
    else if (desiredX > AISLE_MAX_X) boundaryHit = 'door_bulkhead';

    let targetX = this.clampAisleX(desiredX);
    const clampedToBoundary = boundaryHit !== null;

    if (Math.abs(targetX - startX) < 1e-4) {
      return { x: startX, clampedToBoundary, boundaryHit, blockedBy: null };
    }

    const movingRight = targetX > startX;
    let blockedBy: AisleObstacle | null = null;

    for (const obs of obstacles) {
      const clearance = obs.radius + KHALASI_BODY_RADIUS;
      const stopLeft = obs.x - clearance;
      const stopRight = obs.x + clearance;

      if (movingRight) {
        // Obstacle lies ahead to the right (or already overlapping ahead)
        if (obs.x > startX && targetX > stopLeft) {
          const candidate = this.clampAisleX(Math.max(startX, stopLeft));
          if (candidate < targetX) {
            targetX = candidate;
            blockedBy = obs;
          }
        }
      } else {
        // Obstacle lies ahead to the left
        if (obs.x < startX && targetX < stopRight) {
          const candidate = this.clampAisleX(Math.min(startX, stopRight));
          if (candidate > targetX) {
            targetX = candidate;
            blockedBy = obs;
          }
        }
      }
    }

    return {
      x: targetX,
      clampedToBoundary: clampedToBoundary && !blockedBy,
      boundaryHit: blockedBy ? null : boundaryHit,
      blockedBy,
    };
  }

  /**
   * Computes a natural, collision-free stand-off approach position along the
   * walkable aisle for interacting with a passenger at `passengerX`.
   */
  public planPassengerApproach(
    khalasiX: number,
    passengerX: number,
    obstacles: readonly AisleObstacle[] = []
  ): PassengerApproachPlan {
    const startX = this.clampAisleX(khalasiX);
    // Prefer approaching from the side the Khalasi is already on so we stop naturally beside the passenger
    const preferredDir: -1 | 1 = startX >= passengerX ? 1 : -1;
    const candidates = [
      this.clampAisleX(passengerX + preferredDir * APPROACH_STANDOFF),
      this.clampAisleX(passengerX - preferredDir * APPROACH_STANDOFF),
      this.clampAisleX(passengerX),
    ];

    let bestPlan: PassengerApproachPlan | null = null;

    for (const desired of candidates) {
      const resolved = this.resolveAisleMovement(startX, desired, obstacles);
      // Verify the resolved standing position does not overlap any obstacle footprint
      const overlapsObstacle = obstacles.some(
        (obs) => Math.abs(resolved.x - obs.x) < obs.radius + KHALASI_BODY_RADIUS - 1
      );
      if (overlapsObstacle) continue;

      const dist = Math.abs(passengerX - resolved.x);
      const reachable = dist <= INTERACT_REACH && this.hasClearInteractionLine(resolved.x, passengerX, obstacles);
      const facing: -1 | 1 = passengerX >= resolved.x ? 1 : -1;

      const plan: PassengerApproachPlan = {
        targetX: resolved.x,
        facing,
        reachable,
        blockedBy: resolved.blockedBy,
        distanceFromPassenger: dist,
      };

      if (reachable) {
        return plan;
      }

      if (!bestPlan || plan.distanceFromPassenger < bestPlan.distanceFromPassenger) {
        bestPlan = plan;
      }
    }

    if (bestPlan) return bestPlan;

    // Fallback: move as close as possible along the unobstructed aisle
    const fallback = this.resolveAisleMovement(startX, passengerX, obstacles);
    const dist = Math.abs(passengerX - fallback.x);
    return {
      targetX: fallback.x,
      facing: passengerX >= fallback.x ? 1 : -1,
      reachable: dist <= INTERACT_REACH && this.hasClearInteractionLine(fallback.x, passengerX, obstacles),
      blockedBy: fallback.blockedBy,
      distanceFromPassenger: dist,
    };
  }

  /**
   * Checks that no solid standing obstacle stands directly between the Khalasi
   * and the target passenger when interacting at close range.
   */
  public hasClearInteractionLine(
    khalasiX: number,
    targetX: number,
    obstacles: readonly AisleObstacle[] = []
  ): boolean {
    const minX = Math.min(khalasiX, targetX);
    const maxX = Math.max(khalasiX, targetX);
    for (const obs of obstacles) {
      if (obs.x > minX + 6 && obs.x < maxX - 6) {
        return false;
      }
    }
    return true;
  }

  public canInteractWithTarget(
    khalasiX: number,
    targetX: number,
    obstacles: readonly AisleObstacle[] = []
  ): boolean {
    return (
      this.isWithinInteractReach(khalasiX, targetX) &&
      this.hasClearInteractionLine(khalasiX, targetX, obstacles)
    );
  }

  public getCapacitySummary(occupiedSlotIds: Iterable<string>): {
    seated: number;
    seatedMax: number;
    standing: number;
    standingMax: number;
    total: number;
    max: number;
  } {
    const active = this.getActiveSlots();
    const slotMap = new Map(active.map((s) => [s.id, s]));
    let seated = 0;
    let standing = 0;
    for (const id of occupiedSlotIds) {
      const slot = slotMap.get(id);
      if (!slot) continue;
      if (slot.zone === 'standing') standing += 1;
      else seated += 1;
    }
    const seatedMax = active.filter((s) => s.zone !== 'standing').length;
    const standingMax = active.filter((s) => s.zone === 'standing').length;
    return {
      seated,
      seatedMax,
      standing,
      standingMax,
      total: seated + standing,
      max: active.length,
    };
  }
}
