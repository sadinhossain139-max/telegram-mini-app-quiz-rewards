import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdStatus,
  DAILY_REWARDED_AD_CAP,
  DEFAULT_AD_COOLDOWN_SECONDS,
  validateAdClaim,
} from './ads';

test('enforces daily rewarded ad cap of 12 per UTC day', () => {
  const now = new Date('2026-12-02T12:00:00.000Z');
  const status = computeAdStatus({
    dailyRewardedCount: DAILY_REWARDED_AD_CAP,
    lastRewardedAdAt: new Date('2026-12-02T11:00:00.000Z'),
    doubledCheckInToday: false,
    now,
  });

  assert.equal(status.canWatchRewardedAd, false);
  assert.equal(status.dailyRewardedCap, 12);

  const claim = validateAdClaim({
    placement: 'ENERGY_REFILL',
    adType: 'REWARD',
    dailyRewardedCount: DAILY_REWARDED_AD_CAP,
    lastRewardedAdAt: new Date('2026-12-02T11:00:00.000Z'),
    doubledCheckInToday: false,
    checkedInToday: true,
    now,
  });

  assert.equal(claim.ok, false);
  if (!claim.ok) {
    assert.equal(claim.status, 429);
    assert.match(claim.error, /12\/day/);
  }
});

test('enforces 45-second cooldown between rewarded ad claims', () => {
  const lastAdAt = new Date('2026-12-02T12:00:00.000Z');
  const duringCooldown = new Date('2026-12-02T12:00:20.000Z'); // 20s elapsed -> 25s left
  const afterCooldown = new Date('2026-12-02T12:00:46.000Z'); // 46s elapsed -> 0s left

  const blocked = validateAdClaim({
    placement: 'QUIZ_HINT',
    adType: 'REWARD',
    dailyRewardedCount: 1,
    lastRewardedAdAt: lastAdAt,
    doubledCheckInToday: false,
    checkedInToday: true,
    cooldownSeconds: DEFAULT_AD_COOLDOWN_SECONDS,
    now: duringCooldown,
  });

  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.equal(blocked.status, 429);
    assert.equal(blocked.cooldownRemainingSeconds, 25);
  }

  const allowed = validateAdClaim({
    placement: 'QUIZ_HINT',
    adType: 'REWARD',
    dailyRewardedCount: 1,
    lastRewardedAdAt: lastAdAt,
    doubledCheckInToday: false,
    checkedInToday: true,
    cooldownSeconds: DEFAULT_AD_COOLDOWN_SECONDS,
    now: afterCooldown,
  });

  assert.equal(allowed.ok, true);
});

test('enforces once-per-day CHECKIN_DOUBLE only after checking in today', () => {
  const now = new Date('2026-12-02T12:00:00.000Z');

  const notCheckedIn = validateAdClaim({
    placement: 'CHECKIN_DOUBLE',
    adType: 'REWARD',
    dailyRewardedCount: 0,
    lastRewardedAdAt: null,
    doubledCheckInToday: false,
    checkedInToday: false,
    now,
  });
  assert.equal(notCheckedIn.ok, false);
  if (!notCheckedIn.ok) {
    assert.equal(notCheckedIn.status, 400);
  }

  const firstDouble = validateAdClaim({
    placement: 'CHECKIN_DOUBLE',
    adType: 'REWARD',
    dailyRewardedCount: 0,
    lastRewardedAdAt: null,
    doubledCheckInToday: false,
    checkedInToday: true,
    now,
  });
  assert.equal(firstDouble.ok, true);

  const secondDouble = validateAdClaim({
    placement: 'CHECKIN_DOUBLE',
    adType: 'REWARD',
    dailyRewardedCount: 1,
    lastRewardedAdAt: new Date('2026-12-02T11:00:00.000Z'),
    doubledCheckInToday: true,
    checkedInToday: true,
    now,
  });
  assert.equal(secondDouble.ok, false);
  if (!secondDouble.ok) {
    assert.equal(secondDouble.status, 400);
    assert.match(secondDouble.error, /already doubled/i);
  }
});

test('allows TASK_BONUS with adType TASK without rewarded cooldown block', () => {
  const now = new Date('2026-12-02T12:00:10.000Z');
  const res = validateAdClaim({
    placement: 'TASK_BONUS',
    adType: 'TASK',
    dailyRewardedCount: DAILY_REWARDED_AD_CAP,
    lastRewardedAdAt: new Date('2026-12-02T12:00:00.000Z'),
    doubledCheckInToday: false,
    checkedInToday: false,
    now,
  });
  assert.equal(res.ok, true);
});
