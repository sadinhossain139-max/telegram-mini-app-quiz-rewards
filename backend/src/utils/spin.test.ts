import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AD_SPINS_MAX,
  computeSpinAvailability,
  FREE_SPINS_MAX,
  pickWeightedSliceIndex,
  SPIN_SLICES,
  validateSpinAttempt,
} from './spin';

test('enforces daily free spin limit (2/day) and ad spin limit (5/day)', () => {
  assert.equal(validateSpinAttempt(false, 0, 0).ok, true);
  assert.equal(validateSpinAttempt(false, 1, 0).ok, true);

  const freeExhausted = validateSpinAttempt(false, FREE_SPINS_MAX, 0);
  assert.equal(freeExhausted.ok, false);
  if (!freeExhausted.ok) {
    assert.equal(freeExhausted.error, 'No free spins remaining today');
  }

  assert.equal(validateSpinAttempt(true, FREE_SPINS_MAX, 0).ok, true);
  assert.equal(validateSpinAttempt(true, FREE_SPINS_MAX, 4).ok, true);

  const adExhausted = validateSpinAttempt(true, FREE_SPINS_MAX, AD_SPINS_MAX);
  assert.equal(adExhausted.ok, false);
  if (!adExhausted.ok) {
    assert.equal(adExhausted.error, 'No ad spins remaining today');
  }
});

test('computes remaining spin availability clamped at 0', () => {
  const avail = computeSpinAvailability(3, 6);
  assert.equal(avail.freeSpinsLeft, 0);
  assert.equal(avail.adSpinsLeft, 0);
});

test('weighted slice selection maps boundaries to expected slices', () => {
  assert.equal(SPIN_SLICES.length, 8);
  assert.equal(pickWeightedSliceIndex(0), 0); // 10 pts (0..25%)
  assert.equal(pickWeightedSliceIndex(0.24), 0);
  assert.equal(pickWeightedSliceIndex(0.26), 1); // 25 pts (25..47%)
  assert.equal(pickWeightedSliceIndex(0.999), 7); // 250 pts (98.5..100%)
});
