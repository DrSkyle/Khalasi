import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveDynamicEvent, stepDynamicEvents, triggerDynamicEvent } from './eventSystem';
import {
  computeVehicleModifiers,
  createInitialCondition,
  createInitialUpgrades,
} from './garageSystem';
import {
  boardPassenger,
  buyChiyaBreak,
  callOutToStreet,
  createInitialState,
  getComboMultiplier,
  handBackChange,
  needsCashPouch,
  needsStudentCardCheck,
  resolveStudentCard,
  slapRoofAction,
  startGame,
  stepSimulation,
} from './simulation';
import { CURRENT_BS_YEAR, isStudentCardLegit } from './studentCardSystem';

test('Student ID card inspection: valid accept, expired/fake reject bonus, valid reject penalty', () => {
  const s = createInitialState();
  startGame(s, true);

  const pax = boardPassenger(s, {
    archetype: 'college_boy',
    forceFareReady: true,
    forceStudentCard: true,
  });
  assert.ok(pax);
  assert.ok(pax.studentCard);
  assert.equal(needsStudentCardCheck(pax), true);
  assert.equal(needsCashPouch(pax), false);

  // Force a valid card and accept discount
  pax.studentCard = {
    studentName: 'सन्देश',
    collegeName: 'Tri-Chandra Multiple Campus',
    validUntilBS: CURRENT_BS_YEAR + 1,
    issueReason: 'valid',
    stampText: 'TU OFFICIAL SEAL',
    discountFare: 15,
    fullFare: 30,
    inspected: false,
  };
  assert.equal(isStudentCardLegit(pax.studentCard), true);
  const cashBefore = s.cash;
  const res1 = resolveStudentCard(s, pax.id, 'accept_discount');
  assert.equal(res1.ok, true);
  assert.equal(res1.wasLegit, true);
  assert.equal(res1.earned, 15);
  assert.equal(s.cash, cashBefore + 15);
  assert.equal(s.comboStreak, 1);

  // Expired 2076 B.S. card rejected for Sharp-Eye Bonus
  const fakePax = boardPassenger(s, {
    archetype: 'college_girl',
    forceFareReady: true,
    forceStudentCard: true,
  })!;
  fakePax.studentCard = {
    studentName: 'कृति',
    collegeName: 'Patan Multiple Campus',
    validUntilBS: 2076,
    issueReason: 'expired',
    stampText: 'TU OFFICIAL SEAL',
    discountFare: 15,
    fullFare: 30,
    inspected: false,
  };
  assert.equal(isStudentCardLegit(fakePax.studentCard), false);
  const res2 = resolveStudentCard(s, fakePax.id, 'reject_full');
  assert.equal(res2.ok, true);
  assert.equal(res2.caughtFake, true);
  assert.ok(res2.earned >= 50);
  assert.equal(s.comboStreak, 2);

  // Wrongly rejecting a valid card penalizes honesty & resets combo
  const honestPax = boardPassenger(s, {
    archetype: 'college_boy',
    forceFareReady: true,
    forceStudentCard: true,
  })!;
  honestPax.studentCard = {
    studentName: 'रोहन',
    collegeName: 'Amrit Science Campus (ASCOL)',
    validUntilBS: CURRENT_BS_YEAR + 2,
    issueReason: 'valid',
    stampText: 'TU OFFICIAL SEAL',
    discountFare: 15,
    fullFare: 30,
    inspected: false,
  };
  const honestyBefore = s.honestyScore;
  const res3 = resolveStudentCard(s, honestPax.id, 'reject_full');
  assert.equal(res3.ok, true);
  assert.equal(res3.caughtFake, false);
  assert.ok(s.honestyScore < honestyBefore);
  assert.equal(s.comboStreak, 0);
});

test('Voice stamina drains on call-outs, NEVER auto-refills, blocks when hoarse, and restores with Chiya', () => {
  const s = createInitialState();
  startGame(s, true);
  assert.equal(s.voiceStamina, 100);

  s.shoutBeat = 0.5; // off the beat: full voice cost
  callOutToStreet(s);
  assert.equal(s.voiceStamina, 82);

  // Stepping simulation MUST NOT auto-refill voice stamina
  for (let i = 0; i < 60; i++) stepSimulation(s, 0.05);
  assert.equal(s.voiceStamina, 82);

  s.callCooldown = 0;
  s.voiceStamina = 8;
  const hoarseRes = callOutToStreet(s);
  assert.equal(hoarseRes.called, false);
  assert.ok(hoarseRes.reason.toLowerCase().includes('chiya'));

  // Broke emergency water sip prevents softlock
  s.cash = 10;
  const water = buyChiyaBreak(s);
  assert.equal(water.ok, true);
  assert.equal(s.voiceStamina, 35);

  // Regular Masala Chiya restores 100% + 35s boost
  s.cash = 100;
  const chiya = buyChiyaBreak(s);
  assert.equal(chiya.ok, true);
  assert.equal(s.cash, 75);
  assert.equal(s.voiceStamina, 100);
  assert.equal(s.chiyaBoostTimer, 35);
});

test('Calling out pulls all waiting sidewalk commuters at once, awards hustle bonus, and speeds up onboard fares', () => {
  const s = createInitialState();
  startGame(s, false);
  s.passengers[1].fareReady = false;
  s.passengers[1].fareWaitTimer = 15;
  // Add a second waiting commuter along the sidewalk
  const w1 = s.curbCommuters.find((c) => c.intent === 'waiting_for_route')!;
  const w2 = { ...w1, id: 'ped_extra', x: 860 };
  s.curbCommuters.push(w2);

  const cashBefore = s.cash;
  s.shoutBeat = 0.15; // a "good" shout pays the base hustle bonus
  const res = callOutToStreet(s);
  assert.equal(res.called, true);
  assert.equal(w1.intent, 'boarding');
  assert.equal(w2.intent, 'boarding');
  assert.equal(s.cash, cashBefore + 20);
  assert.ok(s.passengers[1].fareWaitTimer <= 9.1);
});

test('Rhythm shouting: perfect beats are cheap and combo for bonus, misses are costly and pay half', () => {
  const mk = () => {
    const s = createInitialState();
    startGame(s, false);
    return s;
  };

  // Perfect: low voice cost, short cooldown, combo grows
  const a = mk();
  a.shoutBeat = 0.01;
  const cashA = a.cash;
  callOutToStreet(a);
  assert.equal(a.shoutResult?.kind, 'perfect');
  assert.equal(a.shoutCombo, 1);
  assert.equal(a.voiceStamina, 95);
  assert.ok(a.callCooldown < 1);
  assert.ok(a.cash > cashA);

  // Second perfect keeps the combo and multiplies the payout
  a.callCooldown = 0;
  a.shoutBeat = 0.995;
  callOutToStreet(a);
  assert.equal(a.shoutCombo, 2);

  // Miss: full voice cost, long cooldown, combo broken
  const b = mk();
  b.shoutCombo = 3;
  b.shoutBeat = 0.5;
  callOutToStreet(b);
  assert.equal(b.shoutResult?.kind, 'miss');
  assert.equal(b.shoutCombo, 0);
  assert.equal(b.voiceStamina, 82);
  assert.ok(b.callCooldown > 2);
});

test('Fast-Service Combo multiplier scales cleanly and pays bonus tips on streak >= 2', () => {
  assert.equal(getComboMultiplier(0), 1);
  assert.equal(getComboMultiplier(1), 1);
  assert.equal(getComboMultiplier(2), 1.25);
  assert.equal(getComboMultiplier(4), 1.5);
  assert.equal(getComboMultiplier(6), 1.75);
  assert.equal(getComboMultiplier(8), 2);
  assert.equal(getComboMultiplier(20), 2);

  const s = createInitialState();
  startGame(s, true);
  s.comboStreak = 3;
  s.comboTimer = 15;
  const p = s.passengers[0];
  p.fareReady = true;
  p.farePaid = false;
  p.trueFare = 40;
  p.tenderedNote = 100;

  const cashBefore = s.cash;
  const res = handBackChange(s, p.id, 60);
  assert.equal(res.ok, true);
  assert.equal(s.comboStreak, 4);
  assert.equal(res.kept, 60);
  assert.equal(s.cash, cashBefore + 60);

  s.comboTimer = 0.02;
  stepSimulation(s, 0.05);
  assert.equal(s.comboStreak, 0);
});

test('Traffic Police Checkpoints reward quick roof-slap pass and fine on timeout', () => {
  const s = createInitialState();
  startGame(s, true);
  s.cash = 500;

  const evt = triggerDynamicEvent(s, 'traffic_police_check');
  assert.ok(evt);
  assert.equal(evt.urgent, true);

  slapRoofAction(s);
  assert.equal(s.dynamicEvents.active, null);
  assert.equal(s.cash, 545);
  assert.equal(s.comboStreak, 1);

  const evt2 = triggerDynamicEvent(s, 'traffic_police_check');
  assert.ok(evt2);
  const expectedFine = evt2.costCash ?? 350;
  const cashBeforeTimeout = s.cash;
  stepDynamicEvents(s, 10);
  assert.equal(s.dynamicEvents.active, null);
  assert.equal(s.cash, cashBeforeTimeout - expectedFine);
  assert.equal(s.comboStreak, 0);
});

test('Rival Microbus 3-shout showdown and Real Kathmandu Drama events resolve cleanly', () => {
  const s = createInitialState();
  startGame(s, true);
  const cashBefore = s.cash;

  const race = triggerDynamicEvent(s, 'rival_microbus_race');
  assert.ok(race);
  assert.equal(race.shoutTarget, 3);

  callOutToStreet(s);
  assert.equal(s.dynamicEvents.active?.shoutCount, 1);
  callOutToStreet(s);
  assert.equal(s.dynamicEvents.active?.shoutCount, 2);
  callOutToStreet(s);
  assert.equal(s.dynamicEvents.active, null);
  assert.equal(s.cash, cashBefore + 55);
  assert.equal(s.comboStreak, 1);

  for (const kind of [
    'pickpocket_alert',
    'drunk_uncle_mahila',
    'tourist_foreign_cash',
    'tarkari_sack_aisle',
  ] as const) {
    const e = triggerDynamicEvent(s, kind);
    assert.ok(e);
    const res = resolveDynamicEvent(s, 'primary');
    assert.equal(res.ok, true);
    assert.equal(s.dynamicEvents.active, null);
  }
});

test('Garage upgrades meaningfully boost performance while worn buses lose speed and curb appeal', () => {
  const baseUpgrades = createInitialUpgrades();
  const maxedUpgrades = {
    ...baseUpgrades,
    engine: 3,
    brakes: 3,
    capacity: 3,
    interior: 3,
    exterior: 3,
  };

  const wornMods = computeVehicleModifiers(
    baseUpgrades,
    { ...createInitialCondition(), engine: 20, brakes: 30, cleanliness: 25 },
    false
  );
  const maxedMods = computeVehicleModifiers(
    maxedUpgrades,
    { ...createInitialCondition(), engine: 100, brakes: 100, cleanliness: 100 },
    false
  );

  assert.ok(wornMods.speedMultiplier < 0.75);
  assert.ok(wornMods.curbAttractionBonus < 0);
  assert.ok(maxedMods.speedMultiplier > 1.3);
  assert.equal(maxedMods.comfortFareBonus, 18);
  assert.ok(maxedMods.curbAttractionBonus > 0.4);
});
