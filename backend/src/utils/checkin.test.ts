import test from 'node:test';
import assert from 'node:assert/strict';
import { CHECKIN_REWARDS, computeDailyCheckIn } from './checkin';

test('first-ever check-in starts at Day 1 with 20 points', () => {
  const now = new Date('2026-12-02T10:00:00.000Z');
  const res = computeDailyCheckIn(0, 0, null, now);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.nextStreak, 1);
    assert.equal(res.awardedPoints, 20);
    assert.equal(res.newPoints, 20);
    assert.equal(res.newLevel, 1);
  }
});

test('rejects duplicate check-in on the same UTC date', () => {
  const last = new Date('2026-12-02T00:05:00.000Z');
  const now = new Date('2026-12-02T23:55:00.000Z');
  const res = computeDailyCheckIn(20, 1, last, now);
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.error, 'Already checked in today');
  }
});

test('increments streak across Days 1-7 and cycles back to Day 1 after Day 7', () => {
  let points = 0;
  let streak = 0;
  let last: Date | null = null;

  for (let day = 1; day <= 8; day++) {
    const now = new Date(Date.UTC(2026, 11, day, 12, 0, 0));
    const res = computeDailyCheckIn(points, streak, last, now);
    assert.equal(res.ok, true);
    if (res.ok) {
      const expectedStreak = ((day - 1) % 7) + 1;
      assert.equal(res.nextStreak, expectedStreak);
      assert.equal(res.awardedPoints, CHECKIN_REWARDS[expectedStreak - 1]);
      points = res.newPoints;
      streak = res.nextStreak;
      last = now;
    }
  }

  // Sum of 7-day cycle (20+40+60+80+120+160+300 = 780) + Day 8 (20) = 800 -> Level 2
  assert.equal(points, 800);
  assert.equal(Math.floor(points / 500) + 1, 2);
});

test('resets streak to 1 if a UTC day was missed', () => {
  const last = new Date('2026-12-01T23:00:00.000Z');
  const now = new Date('2026-12-03T01:00:00.000Z');
  const res = computeDailyCheckIn(480, 4, last, now);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.nextStreak, 1);
    assert.equal(res.awardedPoints, 20);
    assert.equal(res.newPoints, 500);
    assert.equal(res.newLevel, 2);
  }
});
