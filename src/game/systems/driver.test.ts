import assert from 'node:assert/strict';
import test from 'node:test';
import { GameManager } from '../core/GameManager';
import type { DriverState } from '../types';
import { canDriverDepart, DRIVER_TIMING } from './driverController';
import {
  boardPassenger,
  createInitialState,
  hasActiveDoorwayTransfer,
  slapRoofAction,
  startGame,
  stepSimulation,
} from './simulation';

function makePlayingState() {
  const s = createInitialState(null);
  startGame(s, true);
  return s;
}

test('M3A-1: Full driver state machine lifecycle WAITING_AT_STOP -> PREPARING_TO_DEPART -> ACCELERATING -> CRUISING -> APPROACHING_STOP -> BRAKING -> STOPPED -> WAITING_AT_STOP', () => {
  const s = makePlayingState();
  const seen: DriverState[] = [s.driver.state];
  const record = () => {
    if (seen[seen.length - 1] !== s.driver.state) {
      seen.push(s.driver.state);
    }
  };

  assert.equal(s.driver.state, 'WAITING_AT_STOP');

  // Khalasi signals departure -> PREPARING_TO_DEPART
  slapRoofAction(s);
  record();
  assert.equal(s.driver.state, 'PREPARING_TO_DEPART');
  assert.ok(
    s.pendingSignals.some((sig) => sig.type === 'engine_engage'),
    'Preparing to depart emits engine_engage audio signal'
  );
  assert.ok(
    s.pendingSignals.some((sig) => sig.type === 'driver_ack'),
    'Departure acknowledgement emits driver_ack audio signal'
  );

  // Step through gear prep -> ACCELERATING -> CRUISING
  for (let i = 0; i < 120; i++) {
    stepSimulation(s, 0.05);
    record();
    if (s.driver.state === 'CRUISING') break;
  }
  assert.equal(s.driver.state, 'CRUISING');
  assert.ok(
    s.pendingSignals.some((sig) => sig.type === 'engine_accel'),
    'Entering ACCELERATING emits engine_accel audio signal'
  );

  // Advance toward upcoming stop -> APPROACHING_STOP -> BRAKING -> STOPPED -> WAITING_AT_STOP
  s.segmentProgress = DRIVER_TIMING.approachProgress - 0.005;
  for (let i = 0; i < 320; i++) {
    stepSimulation(s, 0.05);
    record();
    if (seen.includes('STOPPED') && s.driver.state === 'WAITING_AT_STOP') {
      break;
    }
  }

  assert.deepEqual(seen, [
    'WAITING_AT_STOP',
    'PREPARING_TO_DEPART',
    'ACCELERATING',
    'CRUISING',
    'APPROACHING_STOP',
    'BRAKING',
    'STOPPED',
    'WAITING_AT_STOP',
  ]);
  assert.equal(s.atStop, true);
  assert.equal(s.busSpeed, 0);
  assert.equal(s.currentStopIndex, 1, 'Arrived consistently at Balkhu');
  assert.ok(
    s.pendingSignals.some((sig) => sig.type === 'engine_brake'),
    'Entering BRAKING emits engine_brake audio signal'
  );
});

test('M3A-2: Smooth acceleration, gradual deceleration, and subtle suspension pitch/posture lean', () => {
  const s = makePlayingState();
  slapRoofAction(s);

  // Must NOT jump instantaneously to cruising speed on the first step
  stepSimulation(s, 0.05);
  assert.ok(s.busSpeed < 0.1, 'Vehicle stays grounded during gear engagement');

  let maxAccelStepDelta = 0;
  let observedAccelPitch = 0;
  let prev = s.busSpeed;
  for (let i = 0; i < 90; i++) {
    stepSimulation(s, 0.05);
    maxAccelStepDelta = Math.max(maxAccelStepDelta, s.busSpeed - prev);
    observedAccelPitch = Math.min(observedAccelPitch, s.suspensionPitch);
    prev = s.busSpeed;
  }
  assert.ok(s.busSpeed >= 0.9, 'Reaches stable cruising speed smoothly');
  assert.ok(
    maxAccelStepDelta < 0.06,
    `Acceleration must be smooth per 50ms step, got ${maxAccelStepDelta}`
  );
  assert.ok(
    observedAccelPitch < -0.001,
    'Acceleration produces subtle negative (nose-up) chassis pitch'
  );

  // Request stop mid-route -> gradual deceleration + subtle positive (nose-dive) pitch
  slapRoofAction(s);
  assert.equal(s.driver.state, 'BRAKING');
  let maxBrakeStepDelta = 0;
  let observedBrakePitch = 0;
  prev = s.busSpeed;
  for (let i = 0; i < 80; i++) {
    stepSimulation(s, 0.05);
    maxBrakeStepDelta = Math.max(maxBrakeStepDelta, prev - s.busSpeed);
    observedBrakePitch = Math.max(observedBrakePitch, s.suspensionPitch);
    prev = s.busSpeed;
    if (s.atStop) break;
  }
  assert.equal(s.atStop, true, 'Bus comes to a clean halt after braking');
  assert.equal(s.busSpeed, 0);
  assert.ok(
    maxBrakeStepDelta < 0.08,
    `Braking must be gradual per 50ms step, got ${maxBrakeStepDelta}`
  );
  assert.ok(
    observedBrakePitch > 0.001,
    'Braking produces subtle positive (nose-dive) chassis pitch'
  );
});

test('M3A-3: Smooth stop approach decelerates before reaching the stop and lands at consistent stop position', () => {
  const s = makePlayingState();
  slapRoofAction(s);
  for (let i = 0; i < 85; i++) stepSimulation(s, 0.05);
  assert.equal(s.driver.state, 'CRUISING');
  const cruiseSpeed = s.busSpeed;

  s.segmentProgress = DRIVER_TIMING.approachProgress;
  for (let i = 0; i < 20; i++) stepSimulation(s, 0.05);
  assert.equal(s.driver.state, 'APPROACHING_STOP');
  assert.ok(
    s.busSpeed < cruiseSpeed - 0.1,
    'Bus noticeably slows down while anticipating upcoming stop'
  );

  // Continue into BRAKING and full stop
  for (let i = 0; i < 260; i++) {
    stepSimulation(s, 0.05);
    if (s.atStop) break;
  }
  assert.equal(s.atStop, true);
  assert.equal(s.busSpeed, 0);
  assert.equal(s.segmentProgress, 0, 'Stop resets segmentProgress cleanly to 0 for next stretch');
  assert.equal(s.currentStopIndex, 1);
});

test('M3A-4: Driver remains stopped waiting for Khalasi signal and blocks departure during active doorway transfer', () => {
  const s = makePlayingState();
  s.curbCommuters = [];

  // Wait 20 seconds without roof tap -> bus MUST NOT auto-depart
  for (let i = 0; i < 400; i++) {
    stepSimulation(s, 0.05);
  }
  assert.equal(s.atStop, true, 'Driver waits for Khalasi signal instead of auto-departing');
  assert.equal(s.driver.state, 'WAITING_AT_STOP');
  assert.equal(
    s.driver.lastReactionTag,
    'ready_to_depart',
    'Driver prompts Khalasi in Nepali once stop settles'
  );

  // Active boarding passenger blocks departure
  const boarder = boardPassenger(s, {
    archetype: 'college_boy',
    pickyAboutCrowd: false,
  });
  assert.ok(boarder);
  boarder.state = 'boarding';
  boarder.lifecycle = 'BOARDING';
  assert.equal(canDriverDepart(s, hasActiveDoorwayTransfer).reason, 'boarding');
  slapRoofAction(s);
  assert.equal(s.atStop, true, 'Active boarding blocks departure');
  assert.equal(s.driver.lastReactionTag, 'doorway_boarding');

  // Active exiting passenger also blocks departure with distinct Devanagari warning
  boarder.state = 'seated';
  boarder.lifecycle = 'SEATED';
  const exiter = s.passengers[0];
  exiter.state = 'exiting';
  exiter.lifecycle = 'EXITING';
  assert.equal(canDriverDepart(s, hasActiveDoorwayTransfer).reason, 'exiting');
  slapRoofAction(s);
  assert.equal(s.atStop, true, 'Active exiting blocks departure');
  assert.equal(s.driver.lastReactionTag, 'doorway_exiting');
  assert.ok(s.driver.speech && /झर्दैछ/.test(s.driver.speech));
});

test('M3A-5: Passenger mid-route stop request integrates with driver braking and pull-over stop', () => {
  const mgr = new GameManager();
  mgr.startCurrent(true);
  const s = mgr.state;
  const p = s.passengers[0];
  p.stopsRemaining = 1;
  p.stopsTraveled = 1;
  p.midRouteStopProgress = 0.4;
  p.midRouteStopTriggered = false;
  p.farePaid = true;

  const events: string[] = [];
  mgr.events.on('PASSENGER_REQUESTED_STOP', () => events.push('stop_req'));
  mgr.events.on('DRIVER_ARRIVED', () => events.push('arrived'));

  mgr.slapRoof();
  for (let i = 0; i < 80; i++) mgr.step(0.05);
  s.segmentProgress = 0.399;
  for (let i = 0; i < 10; i++) mgr.step(0.05);

  assert.equal(p.wantsExit, true);
  assert.ok(events.includes('stop_req'));

  // Khalasi slaps roof to request mid-route stop -> driver brakes smoothly and stops
  mgr.slapRoof();
  assert.equal(s.driver.state, 'BRAKING');
  for (let i = 0; i < 80; i++) {
    mgr.step(0.05);
    if (s.atStop) break;
  }
  assert.equal(s.atStop, true);
  assert.equal(s.isMidRouteStop, true);
  assert.equal(p.state, 'exiting', 'Requesting passenger exits cleanly once stopped');
  assert.ok(events.includes('arrived'));
});

test('M3A-6: Vehicle movement is strictly deterministic across identical simulation runs', () => {
  const runOnce = () => {
    const s = makePlayingState();
    s.curbCommuters = [];
    slapRoofAction(s);
    for (let i = 0; i < 120; i++) stepSimulation(s, 0.05);
    slapRoofAction(s); // brake
    for (let i = 0; i < 25; i++) stepSimulation(s, 0.05);
    return {
      busSpeed: s.busSpeed,
      segmentProgress: s.segmentProgress,
      worldScroll: s.worldScroll,
      busAcceleration: s.busAcceleration,
      suspensionPitch: s.suspensionPitch,
      suspensionBounce: s.suspensionBounce,
      driverState: s.driver.state,
      postureLean: s.driver.postureLean,
    };
  };

  assert.deepEqual(runOnce(), runOnce());
});

test('M3A-7: Event-driven Devanagari driver reactions avoid random chatter and repetition', () => {
  const s = makePlayingState();
  s.curbCommuters = [];
  slapRoofAction(s);

  // Reach cruising and cruise peacefully for 10 seconds with no events -> zero random speech!
  for (let i = 0; i < 90; i++) stepSimulation(s, 0.05);
  s.driver.speech = null;
  s.driver.speechTimer = 0;
  let spokeDuringCruise = false;
  for (let i = 0; i < 200; i++) {
    stepSimulation(s, 0.05);
    if (s.driver.speech) spokeDuringCruise = true;
  }
  assert.equal(
    spokeDuringCruise,
    false,
    'Driver must not generate random unprompted chatter while cruising normally'
  );
});

test('M3A-8: Vehicle acceleration, cruising, and braking preserve seated and standing passenger positions', () => {
  const s = makePlayingState();
  // Board an extra standing passenger
  for (let i = 0; i < 6; i++) {
    const p = boardPassenger(s, {
      archetype: i % 2 === 0 ? 'office_dai' : 'college_girl',
      pickyAboutCrowd: false,
      forceStopsRemaining: 4,
    });
    if (p) {
      p.x = p.targetX;
      p.y = p.targetY;
      p.state = 'seated';
      p.lifecycle = 'SEATED';
    }
  }
  const stander = boardPassenger(s, {
    archetype: 'tourist_trekker',
    pickyAboutCrowd: false,
    forceStopsRemaining: 4,
  });
  assert.ok(stander);
  stander.x = stander.targetX;
  stander.y = stander.targetY;
  stander.state = 'standing';
  stander.lifecycle = 'STANDING';

  const snapshotBefore = s.passengers.map((p) => ({
    id: p.id,
    x: p.x,
    y: p.y,
    slotId: p.slotId,
  }));

  slapRoofAction(s);
  for (let i = 0; i < 140; i++) stepSimulation(s, 0.05);
  assert.ok(s.worldScroll > 100, 'Microbus visibly moved down the Kathmandu road');

  // Seated and standing passengers remain strictly attached to their bus interior positions
  for (const snap of snapshotBefore) {
    const cur = s.passengers.find((p) => p.id === snap.id);
    assert.ok(cur, `Passenger ${snap.id} stayed aboard`);
    assert.equal(cur.x, snap.x);
    assert.equal(cur.y, snap.y);
    assert.equal(cur.slotId, snap.slotId);
    assert.equal(cur.lifecycle, 'TRAVELLING');
  }
});
