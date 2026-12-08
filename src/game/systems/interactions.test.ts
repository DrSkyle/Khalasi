import assert from 'node:assert/strict';
import test from 'node:test';
import { GameManager } from '../core/GameManager';
import {
  boardPassenger,
  callOutToStreet,
  cancelPassengerInteraction,
  createInitialState,
  handBackChange,
  hasActiveDoorwayTransfer,
  interactNearestPassenger,
  moveKhalasiByInput,
  needsCashPouch,
  resolveCaughtDispute,
  resolveUnderpayment,
  slapRoofAction,
  startGame,
  stepSimulation,
  walkToPassenger,
} from './simulation';

function makePlayingState() {
  const s = createInitialState(null);
  startGame(s, true);
  return s;
}

test('M2-1: Exact fare collects directly in-world with zero Cash Pouch popup and updates cash accurately', () => {
  const s = makePlayingState();
  const p = s.passengers[0];
  p.fareReady = true;
  p.farePaid = false;
  p.trueFare = 35;
  p.tenderedNote = 35;
  p.underpaid = false;

  assert.equal(
    needsCashPouch(p),
    false,
    'Exact fare must NOT require opening the Cash Pouch'
  );

  const cashBefore = s.cash;
  const faresBefore = s.totalFaresCollected;
  s.khalasiX = p.x;
  const interacted = interactNearestPassenger(s);

  assert.equal(interacted, true);
  assert.equal(p.farePaid, true);
  assert.equal(s.cash, cashBefore + 35);
  assert.equal(s.totalFaresCollected, faresBefore + 1);
  assert.equal(s.selectedPassengerId, null, 'Exact fare leaves no popup open');
  assert.ok(
    s.interactionEffects.some((fx) => fx.kind === 'note_received'),
    'Exact fare creates a visual note handoff effect'
  );
  assert.ok(
    s.pendingSignals.some((sig) => sig.type === 'note_rustle'),
    'Exact fare emits note_rustle audio signal'
  );
});

test('M2-2: Overpayment requires Cash Pouch, holds cash unchanged until handBackChange completes', () => {
  const s = makePlayingState();
  const p = s.passengers[0];
  p.fareReady = true;
  p.farePaid = false;
  p.trueFare = 35;
  p.tenderedNote = 100;
  p.underpaid = false;

  const cashBefore = s.cash;
  assert.equal(needsCashPouch(p), true, 'Overpayment requires Cash Pouch');

  s.khalasiX = p.x;
  interactNearestPassenger(s);

  // Cash MUST NOT change before change transaction is finalized
  assert.equal(s.selectedPassengerId, p.id);
  assert.equal(s.cash, cashBefore, 'Cash must not change before transaction completion');
  assert.equal(p.farePaid, false);

  // Hand back exact change (Rs. 65)
  const tx = handBackChange(s, p.id, 65);
  assert.equal(tx.ok, true);
  assert.equal(tx.caught, false);
  assert.equal(tx.shortage, 0);
  assert.equal(p.farePaid, true);
  assert.equal(s.cash, cashBefore + 35);
  assert.equal(s.selectedPassengerId, null, 'Cash Pouch closes cleanly after completion');
  assert.equal(needsCashPouch(p), false);
  assert.ok(
    s.interactionEffects.some((fx) => fx.kind === 'change_given'),
    'Change handoff creates visual change_given effect'
  );
});

test('M2-3: Underpayment guards handBackChange and supports requesting remaining balance or forgiving', () => {
  // Case A: Request remaining balance
  const s1 = makePlayingState();
  const p1 = s1.passengers[0];
  p1.fareReady = true;
  p1.farePaid = false;
  p1.trueFare = 35;
  p1.tenderedNote = 20;
  p1.underpaid = true;

  assert.equal(needsCashPouch(p1), true, 'Underpayment opens Cash Pouch resolution');
  const cashBefore1 = s1.cash;

  // handBackChange must refuse to process an underpayment
  const blocked = handBackChange(s1, p1.id, 0);
  assert.equal(blocked.ok, false);
  assert.equal(s1.cash, cashBefore1, 'Rejected handBackChange must not alter cash');

  const req = resolveUnderpayment(s1, p1.id, 'request_balance');
  assert.equal(req.ok, true);
  assert.equal(req.earned, 35);
  assert.equal(p1.farePaid, true);
  assert.equal(p1.underpaid, false);
  assert.equal(s1.cash, cashBefore1 + 35);
  assert.equal(s1.selectedPassengerId, null);

  // Case B: Forgive shortage (accept partial payment + gain kindness/honesty)
  const s2 = makePlayingState();
  const p2 = s2.passengers[0];
  p2.fareReady = true;
  p2.farePaid = false;
  p2.trueFare = 35;
  p2.tenderedNote = 20;
  p2.underpaid = true;
  const cashBefore2 = s2.cash;
  const honestyBefore2 = s2.honestyScore;

  const forg = resolveUnderpayment(s2, p2.id, 'forgive');
  assert.equal(forg.ok, true);
  assert.equal(forg.earned, 20);
  assert.equal(p2.farePaid, true);
  assert.equal(s2.cash, cashBefore2 + 20);
  assert.ok(s2.honestyScore >= honestyBefore2);
  assert.equal(s2.selectedPassengerId, null);
});

test('M2-4: Short-changing dispute triggers cleanly and resolves via apologize', () => {
  const s = makePlayingState();
  const p = s.passengers[0];
  p.fareReady = true;
  p.farePaid = false;
  p.trueFare = 35;
  p.tenderedNote = 500;
  const cashBefore = s.cash;

  // Short-change heavily with deterministic roll so passenger catches it
  const tx = handBackChange(s, p.id, 100, 0.01);
  assert.equal(tx.ok, true);
  assert.equal(tx.caught, true);
  assert.equal(p.pendingShortage, 365);
  assert.equal(p.farePaid, false);
  assert.equal(s.cash, cashBefore, 'Disputed fare must NOT credit cash until resolved');
  assert.equal(needsCashPouch(p), true);

  // Apologize & return full shortage
  const res = resolveCaughtDispute(s, p.id, 'apologize');
  assert.equal(res.earned, 35);
  assert.equal(p.farePaid, true);
  assert.equal(p.pendingShortage, 0);
  assert.equal(s.cash, cashBefore + 35, 'Apologizing credits exact true fare only');
  assert.equal(s.selectedPassengerId, null);
});

test('M2-5: Passenger exiting without paying increments unpaidExits without crediting cash', () => {
  const s = makePlayingState();
  const p = s.passengers[0];
  p.farePaid = false;
  p.fareReady = true;
  p.stopsRemaining = 1;
  p.midRouteStopProgress = null;

  const cashBefore = s.cash;
  const faresBefore = s.totalFaresCollected;
  const completedBefore = s.completedJourneys;

  // Depart and reach next stop without collecting p's fare
  slapRoofAction(s);
  assert.equal(s.atStop, false, 'Bus departs cleanly when doorway is clear');
  s.busSpeed = 1;
  s.segmentProgress = 0.999;
  for (let i = 0; i < 4; i++) {
    stepSimulation(s, 0.05);
    if (s.atStop) break;
  }

  assert.equal(s.unpaidExits, 1, 'Unpaid exit must be tracked distinctly');
  assert.equal(s.cash, cashBefore, 'Unpaid exit must NOT increase cash');
  assert.equal(s.totalFaresCollected, faresBefore);

  // Step until passenger finishes walking out doorway
  for (let i = 0; i < 160; i++) {
    stepSimulation(s, 0.05);
    if (!s.passengers.some((x) => x.id === p.id)) break;
  }
  assert.equal(
    s.completedJourneys,
    completedBefore + 1,
    'Journey completion remains distinct from fare payment'
  );
  assert.equal(s.cash, cashBefore);
});

test('M2-6: Direct in-world helping (guide, elderly assist) needs zero popups', () => {
  const s = makePlayingState();

  // Confused elderly passenger -> guide first, then assist, all without Cash Pouch
  const baje = boardPassenger(s, {
    archetype: 'buda_bajey',
    pickyAboutCrowd: false,
    forceStopsRemaining: 3,
  });
  assert.ok(baje);
  baje.x = baje.targetX;
  baje.y = baje.targetY;
  baje.state = 'seated';
  baje.lifecycle = 'SEATED';
  baje.knowsDestination = false;
  baje.fareReady = false;
  baje.farePaid = false;
  baje.assisted = false;

  s.khalasiX = baje.x;
  const trustStart = s.driver.trust;
  interactNearestPassenger(s);
  assert.equal(baje.knowsDestination, true, 'First interaction guides confused rider in-world');
  assert.equal(s.selectedPassengerId, null, 'Guiding opens no popup');
  assert.ok(s.driver.trust >= trustStart);

  // Clear cooldown and interact again to assist elderly rider
  baje.interactCooldown = 0;
  interactNearestPassenger(s);
  assert.equal(baje.assisted, true, 'Second interaction assists elderly passenger in-world');
  assert.equal(s.selectedPassengerId, null, 'Assisting opens no popup');
  assert.ok(
    s.interactionEffects.some((fx) => fx.kind === 'help_thanks'),
    'Helping creates a warm visual feedback effect'
  );
});

test('M2-7: Stop request acknowledgement works directly via E and safe departure waits for doorway transfers', () => {
  const s = makePlayingState();
  const p = s.passengers[0];
  p.farePaid = true;
  p.fareReady = false;
  p.wantsExit = true;
  p.lifecycle = 'EXIT_REQUESTED';

  // Start cruising
  slapRoofAction(s);
  assert.equal(s.atStop, false);
  assert.equal(s.stopRequested, false);

  // Stand near passenger requesting a stop and press E
  s.khalasiX = p.x;
  interactNearestPassenger(s);
  assert.equal(s.stopRequested, true, 'Interacting with stop-requesting rider signals driver');
  assert.equal(s.selectedPassengerId, null, 'No popup needed to acknowledge a stop request');

  // Arrive at stop and simulate an active boarding passenger in the doorway
  s.atStop = true;
  s.busSpeed = 0;
  s.stopRequested = false;
  const boarder = boardPassenger(s, {
    archetype: 'college_boy',
    pickyAboutCrowd: false,
  });
  assert.ok(boarder);
  boarder.state = 'boarding';
  boarder.lifecycle = 'BOARDING';

  assert.equal(hasActiveDoorwayTransfer(s), true);
  slapRoofAction(s);
  assert.equal(
    s.atStop,
    true,
    'Bus must NOT depart while a passenger is actively boarding or exiting'
  );
});

test('M2-8: Interaction proximity, cancellation, walking away, and click-to-approach', () => {
  const s = makePlayingState();
  const p = s.passengers[0];
  p.fareReady = true;
  p.farePaid = false;
  p.trueFare = 35;
  p.tenderedNote = 100;

  // Open Cash Pouch when standing next to passenger
  s.khalasiX = p.x;
  interactNearestPassenger(s);
  assert.equal(s.selectedPassengerId, p.id);

  // Explicit cancellation closes Cash Pouch without charging cash
  const cashBefore = s.cash;
  cancelPassengerInteraction(s);
  assert.equal(s.selectedPassengerId, null);
  assert.equal(s.cash, cashBefore);

  // Re-open, then walk away beyond reach -> Cash Pouch closes automatically
  p.interactCooldown = 0;
  interactNearestPassenger(s);
  assert.equal(s.selectedPassengerId, p.id);
  for (let i = 0; i < 40; i++) {
    moveKhalasiByInput(s, 1, 0.05);
  }
  assert.equal(
    s.selectedPassengerId,
    null,
    'Walking away from passenger automatically closes the Cash Pouch'
  );

  // Clicking a distant passenger walks smoothly toward them rather than opening instantly
  const pFar = s.passengers[0];
  s.khalasiX = 620;
  walkToPassenger(s, pFar.id);
  assert.equal(s.selectedPassengerId, null);
  assert.equal(s.pendingInteractPassengerId, pFar.id);
});

test('M2-9: GameManager resolveUnderpayment emits EventBus events and preserves passenger lifecycle', () => {
  const mgr = new GameManager();
  mgr.startCurrent(true);
  const s = mgr.state;

  const events: string[] = [];
  mgr.events.on('FARE_RECEIVED', () => events.push('FARE_RECEIVED'));
  mgr.events.on('PASSENGER_EXITED', () => events.push('PASSENGER_EXITED'));

  const p = s.passengers[0];
  p.fareReady = true;
  p.farePaid = false;
  p.trueFare = 35;
  p.tenderedNote = 20;
  p.underpaid = true;
  p.stopsRemaining = 1;
  p.midRouteStopProgress = null;

  const res = mgr.resolveUnderpayment(p.id, 'request_balance');
  assert.equal(res.ok, true);
  assert.ok(events.includes('FARE_RECEIVED'));

  // Confirm autonomous lifecycle still completes cleanly after fare interaction
  mgr.slapRoof();
  s.busSpeed = 1;
  s.segmentProgress = 0.99;
  for (let i = 0; i < 180; i++) {
    mgr.step(0.05);
    if (!s.passengers.some((x) => x.id === p.id)) break;
  }
  assert.ok(
    !s.passengers.some((x) => x.id === p.id),
    'Passenger autonomously exits and completes journey after Milestone 2 fare flow'
  );
  assert.ok(events.includes('PASSENGER_EXITED'));
});

test('M2-10: Primary Devanagari Nepali dialogue is used across callouts, fare prompts, and passengers', () => {
  const s = makePlayingState();
  const hasDevanagari = (text: string | null) =>
    typeof text === 'string' && /[\u0900-\u097F]/.test(text);

  callOutToStreet(s);
  assert.equal(
    hasDevanagari(s.khalasiSpeech),
    true,
    `Expected Devanagari callout speech, got: ${s.khalasiSpeech}`
  );

  const p = s.passengers[0];
  p.fareReady = false;
  p.farePaid = false;
  p.knowsDestination = true;
  p.needsSeatHelp = false;
  p.sittingWrongSeat = false;
  s.khalasiX = p.x;
  interactNearestPassenger(s);
  assert.equal(
    hasDevanagari(s.khalasiSpeech),
    true,
    `Expected Devanagari fare ask speech, got: ${s.khalasiSpeech}`
  );
});
