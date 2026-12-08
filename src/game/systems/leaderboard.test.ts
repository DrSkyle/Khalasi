import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLocalFallbackRecord } from './leaderboardService';
import {
  sanitizeBusName,
  sanitizeDisplayName,
  sanitizePlayerId,
  sortLeaderboardRecords,
  validateJourneyReceipt,
  type LeaderboardPlayerRecord,
} from './leaderboardValidator';
import { createInitialState } from './simulation';

test('validateJourneyReceipt accepts genuine Kathmandu loop receipts and rejects tampered ones', () => {
  const validPayload = {
    journeyId: 'jrn_1710000000_1',
    playerId: 'plr_kathmandu_01',
    displayName: 'Bikash',
    busName: 'हिमाल यातायात',
    avatarColor: '#c45b3b',
    careerStage: 'anubhavi_khalasi',
    durationSec: 185,
    faresEarned: 420,
    bonusEarned: 220,
    fuelExpense: 40,
    maintenanceExpense: 20,
    khalasiWageExpense: 0,
    netEarnings: 580,
    passengersServed: 14,
    reputation: 84,
    completedAtMs: Date.now(),
  };

  const okRes = validateJourneyReceipt(validPayload);
  assert.equal(okRes.valid, true);
  assert.equal(okRes.sanitized?.netEarnings, 580);

  // Tampered net earnings arithmetic mismatch
  assert.equal(
    validateJourneyReceipt({ ...validPayload, netEarnings: 9999 }).valid,
    false
  );
  // Impossible speedhack duration
  assert.equal(
    validateJourneyReceipt({ ...validPayload, durationSec: 4 }).valid,
    false
  );
  // Negative fuel expense exploit
  assert.equal(
    validateJourneyReceipt({ ...validPayload, fuelExpense: -50, netEarnings: 670 }).valid,
    false
  );
  // Invalid playerId
  assert.equal(
    validateJourneyReceipt({ ...validPayload, playerId: '../bad' }).valid,
    false
  );
});

test('Sanitizers strip unsafe markup and sortLeaderboardRecords ranks all 7 categories accurately', () => {
  assert.equal(sanitizeDisplayName('<script>alert(1)</script> Ram '), 'scriptalert(1)script Ram');
  assert.equal(sanitizeBusName('  बा २ ख ४८२१  '), 'बा २ ख ४८२१');
  assert.equal(sanitizePlayerId('bad id!'), null);
  assert.equal(sanitizePlayerId('plr_valid_99'), 'plr_valid_99');

  const records: LeaderboardPlayerRecord[] = [
    {
      playerId: 'plr_alpha_01',
      displayName: 'Alpha',
      busName: 'Bus A',
      avatarColor: '#c45b3b',
      careerStage: 'naya_khalasi',
      careerRankOrder: 0,
      lifetimeNetEarnings: 1200,
      weeklyEarnings: 900,
      monthlyEarnings: 1200,
      completedJourneys: 3,
      successfulJourneys: 25,
      reputation: 92,
      lastUpdatedAt: 1000,
      weekKey: '2026-W50',
      monthKey: '2026-12',
    },
    {
      playerId: 'plr_beta_02',
      displayName: 'Beta',
      busName: 'Bus B',
      avatarColor: '#2f6f6d',
      careerStage: 'driver',
      careerRankOrder: 4,
      lifetimeNetEarnings: 4800,
      weeklyEarnings: 400,
      monthlyEarnings: 2000,
      completedJourneys: 12,
      successfulJourneys: 90,
      reputation: 78,
      lastUpdatedAt: 2000,
      weekKey: '2026-W50',
      monthKey: '2026-12',
    },
  ];

  assert.equal(sortLeaderboardRecords(records, 'lifetime_net_earnings')[0].playerId, 'plr_beta_02');
  assert.equal(sortLeaderboardRecords(records, 'weekly_earnings')[0].playerId, 'plr_alpha_01');
  assert.equal(sortLeaderboardRecords(records, 'monthly_earnings')[0].playerId, 'plr_beta_02');
  assert.equal(sortLeaderboardRecords(records, 'completed_journeys')[0].playerId, 'plr_beta_02');
  assert.equal(sortLeaderboardRecords(records, 'successful_journeys')[0].playerId, 'plr_beta_02');
  assert.equal(sortLeaderboardRecords(records, 'reputation')[0].playerId, 'plr_alpha_01');
  assert.equal(sortLeaderboardRecords(records, 'career_stage')[0].playerId, 'plr_beta_02');
});

test('Offline fallback builds honest local personal record without fake online players', () => {
  const state = createInitialState();
  state.lifetimeEarned = 940;
  const local = buildLocalFallbackRecord(state);
  assert.equal(local.playerId, state.profile.playerId);
  assert.equal(local.lifetimeNetEarnings, 940);
});
