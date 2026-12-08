import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AISLE_MAX_X,
  AISLE_MIN_X,
  BusInterior,
  CABIN_DIMENSIONS,
  INTERACT_REACH,
} from '../bus/BusInterior';
import {
  BUS_TIERS,
  DOOR_POS,
  DRIVER_POS,
  FULL_BUS_SLOTS,
  KHALASI_POS,
} from '../data/routes';
import { EventBus } from './EventBus';
import { GameManager } from './GameManager';
import { SeededRandom, SimulationClock } from './SimulationClock';

test('EventBus: subscription, typed emission, FIFO ordering, multiple listeners, once, and safe unsubscribe', () => {
  const bus = new EventBus();
  const order: string[] = [];

  let unsubB: () => void = () => {};
  const unsubA = bus.on('FARE_RECEIVED', (payload) => {
    order.push(`A:${payload.amount}`);
    // Unsubscribe B mid-dispatch to verify safe cleanup during iteration
    unsubB();
  });
  unsubB = bus.on('FARE_RECEIVED', (payload) => {
    order.push(`B:${payload.amount}`);
  });
  const unsubC = bus.on('FARE_RECEIVED', (payload) => {
    order.push(`C:${payload.amount}`);
  });
  bus.once('FARE_RECEIVED', (payload) => {
    order.push(`ONCE:${payload.passengerId}`);
  });

  assert.equal(bus.listenerCount('FARE_RECEIVED'), 4);

  bus.emit('FARE_RECEIVED', {
    passengerId: 'pax_1',
    amount: 35,
    trueFare: 35,
    changeGiven: 15,
    shortage: 0,
  });

  // B was unsubscribed by A before running; A, C, and ONCE ran in FIFO order
  assert.deepEqual(order, ['A:35', 'C:35', 'ONCE:pax_1']);
  assert.equal(bus.listenerCount('FARE_RECEIVED'), 2);

  // Second emit: ONCE does not fire again
  order.length = 0;
  bus.emit('FARE_RECEIVED', {
    passengerId: 'pax_2',
    amount: 25,
    trueFare: 25,
    changeGiven: 0,
    shortage: 0,
  });
  assert.deepEqual(order, ['A:25', 'C:25']);

  // Unsubscribe remaining and clear
  unsubA();
  unsubC();
  assert.equal(bus.listenerCount(), 0);

  bus.on('DRIVER_DEPARTED', () => {
    order.push('departed');
  });
  assert.equal(bus.listenerCount('DRIVER_DEPARTED'), 1);
  bus.clear();
  assert.equal(bus.listenerCount(), 0);
});

test('SimulationClock & SeededRandom: deterministic sequences, pause/resume, fixed-step, and time scaling', () => {
  const rng1 = new SeededRandom(12345);
  const rng2 = new SeededRandom(12345);

  const seq1 = Array.from({ length: 12 }, () => rng1.next());
  const seq2 = Array.from({ length: 12 }, () => rng2.next());
  assert.deepEqual(seq1, seq2, 'Identical seeds must produce identical float sequences');

  rng1.reset();
  assert.equal(rng1.next(), seq1[0], 'Resetting seed replays exact sequence');

  for (let i = 0; i < 20; i++) {
    const val = rng1.int(2, 5);
    assert.ok(val >= 2 && val <= 5, 'int() stays within inclusive bounds');
  }

  // Clock fixed-step, pause/resume, and time scaling
  const clock = new SimulationClock({ seed: 99, fixedStepSeconds: 0.02, maxDeltaSeconds: 0.1 });
  let ticks = 0;
  const ran1 = clock.advanceFixed(0.05, () => {
    ticks += 1;
  });
  assert.equal(ran1, 2, '0.05s at 0.02s step runs 2 fixed ticks');
  assert.equal(ticks, 2);
  assert.ok(Math.abs(clock.getElapsedSeconds() - 0.04) < 1e-6);

  // Pause prevents advancement
  clock.pause();
  assert.equal(clock.isPaused(), true);
  assert.equal(clock.advanceFixed(0.1, () => { ticks += 1; }), 0);
  assert.equal(clock.consumeDelta(0.05), 0);
  assert.equal(ticks, 2);

  // Resume + 2x time scale
  clock.resume();
  clock.setTimeScale(2);
  const ran2 = clock.advanceFixed(0.03, () => {
    ticks += 1;
  });
  // Remainder was 0.01s + (0.03s * 2) = 0.07s -> 3 steps of 0.02s
  assert.equal(ran2, 3);
  assert.equal(ticks, 5);
  assert.equal(clock.getTotalFixedSteps(), 5);
});

test('BusInterior: exposes FULL_BUS_SLOTS coordinates, tiers, aisle bounds, anchors, and interaction positions consistently', () => {
  const interior = new BusInterior(0);

  // Anchors and dimensions align with routes.ts & renderer constants
  assert.deepEqual(interior.getDoorPosition(), DOOR_POS);
  assert.deepEqual(interior.getDriverPosition(), DRIVER_POS);
  assert.deepEqual(interior.getKhalasiSpawnPosition(), KHALASI_POS);
  assert.deepEqual(interior.getCabinDimensions(), CABIN_DIMENSIONS);
  assert.deepEqual(interior.getAisleBounds(), {
    minX: AISLE_MIN_X,
    maxX: AISLE_MAX_X,
    floorY: KHALASI_POS.y,
    interactReach: INTERACT_REACH,
  });

  // Tier 0 active slots match BUS_TIERS[0].seatCount + 6 standing
  const tier0Seats = interior.getSeats();
  const tier0Standing = interior.getStandingPositions();
  assert.equal(tier0Seats.length, BUS_TIERS[0].seatCount);
  assert.equal(tier0Standing.length, 6);
  assert.equal(interior.getAllSlots().length, FULL_BUS_SLOTS.length);

  // Every seat coordinate matches FULL_BUS_SLOTS identically
  for (const seat of tier0Seats) {
    const raw = FULL_BUS_SLOTS.find((s) => s.id === seat.id);
    assert.ok(raw, `Slot ${seat.id} exists in FULL_BUS_SLOTS`);
    assert.equal(seat.x, raw.x);
    assert.equal(seat.y, raw.y);
    assert.equal(seat.zone, raw.zone);
  }

  // Priority seat categories present
  assert.ok(interior.getSlotsByZone('buda').length >= 2);
  assert.ok(interior.getSlotsByZone('mahila').length >= 2);
  assert.ok(interior.getSlotsByZone('apanga').length >= 1);

  // Upgrading to top tier exposes all 18 seats
  interior.setBusTierIndex(BUS_TIERS.length - 1);
  assert.equal(interior.getSeats().length, BUS_TIERS[BUS_TIERS.length - 1].seatCount);

  // Aisle clamping and interaction position consistency
  assert.equal(interior.clampAisleX(10), AISLE_MIN_X);
  assert.equal(interior.clampAisleX(999), AISLE_MAX_X);
  const buda1Interact = interior.getInteractionPositionForSlot('s_buda_1');
  assert.deepEqual(buda1Interact, { x: AISLE_MIN_X, y: KHALASI_POS.y });
  assert.equal(interior.isWithinInteractReach(400, 440), true);
  assert.equal(interior.isWithinInteractReach(400, 500), false);
});

test('GameManager: coordinates clock, EventBus, BusInterior, and existing simulation lifecycle events', () => {
  const manager = new GameManager({ seed: 42 });
  const received: string[] = [];

  manager.events.on('PLAYER_INTERACTED', (e) => received.push(`interact:${e.targetKind}`));
  manager.events.on('PASSENGER_BOARDED', () => received.push('boarded'));
  manager.events.on('PASSENGER_SEATED', () => received.push('seated'));
  manager.events.on('FARE_RECEIVED', (e) => received.push(`fare:${e.amount}`));
  manager.events.on('DRIVER_DEPARTED', () => received.push('departed'));
  manager.events.on('DRIVER_ARRIVED', () => received.push('arrived'));

  manager.startCurrent(false);

  // Call out to the waiting pedestrian -> they walk to door, board, and walk to a seat
  const callRes = manager.callOut();
  assert.equal(callRes.called, true);
  for (let i = 0; i < 160; i++) manager.step(0.05);
  assert.ok(received.includes('interact:curb'));
  assert.ok(received.includes('boarded'));
  assert.ok(received.includes('seated'));

  // Pay Lama Tenzin's fare honestly via GameManager
  const monk = manager.state.passengers.find((p) => p.archetype === 'lama_monk')!;
  const trueChange = monk.tenderedNote - monk.trueFare;
  const fareRes = manager.handBackChange(monk.id, trueChange);
  assert.equal(fareRes.ok, true);
  assert.ok(received.includes(`fare:${monk.trueFare}`));

  // Slap roof to depart stop -> DRIVER_DEPARTED fires, then pull over -> DRIVER_ARRIVED fires
  manager.slapRoof();
  assert.ok(received.includes('departed'));

  manager.state.busSpeed = 1;
  manager.slapRoof(); // request stop mid-route
  for (let i = 0; i < 80; i++) manager.step(0.05);
  assert.ok(received.includes('arrived'));

  // Pause prevents stepping
  const elapsedBeforePause = manager.clock.getElapsedSeconds();
  manager.setPaused(true);
  assert.equal(manager.step(0.05), 0);
  assert.equal(manager.clock.getElapsedSeconds(), elapsedBeforePause);

  manager.dispose();
  assert.equal(manager.events.listenerCount(), 0);
});
