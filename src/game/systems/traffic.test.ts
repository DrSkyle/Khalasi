import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState,
  slapRoofAction,
  spawnStreetPedestrian,
  startGame,
  stepSimulation,
  boardPassenger,
} from './simulation';
import {
  BUS_FRONT_X,
  BUS_REAR_X,
  MAX_STREET_ACTIVITIES,
  MAX_TRAFFIC_VEHICLES,
  TRAFFIC_BOUNDS,
  setTrafficCongestion,
  spawnStreetActivity,
  spawnTrafficVehicle,
} from './trafficSystem';
import type { TrafficVehicleType } from '../types';

test('M3B-1: Deterministic traffic spawning supports all 6 Kathmandu vehicle types and enforces entity cap', () => {
  const s = createInitialState();
  startGame(s, true);
  s.traffic.vehicles = [];

  const allTypes: TrafficVehicleType[] = [
    'motorcycle',
    'scooter',
    'taxi',
    'microbus',
    'car',
    'delivery',
  ];

  allTypes.forEach((type, idx) => {
    const lane =
      idx % 3 === 0 ? 'opposite' : idx % 3 === 1 ? 'same_outer' : 'same_bus';
    const x = lane === 'same_bus' ? 980 + idx * 140 : 120 + idx * 150;
    const spawned = spawnTrafficVehicle(s, { type, lane, x });
    assert.ok(spawned, `Expected ${type} to spawn`);
    assert.equal(spawned!.type, type);
    assert.equal(spawned!.lane, lane);
  });

  // Attempt to spawn well beyond MAX_TRAFFIC_VEHICLES -> must cap cleanly
  for (let i = 0; i < 20; i++) {
    spawnTrafficVehicle(s, {
      type: 'scooter',
      lane: 'opposite',
      x: 1100 + i * 110,
    });
  }
  assert.ok(
    s.traffic.vehicles.length <= MAX_TRAFFIC_VEHICLES,
    `Expected <= ${MAX_TRAFFIC_VEHICLES} vehicles, got ${s.traffic.vehicles.length}`
  );
});

test('M3B-2: Relative movement & overtaking (faster motorcycle overtakes, opposite taxi passes left, slower lead stays ahead)', () => {
  const s = createInitialState();
  startGame(s, true);
  s.curbCommuters = [];
  s.traffic.vehicles = [];
  setTrafficCongestion(s, 'light', { holdSeconds: 40, ensureLeadVehicle: false });

  // Depart and reach steady cruising speed
  slapRoofAction(s);
  for (let i = 0; i < 80; i++) stepSimulation(s, 0.05);
  assert.equal(s.driver.state, 'CRUISING');

  const moto = spawnTrafficVehicle(s, {
    type: 'motorcycle',
    lane: 'same_outer',
    x: 140,
    speed: 1.5,
    force: true,
  })!;
  const taxi = spawnTrafficVehicle(s, {
    type: 'taxi',
    lane: 'opposite',
    x: 860,
    speed: 0.92,
    force: true,
  })!;
  const slowDelivery = spawnTrafficVehicle(s, {
    type: 'delivery',
    lane: 'same_bus',
    x: 1020,
    speed: 0.62,
    force: true,
  })!;

  const motoStartX = moto.x;
  const taxiStartX = taxi.x;
  const motoWheelStart = moto.wheelPhase;

  for (let i = 0; i < 30; i++) stepSimulation(s, 0.05);

  assert.ok(
    moto.x > motoStartX + 40,
    `Faster motorcycle should overtake rightward (${motoStartX} -> ${moto.x})`
  );
  assert.equal(moto.state, 'overtaking');
  assert.ok(moto.wheelPhase > motoWheelStart, 'Wheels must rotate while moving');
  assert.ok(
    taxi.x < taxiStartX - 180,
    `Opposite-direction taxi should pass leftward (${taxiStartX} -> ${taxi.x})`
  );
  assert.ok(
    slowDelivery.x >= BUS_FRONT_X + slowDelivery.length / 2 + TRAFFIC_BOUNDS.minBusGapPx - 0.1,
    `Slower delivery vehicle must remain ahead of bus nose without overlap (x=${slowDelivery.x})`
  );
});

test('M3B-3: Lane separation and vehicle spacing prevent visible overlap and trigger braking lights', () => {
  const s = createInitialState();
  startGame(s, true);
  s.curbCommuters = [];
  s.traffic.vehicles = [];
  setTrafficCongestion(s, 'light', { holdSeconds: 40, ensureLeadVehicle: false });

  // Two vehicles in the same_outer lane: fast motorcycle closing behind slow scooter
  const lead = spawnTrafficVehicle(s, {
    type: 'scooter',
    lane: 'same_outer',
    x: 420,
    speed: 0.45,
    force: true,
  })!;
  const follower = spawnTrafficVehicle(s, {
    type: 'motorcycle',
    lane: 'same_outer',
    x: 310,
    speed: 1.4,
    force: true,
  })!;

  // Also test a vehicle behind our stopped microbus in same_bus lane
  const behindBus = spawnTrafficVehicle(s, {
    type: 'car',
    lane: 'same_bus',
    x: -20,
    speed: 0.9,
    force: true,
  })!;

  let followerBraked = false;
  for (let i = 0; i < 50; i++) {
    stepSimulation(s, 0.05);
    if (follower.braking) followerBraked = true;

    const minCenterDist =
      (lead.length + follower.length) / 2 + TRAFFIC_BOUNDS.minGapPx - 0.5;
    assert.ok(
      lead.x - follower.x >= minCenterDist,
      `Vehicles in same_outer overlapped: lead=${lead.x}, follower=${follower.x}`
    );
    assert.ok(
      behindBus.x + behindBus.length / 2 <=
        BUS_REAR_X - TRAFFIC_BOUNDS.minBusGapPx + 0.5,
      `Trailing same_bus car clipped rear of player bus: x=${behindBus.x}`
    );
  }
  assert.ok(followerBraked, 'Follower must brake when blocked by slower lead vehicle');
});

test('M3B-4: Traffic congestion transitions cleanly and temporary blockages always clear', () => {
  const s = createInitialState();
  startGame(s, true);
  s.curbCommuters = [];
  slapRoofAction(s);
  for (let i = 0; i < 65; i++) stepSimulation(s, 0.05);

  // Trigger temporary blockage (3.0s hold)
  setTrafficCongestion(s, 'blocked', { holdSeconds: 3.0 });
  assert.equal(s.traffic.congestion, 'blocked');
  assert.ok(s.traffic.blockageRemaining > 0);

  // Step through blockage duration -> must clear back to moderate (never trap player!)
  for (let i = 0; i < 80; i++) {
    stepSimulation(s, 0.05);
  }
  assert.notEqual(
    s.traffic.congestion,
    'blocked',
    'Temporary traffic blockage must clear automatically'
  );
  assert.equal(s.traffic.blockageRemaining, 0);
});

test('M3B-5: Autonomous driver slows for congestion, brakes for blockage without opening doors, resumes when clear, and respects stops', () => {
  const s = createInitialState();
  startGame(s, true);
  s.curbCommuters = [];
  s.traffic.vehicles = [];
  slapRoofAction(s);
  for (let i = 0; i < 80; i++) stepSimulation(s, 0.05);
  const getDriverState = () => s.driver.state;
  assert.equal(getDriverState(), 'CRUISING');
  const cruiseSpeed = s.busSpeed;

  // Put a blocked delivery vehicle right ahead of the microbus
  setTrafficCongestion(s, 'blocked', { holdSeconds: 2.5, ensureLeadVehicle: false });
  spawnTrafficVehicle(s, {
    type: 'delivery',
    lane: 'same_bus',
    x: 942,
    speed: 0.02,
    force: true,
  });

  let sawBrakingInTraffic = false;
  let sawBlockedSpeech = false;
  for (let i = 0; i < 36; i++) {
    stepSimulation(s, 0.05);
    if (getDriverState() === 'BRAKING') sawBrakingInTraffic = true;
    if (s.driver.speech?.includes('जाम')) sawBlockedSpeech = true;
    // Must NEVER open doors or fake-arrive while stopped in traffic!
    assert.equal(s.atStop, false, 'Traffic slowdown must not trigger a stop/open door');
  }
  assert.ok(sawBrakingInTraffic, 'Driver must brake for blocked traffic ahead');
  assert.ok(sawBlockedSpeech, 'Driver should react in Devanagari to traffic blockage');
  assert.ok(
    s.busSpeed < cruiseSpeed * 0.5,
    `Bus should have slowed significantly (${cruiseSpeed} -> ${s.busSpeed})`
  );

  // Let the temporary blockage clear -> driver resumes accelerating smoothly
  for (let i = 0; i < 70; i++) stepSimulation(s, 0.05);
  assert.ok(
    getDriverState() === 'ACCELERATING' || getDriverState() === 'CRUISING',
    `Driver should resume moving after blockage clears, got ${getDriverState()}`
  );
  assert.ok(s.busSpeed > 0.35, `Bus should accelerate again (speed=${s.busSpeed})`);

  // Verify passenger/Khalasi stop request still overrides traffic safely
  slapRoofAction(s);
  assert.equal(s.stopRequested, true);
  assert.equal(getDriverState(), 'BRAKING');
  for (let i = 0; i < 60; i++) {
    stepSimulation(s, 0.05);
    if (s.atStop) break;
  }
  assert.equal(s.atStop, true, 'Driver must still honor stop requests cleanly');
});

test('M3B-6: Living roadside pedestrians look toward bus, walk independently, and board only via open doorway', () => {
  const s = createInitialState();
  startGame(s, true);
  s.curbCommuters = [];

  const waiter = spawnStreetPedestrian(s, {
    forceIntent: 'waiting_for_route',
    x: 745,
    boardingDelay: 0.3,
    pickyAboutCrowd: false,
  })!;
  const passerby = spawnStreetPedestrian(s, {
    forceIntent: 'walking_by',
    x: 420,
  })!;

  const passerbyStartX = passerby.x;
  const initialPaxCount = s.passengers.length;

  for (let i = 0; i < 16; i++) stepSimulation(s, 0.05);
  assert.equal(waiter.lookingAtBus, true, 'Waiting pedestrian looks toward bus');
  assert.notEqual(passerby.x, passerbyStartX, 'Walking passerby moves along sidewalk');

  // Step until waiting pedestrian boards through doorway while passerby remains outside
  for (let i = 0; i < 80; i++) stepSimulation(s, 0.05);
  assert.ok(
    s.passengers.length > initialPaxCount,
    'Eligible waiting pedestrian should board through open doorway'
  );
  assert.ok(
    !s.passengers.some((p) => p.name === passerby.name && p.id === passerby.id),
    'Walking-by pedestrian must never enter bus cabin'
  );

  // Fill remaining capacity and verify another waiting commuter stays outside cleanly
  for (let i = 0; i < 24; i++) {
    if (!boardPassenger(s, { archetype: 'college_boy', pickyAboutCrowd: false })) {
      break;
    }
  }
  const rejected = spawnStreetPedestrian(s, {
    archetype: 'college_boy',
    forceIntent: 'waiting_for_route',
    x: 740,
    boardingDelay: 0.1,
    pickyAboutCrowd: false,
  })!;
  const fullCount = s.passengers.length;
  for (let i = 0; i < 30; i++) stepSimulation(s, 0.05);
  assert.equal(s.passengers.length, fullCount, 'Full bus must keep extra pedestrians outside');
  assert.ok(
    s.curbCommuters.some((c) => c.id === rejected.id),
    'Rejected commuter stays on the sidewalk outside'
  );
});

test('M3B-7: Everyday street activities and off-screen entity cleanup prevent memory leaks', () => {
  const s = createInitialState();
  startGame(s, true);
  s.traffic.vehicles = [];
  s.traffic.streetActivities = [];

  // Spawn activities up to and past cap
  spawnStreetActivity(s, { kind: 'vendor_stall', x: 500, force: true });
  spawnStreetActivity(s, { kind: 'shopper_walk', x: 320, force: true });
  spawnStreetActivity(s, { kind: 'street_dog', x: 760, resting: false, force: true });
  spawnStreetActivity(s, { kind: 'parked_taxi', x: 900, force: true });
  const extra = spawnStreetActivity(s, { kind: 'roadside_crosser', x: 120 });
  assert.equal(extra, null, 'Street activities should respect MAX_STREET_ACTIVITIES cap');
  assert.equal(s.traffic.streetActivities.length, MAX_STREET_ACTIVITIES);

  // Place an off-screen vehicle and activity outside bounds -> cleaned up immediately on step
  spawnTrafficVehicle(s, {
    type: 'taxi',
    lane: 'opposite',
    x: TRAFFIC_BOUNDS.despawnMinX - 40,
    force: true,
  });
  s.traffic.streetActivities.push({
    id: 'act_stale',
    kind: 'shopper_walk',
    x: -260,
    walkDir: -1,
    walkSpeed: 20,
    resting: false,
    variant: 0,
    phase: 0,
  });

  stepSimulation(s, 0.05);
  assert.ok(
    s.traffic.vehicles.every(
      (v) =>
        v.x >= TRAFFIC_BOUNDS.despawnMinX && v.x <= TRAFFIC_BOUNDS.despawnMaxX
    ),
    'Off-screen vehicles must be cleaned up'
  );
  assert.ok(
    !s.traffic.streetActivities.some((a) => a.id === 'act_stale'),
    'Off-screen street activities must be cleaned up'
  );
});

test('M3B-8: Traffic simulation is strictly deterministic and respects pause', () => {
  const runTrace = () => {
    const s = createInitialState();
    startGame(s, true);
    s.curbCommuters = [];
    slapRoofAction(s);
    for (let i = 0; i < 90; i++) stepSimulation(s, 0.05);
    setTrafficCongestion(s, 'heavy', { holdSeconds: 10 });
    for (let i = 0; i < 60; i++) stepSimulation(s, 0.05);
    return {
      busSpeed: Number(s.busSpeed.toFixed(6)),
      congestion: s.traffic.congestion,
      speedCap: Number(s.traffic.speedCap.toFixed(6)),
      vehicles: s.traffic.vehicles.map((v) => ({
        id: v.id,
        type: v.type,
        lane: v.lane,
        x: Number(v.x.toFixed(4)),
        speed: Number(v.speed.toFixed(4)),
      })),
    };
  };

  assert.deepEqual(runTrace(), runTrace());

  // Pause stops all traffic motion
  const pausedState = createInitialState();
  startGame(pausedState, true);
  pausedState.paused = true;
  const before = pausedState.traffic.vehicles.map((v) => v.x);
  for (let i = 0; i < 20; i++) stepSimulation(pausedState, 0.05);
  const after = pausedState.traffic.vehicles.map((v) => v.x);
  assert.deepEqual(before, after);
});
