import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyStreakClaim,
  previewStreak,
  rewardForStreak,
  STREAK_REWARDS,
  type StreakData,
} from './streak.ts';

const d = (s: string) => new Date(`${s}T12:00:00Z`);
const fresh: StreakData = { lastDay: '', streak: 0, best: 0, totalDays: 0 };

describe('daily streak', () => {
  it('first play starts a streak at day 1', () => {
    const p = previewStreak(fresh, d('2026-12-15'));
    assert.equal(p.claimable, true);
    assert.equal(p.nextStreak, 1);
    assert.equal(p.reward, STREAK_REWARDS[0]);
  });

  it('consecutive days grow the streak and reward', () => {
    let s = applyStreakClaim(fresh, d('2026-12-15'));
    s = applyStreakClaim(s, d('2026-12-16'));
    s = applyStreakClaim(s, d('2026-12-17'));
    assert.equal(s.streak, 3);
    assert.equal(s.best, 3);
    assert.equal(s.totalDays, 3);
    assert.equal(previewStreak(s, d('2026-12-18')).reward, STREAK_REWARDS[3]);
  });

  it('cannot claim twice in one day', () => {
    const s = applyStreakClaim(fresh, d('2026-12-15'));
    const p = previewStreak(s, d('2026-12-15'));
    assert.equal(p.claimable, false);
    assert.equal(applyStreakClaim(s, d('2026-12-15')), s);
  });

  it('missing a day resets the streak but keeps best', () => {
    let s = applyStreakClaim(fresh, d('2026-12-15'));
    s = applyStreakClaim(s, d('2026-12-16'));
    const p = previewStreak(s, d('2026-12-19'));
    assert.equal(p.activeStreak, 0);
    assert.equal(p.nextStreak, 1);
    const after = applyStreakClaim(s, d('2026-12-19'));
    assert.equal(after.streak, 1);
    assert.equal(after.best, 2);
  });

  it('reward cycles every 7 days', () => {
    assert.equal(rewardForStreak(7), STREAK_REWARDS[6]);
    assert.equal(rewardForStreak(8), STREAK_REWARDS[0]);
  });
});
