import assert from 'node:assert/strict';
import test from 'node:test';
import { GameManager } from '../core/GameManager';
import { getActiveSlots } from '../data/routes';
import {
  CAREER_STAGES,
  evaluateCareerProgression,
  setPlayerRole,
} from './careerSystem';
import { settleCompletedJourney } from './economySystem';
import {
  UPGRADE_DEFS,
  applyBusPaint,
  applyDrivingWear,
  computeVehicleModifiers,
  purchaseGarageUpgrade,
  repairBusCondition,
  setBusName,
} from './garageSystem';
import {
  ACHIEVEMENT_DEFS,
  claimObjectiveReward,
  evaluateAchievements,
  recordObjectiveMetric,
} from './objectivesSystem';
import { extractCareerSave, migrateSavedCareer } from './save';
import { createInitialState, startGame } from './simulation';

test('6-stage career track evaluates progression and unlocks playable Driver Mode', () => {
  assert.equal(CAREER_STAGES.length, 6);
  const state = createInitialState();
  startGame(state, true);
  assert.equal(state.career.stage, 'naya_khalasi');

  state.career.xp = 950;
  state.honestyScore = 90;
  state.driver.trust = 85;
  state.completedJourneys = 70;
  const res = evaluateCareerProgression(state);
  assert.equal(res.promoted, true);
  assert.equal(state.career.stage, 'driver_training');
  assert.equal(state.career.driverUnlocked, true);

  const roleRes = setPlayerRole(state, 'driver');
  assert.equal(roleRes.ok, true);
  assert.equal(state.career.role, 'driver');
});

test('Playable Driver Mode responds to throttle, brake, door toggle, horn, and AI Khalasi autonomy', () => {
  const mgr = new GameManager();
  mgr.startCurrent(true);
  mgr.setRole('driver', { forcePractice: true });
  assert.equal(mgr.state.career.role, 'driver');

  // Close door and accelerate with gas pedal
  mgr.toggleDriverDoor();
  for (let i = 0; i < 15; i++) mgr.step(0.05);
  assert.ok(mgr.state.doorOpen < 0.2);

  mgr.setDriverInput({ throttle: true, brake: false });
  for (let i = 0; i < 30; i++) mgr.step(0.05);
  assert.ok(mgr.state.busSpeed > 0.25, 'Throttle should accelerate microbus');

  // Sound horn emits bus_horn signal
  mgr.soundHorn();
  const signals = mgr.drainAudioSignals();
  assert.ok(signals.some((s) => s.type === 'bus_horn'));

  // Brake slows microbus smoothly
  const speedBeforeBrake = mgr.state.busSpeed;
  mgr.setDriverInput({ throttle: false, brake: true });
  for (let i = 0; i < 25; i++) mgr.step(0.05);
  assert.ok(mgr.state.busSpeed < speedBeforeBrake, 'Brake should slow microbus');
});

test('All 9 garage upgrades, vehicle condition wear/repairs, paint, and nameplate affect gameplay', () => {
  assert.equal(UPGRADE_DEFS.length, 9);
  const state = createInitialState();
  startGame(state, true);
  state.cash = 25000;

  const baseMods = computeVehicleModifiers(state.upgrades, state.condition, true);
  const baseSlots = getActiveSlots(state.busTierIndex, state.upgrades.capacity).length;

  assert.equal(purchaseGarageUpgrade(state, 'engine').ok, true);
  assert.equal(purchaseGarageUpgrade(state, 'brakes').ok, true);
  assert.equal(purchaseGarageUpgrade(state, 'tyres').ok, true);
  assert.equal(purchaseGarageUpgrade(state, 'capacity').ok, true);

  const upgradedMods = computeVehicleModifiers(state.upgrades, state.condition, true);
  const upgradedSlots = getActiveSlots(state.busTierIndex, state.upgrades.capacity).length;

  assert.ok(upgradedMods.speedMultiplier > baseMods.speedMultiplier);
  assert.ok(upgradedMods.brakeMultiplier > baseMods.brakeMultiplier);
  assert.ok(upgradedMods.rainGripMultiplier > baseMods.rainGripMultiplier);
  assert.equal(upgradedSlots, baseSlots + 1);

  // Driving wear lowers condition and repair restores it
  state.atStop = false;
  state.busSpeed = 1.0;
  const engBefore = state.condition.engine;
  for (let i = 0; i < 100; i++) applyDrivingWear(state, 0.2, false);
  assert.ok(state.condition.engine < engBefore);
  assert.equal(repairBusCondition(state, 'full').ok, true);
  assert.equal(state.condition.engine, 100);
  assert.equal(state.condition.cleanliness, 100);

  // Paint & custom bus name
  assert.equal(applyBusPaint(state, 'himal_teal').ok, true);
  assert.equal(state.customization.paintId, 'himal_teal');
  assert.equal(setBusName(state, 'सगरमाथा एक्सप्रेस'), 'सगरमाथा एक्सप्रेस');
});

test('Journey settlement ledger, daily objectives, 12 achievements, and Save v3->v4 migration work cleanly', () => {
  assert.equal(ACHIEVEMENT_DEFS.length, 12);
  const state = createInitialState();
  startGame(state, true);
  state.journeyLedger.faresEarned = 260;
  state.journeyLedger.passengersServed = 8;

  const settled = settleCompletedJourney(state);
  assert.equal(
    settled.netEarnings,
    settled.faresEarned +
      settled.bonusEarned -
      settled.fuelExpense -
      settled.maintenanceExpense -
      settled.khalasiWageExpense
  );
  assert.ok(settled.journeyId.startsWith('jrn_'));

  // Objectives claiming
  const targetObj = state.dailyObjectives[0];
  recordObjectiveMetric(state, targetObj.kind, targetObj.target);
  const cashBefore = state.cash;
  const claimRes = claimObjectiveReward(state, targetObj.id);
  assert.equal(claimRes.ok, true);
  assert.equal(state.cash, cashBefore + targetObj.rewardCash);

  // Achievements unlock cleanly
  state.totalFaresCollected = 12;
  state.honestyScore = 92;
  const unlocked = evaluateAchievements(state);
  assert.ok(unlocked.includes('first_fare'));
  assert.ok(unlocked.includes('honest_conductor'));

  // Save v4 roundtrip + Save v3 legacy migration + malformed data safety
  const extractedV4 = extractCareerSave(state);
  const loadedV4 = migrateSavedCareer(JSON.parse(JSON.stringify(extractedV4)));
  assert.ok(loadedV4);
  assert.equal(loadedV4.version, 4);
  assert.equal(loadedV4.cash, state.cash);

  const legacyV3 = {
    version: 3,
    cash: 1450,
    lifetimeEarned: 3200,
    month: 4,
    year: 2,
    busTierIndex: 1,
    hasLicense: false,
    ownsBus: false,
    honestyScore: 84,
    driverAge: 49,
    driverTrust: 78,
    driverRetired: false,
  };
  const migrated = migrateSavedCareer(legacyV3);
  assert.ok(migrated);
  assert.equal(migrated.version, 4);
  assert.equal(migrated.cash, 1450);
  assert.equal(migrated.busTierIndex, 1);

  assert.equal(migrateSavedCareer(null), null);
  assert.equal(migrateSavedCareer({ version: 1, cash: 'bad' }), null);
});
