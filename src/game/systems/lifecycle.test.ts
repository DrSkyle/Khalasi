import assert from 'node:assert/strict';
import test from 'node:test';
import { DOORWAY_ZONE } from '../bus/BusInterior';
import { GameManager } from '../core/GameManager';
import { KATHMANDU_STOPS, getActiveSlots } from '../data/routes';
import {
  QUEUE_SPACING_PX,
  allocateSlotForPassenger,
  assignRouteDestination,
  canCommuterBoardNow,
  computeDoorwayQueueTargets,
  generateIndividualTraits,
  hasEligibleDemandForReservedZone,
} from './passengerLifecycle';
import {
  arriveAtNextStop,
  boardPassenger,
  createInitialState,
  handBackChange,
  slapRoofAction,
  spawnStreetPedestrian,
  startGame,
  stepSimulation,
} from './simulation';

test('Full autonomous passenger lifecycle: WAITING -> APPROACHING -> BOARDING -> FINDING_SEAT -> SEATED -> TRAVELLING -> EXIT_REQUESTED -> EXITING -> COMPLETED', () => {
  const mgr = new GameManager({ seed: 101 });
  const events: string[] = [];
  mgr.events.on('PASSENGER_BOARDED', () => events.push('PASSENGER_BOARDED'));
  mgr.events.on('PASSENGER_SEATED', () => events.push('PASSENGER_SEATED'));
  mgr.events.on('PASSENGER_REQUESTED_STOP', () => events.push('PASSENGER_REQUESTED_STOP'));
  mgr.events.on('PASSENGER_EXITED', () => events.push('PASSENGER_EXITED'));

  mgr.startCurrent(true);
  const s = mgr.state;
  s.passengers = [];
  s.curbCommuters = [];
  s.stopWaitRemaining = 40;

  // 1. WAITING outside at open stop
  const ped = spawnStreetPedestrian(s, {
    archetype: 'college_girl',
    forceIntent: 'waiting_for_route',
    x: 748,
    boardingDelay: 0.35,
    forcedStops: 2,
  })!;
  assert.equal(ped.lifecycle, 'WAITING');
  assert.equal(ped.boardingStopIndex, 0);
  assert.equal(ped.destinationStopIndex, 2);

  // 2. Automatically transitions WAITING -> APPROACHING without any player click!
  for (let i = 0; i < 10; i++) mgr.step(0.05);
  assert.equal(ped.intent, 'boarding');
  assert.equal(ped.lifecycle, 'APPROACHING');

  // 3. Walks to doorway and transitions into BOARDING
  let sawBoarding = false;
  let sawFindingSeat = false;
  let paxId: string | null = null;

  for (let i = 0; i < 120; i++) {
    mgr.step(0.05);
    if (s.passengers.length === 1) {
      const p = s.passengers[0];
      paxId = p.id;
      if (p.lifecycle === 'BOARDING') sawBoarding = true;
      if (p.lifecycle === 'FINDING_SEAT') sawFindingSeat = true;
      if (p.lifecycle === 'SEATED') break;
    }
  }

  assert.ok(paxId, 'Commuter boarded autonomously without player call-out');
  assert.equal(sawBoarding, true, 'Passed through BOARDING at doorway');
  assert.equal(sawFindingSeat, true, 'Passed through FINDING_SEAT along aisle');

  const rider = s.passengers[0];
  assert.equal(rider.lifecycle, 'SEATED');
  assert.equal(rider.state, 'seated');
  assert.equal(rider.farePaid, false, 'Autonomous boarding must NOT auto-pay fare');
  assert.equal(rider.destinationStopIndex, 2);
  assert.equal(rider.stopsRemaining, 2);
  assert.ok(events.includes('PASSENGER_BOARDED'));
  assert.ok(events.includes('PASSENGER_SEATED'));

  // 4. Depart -> TRAVELLING
  mgr.slapRoof();
  for (let i = 0; i < 25; i++) mgr.step(0.05);
  assert.equal(rider.lifecycle, 'TRAVELLING');

  // 5. Intermediate stop (Stop 1) -> stays aboard!
  arriveAtNextStop(s);
  assert.equal(s.currentStopIndex, 1);
  assert.equal(rider.stopsRemaining, 1);
  assert.equal(rider.lifecycle, 'SEATED', 'Must stay seated at intermediate stop');
  assert.notEqual(rider.state, 'exiting');

  // 6. Depart Stop 1 -> approach destination Stop 2 -> EXIT_REQUESTED
  rider.midRouteStopProgress = null; // test clean major-stop destination exit
  mgr.slapRoof();
  s.busSpeed = 1;
  s.segmentProgress = 0.87;
  mgr.step(0.05);
  assert.equal(rider.wantsExit, true);
  assert.equal(rider.lifecycle, 'EXIT_REQUESTED');
  assert.ok(events.includes('PASSENGER_REQUESTED_STOP'));

  // 7. Arrive at destination Stop 2 via GameManager.step -> EXITING -> traverses doorway -> COMPLETED
  s.segmentProgress = 0.9995;
  mgr.step(0.05);
  mgr.step(0.05);
  assert.equal(s.currentStopIndex, 2);
  assert.equal(rider.state, 'exiting');
  assert.equal(rider.lifecycle, 'EXITING');

  const completedBefore = s.completedJourneys;
  for (let i = 0; i < 160; i++) {
    mgr.step(0.05);
    if (s.passengers.length === 0) break;
  }
  assert.equal(s.passengers.length, 0, 'Exited cleanly through open doorway');
  assert.equal(s.completedJourneys, completedBefore + 1);
  assert.ok(events.includes('PASSENGER_EXITED'));
});

test('Destination assignment produces valid multi-stop targets along KATHMANDU_STOPS', () => {
  for (let stopIdx = 0; stopIdx < KATHMANDU_STOPS.length; stopIdx++) {
    for (let seed = 1; seed <= 12; seed++) {
      const dest = assignRouteDestination(stopIdx, seed);
      assert.ok(
        dest.stopsRemaining >= 2 && dest.stopsRemaining <= 5,
        'Default route journey spans 2–5 stops'
      );
      assert.ok(
        dest.destinationStopIndex >= 0 && dest.destinationStopIndex < KATHMANDU_STOPS.length,
        'Destination index stays within route bounds'
      );
      assert.notEqual(
        dest.destinationStopIndex,
        stopIdx,
        'Destination stop must differ from boarding stop'
      );
    }
  }
});

test('Autonomous doorway queue spaces commuters cleanly without overlap and boards one by one', () => {
  const s = createInitialState();
  startGame(s, true);
  s.passengers = [];
  s.curbCommuters = [];
  s.stopWaitRemaining = 40;

  const c1 = spawnStreetPedestrian(s, {
    archetype: 'college_boy',
    forceIntent: 'waiting_for_route',
    x: 730,
    boardingDelay: 0.1,
    pickyAboutCrowd: false,
  })!;
  const c2 = spawnStreetPedestrian(s, {
    archetype: 'office_dai',
    forceIntent: 'waiting_for_route',
    x: 765,
    boardingDelay: 0.1,
    pickyAboutCrowd: false,
  })!;
  const c3 = spawnStreetPedestrian(s, {
    archetype: 'mahila_market',
    forceIntent: 'waiting_for_route',
    x: 785,
    boardingDelay: 0.1,
    pickyAboutCrowd: false,
  })!;

  // Step briefly so all three enter APPROACHING
  for (let i = 0; i < 6; i++) stepSimulation(s, 0.05);
  assert.equal(c1.intent, 'boarding');
  assert.equal(c2.intent, 'boarding');
  assert.equal(c3.intent, 'boarding');

  const targets = computeDoorwayQueueTargets(s.curbCommuters, false);
  const t1 = targets.get(c1.id)!;
  const t2 = targets.get(c2.id)!;
  const t3 = targets.get(c3.id)!;
  assert.equal(t1, DOORWAY_ZONE.thresholdX);
  assert.equal(t2 - t1, QUEUE_SPACING_PX, 'Second queued rider holds clean spacing');
  assert.equal(t3 - t2, QUEUE_SPACING_PX, 'Third queued rider holds clean spacing');

  // Verify yielding when an exiting passenger is near the doorway
  const yieldTargets = computeDoorwayQueueTargets(s.curbCommuters, true);
  assert.ok(
    yieldTargets.get(c1.id)! > DOORWAY_ZONE.thresholdX,
    'Head of queue steps aside when someone is exiting'
  );

  // Step until all three autonomously board one by one and settle into distinct slots
  for (let i = 0; i < 200; i++) stepSimulation(s, 0.05);
  const queuedIds = new Set([c1.id, c2.id, c3.id]);
  assert.equal(
    s.curbCommuters.some((c) => queuedIds.has(c.id)),
    false,
    'All 3 queued commuters boarded autonomously'
  );
  assert.equal(s.passengers.length, 3);
  const uniqueSlots = new Set(s.passengers.map((p) => p.slotId));
  assert.equal(uniqueSlots.size, 3, 'No two riders share a seat/slot');
});

test('Reserved-seat rules: Buda, Mahila, and Apanga seats respected; ordinary riders never steal reserved seats', () => {
  const s = createInitialState();
  startGame(s, true);
  s.passengers = [];
  s.curbCommuters = [];

  // Eligible reserved riders take their matching reserved seats first
  const buda = boardPassenger(s, { archetype: 'buda_bajey' })!;
  const mahila = boardPassenger(s, { archetype: 'mahila_market' })!;
  const apanga = boardPassenger(s, { archetype: 'apanga_rider' })!;
  assert.ok(buda.slotId?.startsWith('s_buda_'), 'Elderly rider takes Buda reserved seat');
  assert.ok(mahila.slotId?.startsWith('s_mahila_'), 'Woman rider takes Mahila reserved seat');
  assert.ok(apanga.slotId?.startsWith('s_apanga_'), 'Disabled rider takes Apanga reserved seat');

  // Fill all 6 general seats with ordinary riders
  s.passengers = [];
  const generalSeats = getActiveSlots(s.busTierIndex).filter((sl) => sl.zone === 'general');
  for (let i = 0; i < generalSeats.length; i++) {
    const p = boardPassenger(s, { archetype: 'college_boy' })!;
    assert.ok(p.slotId?.startsWith('s_gen_'), `General rider ${i + 1} takes a general seat`);
  }

  // Spawn an elderly commuter outside so eligible demand exists for Buda zone
  spawnStreetPedestrian(s, {
    archetype: 'elderly_ama',
    forceIntent: 'waiting_for_route',
    x: 740,
  });
  assert.equal(hasEligibleDemandForReservedZone(s, 'buda'), true);

  // Next ordinary rider MUST take a standing position — NEVER a Buda/Mahila/Apanga reserved seat!
  const standingGeneral = boardPassenger(s, {
    archetype: 'office_dai',
    pickyAboutCrowd: false,
  })!;
  assert.ok(
    standingGeneral.slotId?.startsWith('st_'),
    'Ordinary rider falls back to standing slot instead of occupying reserved seat'
  );
  assert.ok(
    standingGeneral.targetX < DOORWAY_ZONE.minX,
    'Standing position does not block the doorway'
  );

  // Meanwhile an elderly rider boarding right after DOES receive the open Buda reserved seat!
  const amaBoarded = boardPassenger(s, { archetype: 'elderly_ama' })!;
  assert.ok(amaBoarded.slotId?.startsWith('s_buda_'), 'Eligible elderly rider still gets reserved Buda seat');
});

test('Standing-position allocation, travelling attachment, and individual variation', () => {
  const s = createInitialState();
  startGame(s, true);
  s.passengers = [];

  // Fill all general seats
  const generalCount = getActiveSlots(s.busTierIndex).filter((sl) => sl.zone === 'general').length;
  for (let i = 0; i < generalCount; i++) {
    const p = boardPassenger(s, { archetype: 'college_boy' })!;
    p.x = p.targetX;
    p.y = p.targetY;
    p.state = 'seated';
    p.lifecycle = 'SEATED';
  }

  // Board a non-picky general passenger -> allocated a standing slot
  const stander = boardPassenger(s, {
    archetype: 'tourist_trekker',
    pickyAboutCrowd: false,
    forceStopsRemaining: 2,
    forceMidRouteProgress: null,
  })!;
  assert.ok(stander.slotId?.startsWith('st_'));

  // Walk to standing spot
  for (let i = 0; i < 120; i++) stepSimulation(s, 0.05);
  assert.equal(stander.state, 'standing');
  assert.equal(stander.lifecycle, 'STANDING');
  assert.ok(stander.x < DOORWAY_ZONE.minX, 'Standing passenger stays clear of doorway');

  // Depart -> stays attached to standing slot while bus is moving
  slapRoofAction(s);
  const standXBefore = stander.x;
  const standYBefore = stander.y;
  for (let i = 0; i < 30; i++) stepSimulation(s, 0.05);
  assert.equal(stander.lifecycle, 'TRAVELLING');
  assert.equal(stander.x, standXBefore, 'Standing passenger stays attached while travelling');
  assert.equal(stander.y, standYBefore);

  // Verify individual trait variation across archetypes
  const elderlyTraits = generateIndividualTraits('buda_bajey', 10);
  const studentTraits = generateIndividualTraits('college_boy', 10);
  assert.ok(
    studentTraits.walkSpeedOnboard > elderlyTraits.walkSpeedOnboard,
    'Younger riders walk noticeably brisker than elderly riders'
  );

  // Seat preference respected when choosing among free general seats
  const sPref = createInitialState();
  startGame(sPref, true);
  sPref.passengers = [];
  const winSlot = allocateSlotForPassenger(sPref, {
    needsZone: 'general',
    seatPreference: 'window',
  })!;
  const aisleSlot = allocateSlotForPassenger(sPref, {
    needsZone: 'general',
    seatPreference: 'aisle',
  })!;
  assert.equal(winSlot.row, 'back', 'Window preference picks back-row window seat');
  assert.equal(aisleSlot.row, 'front', 'Aisle preference picks front-row aisle seat');
});

test('Full-bus rejection: commuters remain outside and do not board when no valid slot exists', () => {
  const s = createInitialState();
  startGame(s, true);
  s.passengers = [];
  s.curbCommuters = [];

  // Occupy every single active slot in the bus
  const allSlots = getActiveSlots(s.busTierIndex);
  for (const sl of allSlots) {
    const p = boardPassenger(s, {
      archetype:
        sl.zone === 'buda'
          ? 'buda_bajey'
          : sl.zone === 'mahila'
            ? 'mahila_market'
            : sl.zone === 'apanga'
              ? 'apanga_rider'
              : 'college_boy',
      pickyAboutCrowd: false,
    })!;
    p.slotId = sl.id;
    p.x = sl.x;
    p.y = sl.y;
    p.state = sl.zone === 'standing' ? 'standing' : 'seated';
    p.lifecycle = p.state === 'standing' ? 'STANDING' : 'SEATED';
  }
  assert.equal(s.passengers.length, allSlots.length);

  const waiter = spawnStreetPedestrian(s, {
    archetype: 'college_boy',
    forceIntent: 'waiting_for_route',
    x: 740,
    boardingDelay: 0.1,
    pickyAboutCrowd: false,
  })!;
  const check = canCommuterBoardNow(s, waiter);
  assert.equal(check.eligible, false);
  assert.equal(check.reason, 'bus_full');

  // Step past boardingDelay -> must remain outside and NOT board
  for (let i = 0; i < 40; i++) stepSimulation(s, 0.05);
  assert.equal(s.passengers.length, allSlots.length, 'No passenger boarded a full bus');
  assert.equal(waiter.lifecycle, 'WAITING');
  assert.notEqual(waiter.intent, 'boarding');
});

test('Doorway traversal enforces open door for both boarding and exiting, and Khalasi fare role stays intact', () => {
  const s = createInitialState();
  startGame(s, true);
  s.passengers = [];
  s.curbCommuters = [];

  // 1. Closed door blocks boarding commuter at threshold
  s.doorOpen = 0;
  const waiter = spawnStreetPedestrian(s, {
    archetype: 'office_dai',
    forceIntent: 'boarding',
    x: DOORWAY_ZONE.thresholdX,
    boardingDelay: 0,
  })!;
  waiter.lifecycle = 'APPROACHING';
  stepSimulation(s, 0.02); // doorOpen rises only slightly (~0.11 < 0.45)
  assert.equal(s.passengers.length, 0, 'Cannot step inside while door is still closed');

  // Once door opens sufficiently, commuter steps in cleanly through DOORWAY_ZONE
  s.doorOpen = 1;
  stepSimulation(s, 0.05);
  assert.equal(s.passengers.length, 1, 'Boards once doorway is open');
  const rider = s.passengers[0];
  assert.equal(rider.boardingX, DOORWAY_ZONE.thresholdX);
  assert.ok(
    rider.x >= DOORWAY_ZONE.minX && rider.x <= DOORWAY_ZONE.thresholdX,
    'Steps into doorway zone and begins walking inward along the aisle'
  );

  // Settle rider & confirm Khalasi still handles fare collection via Cash Pouch
  for (let i = 0; i < 120; i++) stepSimulation(s, 0.05);
  assert.equal(rider.farePaid, false, 'Fare remains uncollected until Khalasi collects it');
  rider.fareReady = true;
  const trueChange = rider.tenderedNote - rider.trueFare;
  const fareRes = handBackChange(s, rider.id, trueChange);
  assert.equal(fareRes.ok, true);
  assert.equal(rider.farePaid, true);

  // 2. Closed door holds exiting passenger at sill until door opens
  rider.state = 'exiting';
  rider.lifecycle = 'EXITING';
  rider.slotId = null;
  rider.x = DOORWAY_ZONE.thresholdX;
  rider.y = DOORWAY_ZONE.interiorY;
  rider.targetX = DOORWAY_ZONE.thresholdX;
  rider.targetY = DOORWAY_ZONE.exitThresholdY;
  s.atStop = false;
  s.doorOpen = 0;

  stepSimulation(s, 0.05);
  assert.equal(s.passengers.length, 1, 'Exiting rider waits inside sill when door is closed');
  assert.equal(rider.y, DOORWAY_ZONE.interiorY);

  // Open door at stop -> rider steps down out of doorway and completes journey
  s.atStop = true;
  s.doorOpen = 1;
  for (let i = 0; i < 40; i++) stepSimulation(s, 0.05);
  assert.equal(s.passengers.length, 0, 'Exiting rider leaves once doorway is open');
});
