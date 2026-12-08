import assert from 'node:assert/strict';
import test from 'node:test';
import { DOORWAY_ZONE } from '../bus/BusInterior';
import {
  createInitialState,
  slapRoofAction,
  spawnStreetPedestrian,
  startGame,
  stepSimulation,
} from '../systems/simulation';
import {
  spawnStreetActivity,
  spawnTrafficVehicle,
  stepTrafficSystem,
} from '../systems/trafficSystem';
import {
  BUS_FOOTPRINT,
  LANE_GEOMETRY,
  WAITING_ZONE,
  WORLD_Y,
  getCommuterRenderLayer,
  getCommuterTargetY,
  getVehicleRenderLayer,
  isVehicleAllowedInLane,
  overlapsPlayerBusFootprint,
} from './WorldGeometry';

test('WorldGeometry anchors bus wheels squarely on same_bus road plane', () => {
  const wheelBottomY = BUS_FOOTPRINT.wheelCenterY + BUS_FOOTPRINT.wheelRadius;
  assert.equal(wheelBottomY, WORLD_Y.laneSameBus);
  assert.equal(LANE_GEOMETRY.same_bus.baselineY, WORLD_Y.laneSameBus);
});

test('Foreground same_outer lane keeps scooters and cars strictly below bus wheels and cabin', () => {
  const outer = LANE_GEOMETRY.same_outer;
  assert.equal(getVehicleRenderLayer('same_outer'), 'in_front_of_bus');
  assert.equal(getVehicleRenderLayer('opposite'), 'behind_bus');
  assert.equal(getVehicleRenderLayer('same_bus'), 'bus_lane');

  // Roof of tallest foreground vehicle must stay strictly below bus wheel bottom (454)
  const highestForegroundRoofY = outer.baselineY - outer.maxRoofHeightPx;
  assert.ok(
    highestForegroundRoofY > WORLD_Y.laneSameBus,
    `Expected foreground roof Y (${highestForegroundRoofY}) > bus wheel bottom (${WORLD_Y.laneSameBus})`
  );

  // Low-profile vehicles allowed in same_outer; tall microbuses/delivery trucks restricted
  assert.equal(isVehicleAllowedInLane('scooter', 'same_outer'), true);
  assert.equal(isVehicleAllowedInLane('motorcycle', 'same_outer'), true);
  assert.equal(isVehicleAllowedInLane('taxi', 'same_outer'), true);
  assert.equal(isVehicleAllowedInLane('car', 'same_outer'), true);
  assert.equal(isVehicleAllowedInLane('microbus', 'same_outer'), false);
  assert.equal(isVehicleAllowedInLane('delivery', 'same_outer'), false);
});

test('same_bus traffic cannot spawn overlapping the player bus footprint', () => {
  assert.equal(overlapsPlayerBusFootprint('same_bus', 450, 90), true);
  assert.equal(overlapsPlayerBusFootprint('same_bus', 950, 90), false);
  assert.equal(overlapsPlayerBusFootprint('same_bus', -40, 90), false);
  assert.equal(overlapsPlayerBusFootprint('same_outer', 450, 50), false);

  const state = createInitialState();
  startGame(state, true);
  state.traffic.vehicles = [];
  // Attempting to spawn a delivery van in same_outer should be remapped to a valid lane
  const v = spawnTrafficVehicle(state, {
    type: 'delivery',
    lane: 'same_outer',
    x: 960,
    speed: 0.7,
    force: true,
  });
  assert.ok(v);
  assert.notEqual(v.lane, 'same_outer');
});

test('Roadside commuters smoothly interpolate Y without teleporting and exited riders spawn at doorway apron', () => {
  const state = createInitialState();
  startGame(state, true);
  state.curbCommuters = [];

  const ped = spawnStreetPedestrian(state, {
    archetype: 'office_dai',
    forceIntent: 'waiting_for_route',
    x: WAITING_ZONE.preferredWaitX,
    boardingDelay: 5,
  });
  assert.ok(ped);
  ped.y = WORLD_Y.farSidewalkWalk;
  const startY = ped.y;
  const targetY = getCommuterTargetY('waiting_for_route', true);
  assert.ok(targetY > startY);

  // Step briefly and confirm gradual movement (no single-frame teleport)
  stepSimulation(state, 0.1);
  assert.ok(ped.y > startY && ped.y < targetY, `Expected smooth Y progress, got ${ped.y}`);
  assert.equal(getCommuterRenderLayer(WORLD_Y.farSidewalkWalk), 'far');
  assert.equal(getCommuterRenderLayer(WAITING_ZONE.apronY), 'near');

  // Exiting passenger spawns a departing 'exited' commuter at doorway apron
  const rider = state.passengers[0];
  assert.ok(rider);
  rider.stopsRemaining = 1;
  rider.midRouteStopProgress = null;
  rider.farePaid = true;
  slapRoofAction(state);
  state.busSpeed = 1;
  state.segmentProgress = 0.995;
  for (let i = 0; i < 160; i++) {
    stepSimulation(state, 0.05);
    if (state.curbCommuters.some((c) => c.intent === 'exited')) break;
  }
  const exited = state.curbCommuters.find((c) => c.intent === 'exited');
  assert.ok(exited, 'Expected exiting passenger to spawn a departing roadside pedestrian');
  assert.ok(
    Math.abs(exited.x - DOORWAY_ZONE.thresholdX) < 120,
    'Departing pedestrian should originate from the doorway apron'
  );
});

test('Roadside crossing pedestrian traverses road vertically when clear', () => {
  const state = createInitialState();
  startGame(state, true);
  state.traffic.vehicles = [];
  state.traffic.streetActivities = [];
  const crosser = spawnStreetActivity(state, {
    kind: 'roadside_crosser',
    x: 40,
    variant: 0,
    force: true,
  });
  assert.ok(crosser);
  const initialY = crosser.y ?? WORLD_Y.farSidewalkWalk;
  for (let i = 0; i < 60; i++) {
    stepTrafficSystem(state, 0.05);
  }
  assert.ok((crosser.y ?? initialY) > initialY, 'Crossing pedestrian should visibly traverse the road');
});
