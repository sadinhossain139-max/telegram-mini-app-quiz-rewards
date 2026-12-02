import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEnergySync,
  ENERGY_REFILL_INTERVAL_MS,
  MAX_ENERGY,
} from './energy';

test('does not regenerate energy before a full hour has elapsed', () => {
  const lastRefill = new Date('2026-12-02T10:00:00.000Z');
  const now = new Date('2026-12-02T10:59:59.000Z');
  const res = computeEnergySync(2, lastRefill, now);
  assert.equal(res.changed, false);
  assert.equal(res.energy, 2);
  assert.equal(res.lastEnergyRefillAt.getTime(), lastRefill.getTime());
});

test('regenerates +1 energy per full hour and preserves partial hour progress', () => {
  const lastRefill = new Date('2026-12-02T10:00:00.000Z');
  const now = new Date('2026-12-02T12:30:00.000Z'); // 2.5 hours later
  const res = computeEnergySync(1, lastRefill, now);
  assert.equal(res.changed, true);
  assert.equal(res.energy, 3);
  assert.equal(
    res.lastEnergyRefillAt.getTime(),
    lastRefill.getTime() + 2 * ENERGY_REFILL_INTERVAL_MS
  );
});

test('caps regenerated energy at MAX_ENERGY (5) and sets refill timestamp to now', () => {
  const lastRefill = new Date('2026-12-02T01:00:00.000Z');
  const now = new Date('2026-12-02T10:15:00.000Z');
  const res = computeEnergySync(2, lastRefill, now);
  assert.equal(res.changed, true);
  assert.equal(res.energy, MAX_ENERGY);
  assert.equal(res.lastEnergyRefillAt.getTime(), now.getTime());
});

test('does not modify user already at max energy', () => {
  const lastRefill = new Date('2026-12-02T08:00:00.000Z');
  const now = new Date('2026-12-02T12:00:00.000Z');
  const res = computeEnergySync(MAX_ENERGY, lastRefill, now);
  assert.equal(res.changed, false);
  assert.equal(res.energy, MAX_ENERGY);
});
