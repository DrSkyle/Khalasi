import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AISLE_MAX_X,
  AISLE_MIN_X,
  APPROACH_STANDOFF,
  BusInterior,
  DOORWAY_ZONE,
  INTERACT_REACH,
  KHALASI_BODY_RADIUS,
  STANDING_OBSTACLE_RADIUS,
} from './BusInterior';
import { DRIVER_POS } from '../data/routes';
import {
  arriveAtNextStop,
  boardPassenger,
  callOutToStreet,
  createInitialState,
  getNearestReachablePassenger,
  interactNearestPassenger,
  moveKhalasiByInput,
  slapRoofAction,
  startGame,
  stepSimulation,
  walkKhalasiToX,
  walkToPassenger,
} from '../systems/simulation';

test('Aisle boundary enforcement: Khalasi stays inside walkable aisle, stops at rear wall and driver bulkhead, and never walks in place', () => {
  const s = createInitialState();
  startGame(s, true);

  // Attempt to walk right past the entrance into driver cabin / exterior
  for (let i = 0; i < 25; i++) moveKhalasiByInput(s, 1, 0.05);
  assert.equal(s.khalasiX, AISLE_MAX_X, 'Must stop at doorway bulkhead');
  assert.ok(s.khalasiX < DRIVER_POS.x - 100, 'Must never enter driver cabin');
  assert.equal(s.khalasiMoving, false, 'Must stop walking animation when pushing into boundary');

  // Walk all the way to the rear bulkhead
  for (let i = 0; i < 80; i++) moveKhalasiByInput(s, -1, 0.05);
  assert.equal(s.khalasiX, AISLE_MIN_X, 'Must stop cleanly at rear wall boundary');
  assert.equal(s.khalasiFacing, -1);
  assert.equal(s.khalasiMoving, false, 'Must stop walking animation at rear wall');

  // Walk back to entrance -> triggers subtle reached_doorway feedback on arrival
  walkKhalasiToX(s, 9999);
  assert.equal(s.khalasiTargetX, AISLE_MAX_X, 'Invalid exterior destination clamps to AISLE_MAX_X');
  let sawDoorwayFeedback = false;
  for (let i = 0; i < 70; i++) {
    stepSimulation(s, 0.05);
    if (s.spatialFeedback?.kind === 'reached_doorway') sawDoorwayFeedback = true;
    if (s.khalasiTargetX === null) break;
  }
  assert.equal(s.khalasiX, AISLE_MAX_X);
  assert.equal(s.khalasiMoving, false);
  assert.equal(sawDoorwayFeedback, true);
});

test('Valid and invalid movement destinations: interior geometry validates coordinates and clamps non-finite/out-of-bounds targets', () => {
  const interior = new BusInterior(0);

  assert.equal(interior.isValidAisleX(AISLE_MIN_X), true);
  assert.equal(interior.isValidAisleX(400), true);
  assert.equal(interior.isValidAisleX(AISLE_MAX_X), true);
  assert.equal(interior.isValidAisleX(AISLE_MIN_X - 1), false);
  assert.equal(interior.isValidAisleX(AISLE_MAX_X + 1), false);
  assert.equal(interior.isValidAisleX(Number.NaN), false);
  assert.equal(interior.isValidAisleX(Number.POSITIVE_INFINITY), false);

  const rearRes = interior.resolveAisleMovement(300, -50);
  assert.equal(rearRes.x, AISLE_MIN_X);
  assert.equal(rearRes.clampedToBoundary, true);
  assert.equal(rearRes.boundaryHit, 'rear_wall');

  const frontRes = interior.resolveAisleMovement(500, 900);
  assert.equal(frontRes.x, AISLE_MAX_X);
  assert.equal(frontRes.clampedToBoundary, true);
  assert.equal(frontRes.boundaryHit, 'door_bulkhead');

  // Inside cabin checks exclude exterior road/sky
  assert.equal(interior.isInsideCabin(400, 320), true);
  assert.equal(interior.isInsideCabin(40, 320), false);
  assert.equal(interior.isInsideCabin(400, 460), false);
});

test('Passenger approach positioning: stops at a natural stand-off distance, faces the passenger, and never triggers from across the bus', () => {
  const s = createInitialState();
  startGame(s, true);

  const monk = s.passengers.find((p) => p.archetype === 'lama_monk')!;
  monk.x = 396;
  monk.targetX = 396;
  s.khalasiX = AISLE_MAX_X;

  // Click monk from doorway -> initiates walk, does NOT open interaction remotely
  walkToPassenger(s, monk.id);
  assert.equal(s.selectedPassengerId, null);
  assert.equal(s.pendingInteractPassengerId, monk.id);
  assert.equal(s.khalasiTargetX, monk.x + APPROACH_STANDOFF);
  assert.equal(s.khalasiFacing, -1);

  // Mid-walk: pressing E must not fire early while auto-walking
  stepSimulation(s, 0.05);
  assert.equal(interactNearestPassenger(s), false);
  assert.equal(s.selectedPassengerId, null);

  // Finish walking smoothly to natural stand-off position
  for (let i = 0; i < 60; i++) {
    stepSimulation(s, 0.05);
    if (s.khalasiTargetX === null) break;
  }
  assert.equal(s.khalasiMoving, false);
  assert.equal(s.khalasiX, monk.x + APPROACH_STANDOFF, 'Stops naturally beside passenger, not on top of them');
  assert.equal(s.khalasiFacing, -1, 'Faces the passenger on the left');
  assert.equal(s.selectedPassengerId, monk.id);
  assert.equal(s.spatialFeedback?.kind, 'reached_passenger');
});

test('Interaction reach limits: E interacts only within reach, gives too_far feedback out of reach, avoids spam, and closes when walking away', () => {
  const s = createInitialState();
  startGame(s, true);

  // Place all passengers far toward the rear while Khalasi stands at doorway
  for (const p of s.passengers) {
    p.x = 180;
    p.targetX = 180;
  }
  s.khalasiX = AISLE_MAX_X;

  assert.equal(getNearestReachablePassenger(s), null);
  assert.equal(interactNearestPassenger(s), false);
  assert.equal(s.selectedPassengerId, null);
  assert.equal(s.spatialFeedback?.kind, 'too_far', 'Communicates too-far feedback when no rider is in reach');
  assert.equal(s.khalasiFacing, -1, 'Turns toward nearest passenger when attempting interaction');

  // Move right next to the first passenger -> now reachable
  const first = s.passengers[0];
  s.khalasiX = first.x + INTERACT_REACH - 10;
  assert.equal(getNearestReachablePassenger(s)?.id, first.id);
  assert.equal(interactNearestPassenger(s), true);
  assert.equal(s.selectedPassengerId, first.id);

  // Pressing E again while already open does not spam-retrigger
  assert.equal(interactNearestPassenger(s), false);

  // Walking out of reach auto-closes the open passenger card
  for (let i = 0; i < 15; i++) moveKhalasiByInput(s, 1, 0.05);
  assert.ok(Math.abs(s.khalasiX - first.x) > INTERACT_REACH + 6);
  assert.equal(s.selectedPassengerId, null);
});

test('Doorway entry and exit boundaries: boarding requires open doorway and follows aisle path; exiting leaves through doorway without crossing front nose wall', () => {
  const s = createInitialState();
  startGame(s, true);

  const waiting = s.curbCommuters.find((c) => c.intent === 'waiting_for_route')!;
  const callRes = callOutToStreet(s, waiting.id);
  assert.equal(callRes.called, true);

  // If door is physically closed (doorOpen = 0), commuter waits outside threshold instead of phasing through wall
  s.doorOpen = 0;
  waiting.x = DOORWAY_ZONE.thresholdX;
  const paxBefore = s.passengers.length;
  stepSimulation(s, 0.05);
  assert.equal(s.passengers.length, paxBefore, 'Cannot phase through closed sliding door');

  // Open door -> boards through the open doorway opening onto the aisle floor
  s.doorOpen = 1;
  stepSimulation(s, 0.05);
  assert.equal(s.passengers.length, paxBefore + 1);
  const boarded = s.passengers[s.passengers.length - 1];
  assert.ok(
    boarded.x >= DOORWAY_ZONE.minX && boarded.x <= DOORWAY_ZONE.thresholdX,
    `Boarded passenger starts inside open doorway opening (got x=${boarded.x})`
  );
  assert.equal(boarded.y, DOORWAY_ZONE.interiorY);

  // Mid-walk boarding stays on aisle floor Y until aligned with seat X (never cutting diagonally through benches)
  for (let i = 0; i < 10; i++) stepSimulation(s, 0.05);
  if (Math.abs(boarded.x - boarded.targetX) > 6) {
    assert.equal(boarded.y, DOORWAY_ZONE.interiorY, 'Boarding rider walks horizontally along aisle floor');
  }

  // Finish seating, then trigger exit at next stop and verify exiting stays inside doorway opening (never front nose x >= 738)
  for (let i = 0; i < 140; i++) stepSimulation(s, 0.05);
  boarded.stopsRemaining = 1;
  boarded.farePaid = true;
  slapRoofAction(s);
  arriveAtNextStop(s);

  assert.equal(boarded.state, 'exiting');
  assert.equal(boarded.targetX, DOORWAY_ZONE.thresholdX);
  assert.equal(boarded.targetY, DOORWAY_ZONE.exitThresholdY);

  let maxSeenX = boarded.x;
  for (let i = 0; i < 140; i++) {
    stepSimulation(s, 0.05);
    const stillHere = s.passengers.find((p) => p.id === boarded.id);
    if (!stillHere) break;
    maxSeenX = Math.max(maxSeenX, stillHere.x);
  }
  assert.ok(
    maxSeenX <= DOORWAY_ZONE.maxX,
    `Exiting rider must leave through open doorway (<= ${DOORWAY_ZONE.maxX}), never hit front bulkhead (saw ${maxSeenX})`
  );
  assert.equal(
    s.passengers.some((p) => p.id === boarded.id),
    false,
    'Exiting passenger cleanly leaves the bus after stepping down through doorway'
  );
});

test('Collision and obstruction handling: standing passenger blocks aisle traversal, stops Khalasi at nearest valid spot, and communicates unavailable interaction', () => {
  const s = createInitialState();
  startGame(s, true);
  s.passengers = [];

  // Seated passenger at rear (x=180) and a standing passenger blocking the middle aisle (x=432)
  const rearSeated = boardPassenger(s, { archetype: 'lama_monk', forceFareReady: true })!;
  rearSeated.slotId = 's_buda_2';
  rearSeated.x = 180;
  rearSeated.targetX = 180;
  rearSeated.y = 326;
  rearSeated.targetY = 326;
  rearSeated.state = 'seated';

  const blocker = boardPassenger(s, { archetype: 'office_dai' })!;
  blocker.slotId = 'st_4';
  blocker.x = 432;
  blocker.targetX = 432;
  blocker.y = 386;
  blocker.targetY = 386;
  blocker.state = 'standing';

  const expectedStopX = blocker.x + STANDING_OBSTACLE_RADIUS + KHALASI_BODY_RADIUS;

  // 1. Keyboard movement from doorway toward rear must stop cleanly in front of standing passenger
  s.khalasiX = AISLE_MAX_X;
  for (let i = 0; i < 40; i++) moveKhalasiByInput(s, -1, 0.05);
  assert.ok(
    Math.abs(s.khalasiX - expectedStopX) <= 1,
    `Expected keyboard movement to stop at ${expectedStopX}, got ${s.khalasiX}`
  );
  assert.equal(s.khalasiMoving, false);
  assert.equal(s.spatialFeedback?.kind, 'blocked');

  // 2. Clicking unreachable seated passenger behind the standing blocker walks to nearest valid spot, does NOT open card, and reports blocked
  s.khalasiX = AISLE_MAX_X;
  s.spatialFeedback = null;
  walkToPassenger(s, rearSeated.id);
  assert.equal(s.pendingInteractPassengerId, null, 'Unreachable passenger must not queue interaction');
  assert.equal(s.pendingBlockedPassengerId, rearSeated.id);

  let sawBlockedFeedback = false;
  for (let i = 0; i < 50; i++) {
    stepSimulation(s, 0.05);
    const feedback = s.spatialFeedback as { kind: string } | null;
    if (feedback && feedback.kind === 'blocked') {
      sawBlockedFeedback = true;
    }
    if (s.khalasiTargetX === null) break;
  }
  assert.ok(Math.abs(s.khalasiX - expectedStopX) <= 1);
  assert.equal(s.selectedPassengerId, null, 'Must never open interaction card for blocked passenger');
  assert.equal(sawBlockedFeedback, true);
  assert.ok(s.khalasiSpeech && s.khalasiSpeech.length > 0, 'Communicates obstruction to player');

  // 3. Standing blocker themselves IS reachable and interactable
  walkToPassenger(s, blocker.id);
  for (let i = 0; i < 20; i++) {
    stepSimulation(s, 0.05);
    if (s.khalasiTargetX === null) break;
  }
  assert.equal(s.selectedPassengerId, blocker.id);
});
