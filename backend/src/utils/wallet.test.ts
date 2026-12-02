import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdminWithdrawTransition,
  isValidTonAddress,
  isValidTrc20Address,
  validateWalletAddress,
} from './wallet';

test('validates TON user-friendly (EQ/UQ/kQ) and raw (0:<64-hex>) addresses', () => {
  const validFriendly = 'EQ' + 'A'.repeat(46);
  const validUq = 'UQ' + 'aB12_-'.repeat(7) + 'abcd';
  const validRaw = '0:' + 'a1b2c3d4'.repeat(8);

  assert.equal(isValidTonAddress(validFriendly), true);
  assert.equal(isValidTonAddress(validUq), true);
  assert.equal(isValidTonAddress(validRaw), true);

  assert.equal(isValidTonAddress('0x1234567890abcdef'), false);
  assert.equal(isValidTonAddress('EQshort'), false);
  assert.equal(isValidTonAddress('0:nothex'), false);

  assert.equal(validateWalletAddress('TON', validFriendly).ok, true);
  assert.equal(validateWalletAddress('USDT_TON', validRaw).ok, true);
  assert.equal(validateWalletAddress('TON', 'invalid').ok, false);
});

test('validates TRON USDT_TRC20 addresses (starts with T, 34 base58 chars)', () => {
  const validTrc20 = 'T' + '9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
  assert.equal(validTrc20.length, 34);
  assert.equal(isValidTrc20Address(validTrc20), true);
  assert.equal(validateWalletAddress('USDT_TRC20', validTrc20).ok, true);

  // Invalid: wrong prefix, wrong length, or forbidden base58 chars (0, O, I, l)
  assert.equal(isValidTrc20Address('A' + '9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb'), false);
  assert.equal(isValidTrc20Address('Tshort'), false);
  assert.equal(isValidTrc20Address('T0OIl' + 'a'.repeat(29)), false);
});

test('admin status transition refunds points strictly on PENDING -> REJECTED', () => {
  const rejectPending = computeAdminWithdrawTransition('PENDING', 'REJECTED', 2500);
  assert.equal(rejectPending.ok, true);
  if (rejectPending.ok) {
    assert.equal(rejectPending.shouldRefund, true);
    assert.equal(rejectPending.refundAmount, 2500);
  }

  const approvePending = computeAdminWithdrawTransition('PENDING', 'APPROVED', 2500);
  assert.equal(approvePending.ok, true);
  if (approvePending.ok) {
    assert.equal(approvePending.shouldRefund, false);
    assert.equal(approvePending.refundAmount, 0);
  }

  const paidApproved = computeAdminWithdrawTransition('APPROVED', 'PAID', 2500);
  assert.equal(paidApproved.ok, true);
  if (paidApproved.ok) {
    assert.equal(paidApproved.shouldRefund, false);
  }

  // Cannot double-reject or modify PAID
  assert.equal(computeAdminWithdrawTransition('REJECTED', 'REJECTED', 2500).ok, false);
  assert.equal(computeAdminWithdrawTransition('PAID', 'REJECTED', 2500).ok, false);
});
