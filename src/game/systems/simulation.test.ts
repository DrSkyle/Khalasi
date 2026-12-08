import assert from 'node:assert/strict';
import test from 'node:test';
import { BUS_TIERS, DRIVER_CAREER_COSTS, getActiveSlots } from '../data/routes';
import {
  AISLE_MAX_X,
  AISLE_MIN_X,
  INTERACT_REACH,
  advanceInGameMonth,
  arriveAtNextStop,
  askPassengerToMoveSeat,
  boardPassenger,
  buyBusUpgrade,
  buyDrivingLicense,
  buyOwnMicrobusAndPromote,
  callOutToStreet,
  createInitialState,
  extendStopWait,
  getCapacity,
  guidePassenger,
  handBackChange,
  interactNearestPassenger,
  moveKhalasiByInput,
  refreshSeatFlags,
  resolveCaughtDispute,
  setCameraView,
  slapRoofAction,
  spawnStreetPedestrian,
  startGame,
  stepSimulation,
  walkKhalasiToX,
  walkToPassenger,
} from './simulation';

test('Finite street crowd & call-out cooldown: never spawns fake NPCs, off-route & crowded refusals work, waiting ped walks to door', () => {
  const s = createInitialState();
  startGame(s, false);

  assert.equal(s.atStop, true);
  assert.equal(s.curbCommuters.length, 2, 'Starts with 1 waiting commuter + 1 off-route passerby');
  const waitingPed = s.curbCommuters.find((c) => c.intent === 'waiting_for_route')!;
  const walkingByPed = s.curbCommuters.find((c) => c.intent === 'walking_by')!;
  assert.ok(waitingPed && walkingByPed);

  // Calling an off-route passerby makes them refuse instead of boarding
  const offRouteRes = callOutToStreet(s, walkingByPed.id);
  assert.equal(offRouteRes.called, false);
  assert.equal(walkingByPed.intent, 'refused');
  assert.ok(s.callCooldown > 3.5, 'Voice cooldown engaged after shouting');

  // Cannot spam call-out during cooldown!
  const spamRes = callOutToStreet(s, waitingPed.id);
  assert.equal(spamRes.called, false);
  assert.equal(waitingPed.intent, 'waiting_for_route');

  // Wait out cooldown (4s)
  for (let i = 0; i < 80; i++) stepSimulation(s, 0.05);
  assert.equal(s.callCooldown, 0);

  // Now call the actual waiting commuter -> they physically walk to the doorway and board!
  const paxBefore = s.passengers.length;
  const callOk = callOutToStreet(s, waitingPed.id);
  assert.equal(callOk.called, true);
  assert.equal(waitingPed.intent, 'boarding');
  assert.equal(s.passengers.length, paxBefore, 'Must physically walk to door before appearing inside');

  for (let i = 0; i < 40; i++) stepSimulation(s, 0.05);
  assert.equal(s.passengers.length, paxBefore + 1, 'Boarded after walking to door');

  // When street is empty of waiting riders, calling NEVER spawns magical NPCs
  s.curbCommuters = [];
  s.callCooldown = 0;
  const emptyCall = callOutToStreet(s);
  assert.equal(emptyCall.called, false);
  assert.equal(s.passengers.length, paxBefore + 1);
  assert.equal(s.curbCommuters.length, 0);

  // Picky commuter refuses when all seats are full (even if standing room remains)!
  s.passengers = [];
  const seatedSlots = getActiveSlots(s.busTierIndex).filter((sl) => sl.zone !== 'standing');
  for (const sl of seatedSlots) {
    const p = boardPassenger(s, { archetype: 'office_dai' })!;
    p.slotId = sl.id;
    p.state = 'seated';
  }
  assert.equal(getCapacity(s).seated, seatedSlots.length);
  assert.ok(getCapacity(s).total < getCapacity(s).max, 'Standing room still open');
  const picky = spawnStreetPedestrian(s, { forceIntent: 'waiting_for_route', x: 740 })!;
  picky.pickyAboutCrowd = true;
  s.callCooldown = 0;
  const crowdedRes = callOutToStreet(s, picky.id);
  assert.equal(crowdedRes.called, false);
  assert.equal(picky.intent, 'refused');
});

test('Realistic multi-stop passenger journeys: riders stay aboard for 2–5 stops and never demand exit right after boarding', () => {
  const s = createInitialState();
  startGame(s, true);
  s.passengers = [];

  const pax = boardPassenger(s, {
    archetype: 'office_dai',
    forceFareReady: true,
    forceStopsRemaining: 2,
    forceMidRouteProgress: 0.45,
  })!;
  pax.x = pax.targetX;
  pax.y = pax.targetY;
  pax.state = 'seated';
  assert.equal(pax.stopsRemaining, 2);
  assert.equal(pax.stopsTraveled, 0);

  // Depart stop 0 -> cruise past 0.50 progress on FIRST stretch
  slapRoofAction(s);
  s.busSpeed = 1;
  s.segmentProgress = 0.55;
  stepSimulation(s, 0.05);
  assert.equal(pax.wantsExit, false, 'Must NOT trigger mid-route exit on first stretch after boarding');

  // Arrive at Stop 1 -> rider stays aboard! (stopsRemaining becomes 1, stopsTraveled becomes 1)
  arriveAtNextStop(s);
  assert.equal(pax.stopsRemaining, 1);
  assert.equal(pax.stopsTraveled, 1);
  assert.notEqual(pax.state, 'exiting', 'Must stay aboard at Stop 1 on a 2-stop ride');

  // Depart Stop 1 -> NOW on final stretch (stopsRemaining === 1, stopsTraveled >= 1), mid-route stop triggers!
  slapRoofAction(s);
  s.busSpeed = 1;
  s.segmentProgress = 0.46;
  stepSimulation(s, 0.05);
  assert.equal(pax.wantsExit, true, 'Mid-route Roknus triggers on final stretch');

  // Slap roof to pull over mid-route -> rider gets off!
  slapRoofAction(s);
  for (let i = 0; i < 60; i++) stepSimulation(s, 0.05);
  assert.equal(s.atStop, true);
  assert.equal(s.isMidRouteStop, true);
  assert.equal(
    s.passengers.some((x) => x.id === pax.id && x.state !== 'exiting'),
    false,
    'Rider alights once bus pulls over'
  );
});

test('Walkable Khalasi aisle movement: keyboard walking, aisle click-to-walk, and walk-to-passenger interaction', () => {
  const s = createInitialState();
  startGame(s, true);

  assert.equal(s.khalasiX, AISLE_MAX_X);

  // Keyboard movement toward back of bus
  moveKhalasiByInput(s, -1, 0.5);
  assert.ok(s.khalasiX < AISLE_MAX_X, 'Moved left down the aisle');
  assert.equal(s.khalasiFacing, -1);

  // Clamp to aisle bounds
  for (let i = 0; i < 40; i++) moveKhalasiByInput(s, -1, 0.1);
  assert.equal(s.khalasiX, AISLE_MIN_X);

  // Walk to specific aisle spot
  walkKhalasiToX(s, 400);
  for (let i = 0; i < 40; i++) stepSimulation(s, 0.05);
  assert.ok(Math.abs(s.khalasiX - 400) <= 5);

  // Click a distant passenger -> Khalasi walks over first, then opens PassengerCard upon arrival!
  const monk = s.passengers[0];
  s.khalasiX = AISLE_MAX_X;
  monk.x = 200;
  monk.targetX = 200;
  walkToPassenger(s, monk.id);
  assert.equal(s.selectedPassengerId, null, 'Does not teleport-open card from across the bus');
  assert.equal(s.pendingInteractPassengerId, monk.id);

  // Walk across the bus (~2s at 235px/s)
  for (let i = 0; i < 60; i++) stepSimulation(s, 0.05);
  assert.ok(Math.abs(s.khalasiX - monk.x) <= INTERACT_REACH);
  assert.equal(s.selectedPassengerId, monk.id, 'Automatically opens interaction upon reaching passenger');

  // Pressing E interacts with nearest passenger
  s.selectedPassengerId = null;
  assert.equal(interactNearestPassenger(s), true);
  assert.equal(s.selectedPassengerId, monk.id);

  // Switching back to exterior closes selection
  setCameraView(s, 'exterior');
  assert.equal(s.selectedPassengerId, null);
});

test('Tactile Nepali Rupee Cash-Pouch Change: exact honest, stealth shortchange, caught dispute (apologize vs bluff), and kind discount', () => {
  const s = createInitialState();
  startGame(s, true);
  s.passengers = [];
  s.cash = 100;

  // 1. Honest exact change: Rs. 100 note for Rs. 35 fare -> return Rs. 65
  const p1 = boardPassenger(s, {
    archetype: 'lama_monk',
    forceFareReady: true,
    forceTenderedNote: 100,
    forceStopsRemaining: 3,
  })!;
  const trueChange1 = p1.tenderedNote - p1.trueFare;
  const r1 = handBackChange(s, p1.id, trueChange1);
  assert.equal(r1.ok, true);
  assert.equal(r1.caught, false);
  assert.equal(r1.kept, p1.trueFare);
  assert.equal(s.cash, 100 + p1.trueFare);
  assert.equal(p1.farePaid, true);

  // 2. Stealth short-change: return Rs. 10 less than true change, roll high -> gets away with it!
  const p2 = boardPassenger(s, {
    archetype: 'tourist_trekker',
    forceFareReady: true,
    forceTenderedNote: 100,
    forceAlertness: 0.25,
    forceStopsRemaining: 3,
  })!;
  const trueChange2 = p2.tenderedNote - p2.trueFare;
  const cashBefore2 = s.cash;
  const r2 = handBackChange(s, p2.id, trueChange2 - 10, 0.99);
  assert.equal(r2.ok, true);
  assert.equal(r2.caught, false);
  assert.equal(r2.kept, p2.trueFare + 10);
  assert.equal(s.cash, cashBefore2 + p2.trueFare + 10);
  assert.equal(s.totalLiesSucceeded, 1);

  // 3. Caught short-changing -> opens confrontation (pendingShortage = 15) -> apologize returns exact fare
  const p3 = boardPassenger(s, {
    archetype: 'office_dai',
    forceFareReady: true,
    forceTenderedNote: 100,
    forceAlertness: 0.85,
    forceStopsRemaining: 3,
  })!;
  const trueChange3 = p3.tenderedNote - p3.trueFare;
  const cashBefore3 = s.cash;
  const r3 = handBackChange(s, p3.id, trueChange3 - 15, 0.05);
  assert.equal(r3.caught, true);
  assert.equal(p3.pendingShortage, 15);
  assert.equal(p3.farePaid, false);

  const apol = resolveCaughtDispute(s, p3.id, 'apologize');
  assert.equal(apol.earned, p3.trueFare);
  assert.equal(s.cash, cashBefore3 + p3.trueFare);
  assert.equal(p3.farePaid, true);
  assert.equal(p3.pendingShortage, 0);

  // 4. Caught short-changing -> Bluff backfire drops driver trust & enforces honest fare
  const p4 = boardPassenger(s, {
    archetype: 'office_dai',
    forceFareReady: true,
    forceTenderedNote: 100,
    forceAlertness: 0.85,
    forceStopsRemaining: 3,
  })!;
  const trueChange4 = p4.tenderedNote - p4.trueFare;
  handBackChange(s, p4.id, trueChange4 - 10, 0.05);
  const trustBefore = s.driver.trust;
  const bluffFail = resolveCaughtDispute(s, p4.id, 'bluff', 0.1);
  assert.equal(bluffFail.bluffed, false);
  assert.equal(bluffFail.earned, p4.trueFare);
  assert.ok(s.driver.trust < trustBefore);

  // 5. Kind discount: return Rs. 5 MORE change than owed -> costs Rs. 5, boosts honesty & trust!
  const p5 = boardPassenger(s, {
    archetype: 'buda_bajey',
    forceFareReady: true,
    forceTenderedNote: 50,
    forceStopsRemaining: 3,
  })!;
  const trueChange5 = p5.tenderedNote - p5.trueFare;
  const honestyBefore = s.honestyScore;
  const r5 = handBackChange(s, p5.id, trueChange5 + 5);
  assert.equal(r5.kept, p5.trueFare - 5);
  assert.ok(s.honestyScore > honestyBefore);
});

test('Stop hold controls, reserved seat swap, guiding lost rider, aging retirement, and driver career', () => {
  const s = createInitialState();
  startGame(s, true);
  s.passengers = [];

  // Extend stop wait
  const waitBefore = s.stopWaitRemaining;
  extendStopWait(s, 30);
  assert.ok(s.stopWaitRemaining >= waitBefore + 25);

  // Reserved seat swap: fill both Buda seats with general college riders, then board Buda Bajey standing
  const hog1 = boardPassenger(s, { archetype: 'college_boy', forceWrongSeat: true })!;
  boardPassenger(s, { archetype: 'college_boy', forceWrongSeat: true });
  const bajey = boardPassenger(s, { archetype: 'buda_bajey', forceConfused: true })!;
  const standingSlot = 'st_1';
  bajey.slotId = standingSlot;
  bajey.state = 'standing';
  refreshSeatFlags(s);

  assert.equal(bajey.needsSeatHelp, true);
  assert.equal(hog1.sittingWrongSeat, true);
  assert.equal(guidePassenger(s, bajey.id), true);
  assert.equal(bajey.knowsDestination, true);

  assert.equal(askPassengerToMoveSeat(s, bajey.id), true);
  assert.ok(bajey.slotId?.startsWith('s_buda_'), 'Buda Bajey moved into Buda reserved seat');

  // Maila Dai ages & retires at 60 -> Raju Dai takes over + Rs. 1,500 gift
  s.driver.age = 59;
  s.month = 12;
  const cashBeforeRetire = s.cash;
  advanceInGameMonth(s);
  assert.equal(s.driver.retired, true);
  assert.equal(s.driver.name, 'Raju Dai');
  assert.equal(s.driver.generation, 2);
  assert.equal(s.cash, cashBeforeRetire + 180 + 1500);

  // Bus upgrades + License + Own Microbus -> Driver Promoted
  s.cash = 50000;
  assert.equal(buyBusUpgrade(s, 1), true);
  assert.equal(s.busTierIndex, 1);
  assert.equal(buyDrivingLicense(s), true);
  assert.equal(s.hasLicense, true);
  assert.equal(
    s.cash,
    50000 - BUS_TIERS[1].cost - DRIVER_CAREER_COSTS.drivingLicense
  );
  assert.equal(buyOwnMicrobusAndPromote(s), true);
  assert.equal(s.phase, 'DRIVER_PROMOTED');
});
