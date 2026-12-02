import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInviteLink,
  calculateReferralCommission,
  parseClaimedMilestones,
} from './referral';

test('calculates 10% referral commission floored to integer', () => {
  assert.equal(calculateReferralCommission(0), 0);
  assert.equal(calculateReferralCommission(-50), 0);
  assert.equal(calculateReferralCommission(9), 0);
  assert.equal(calculateReferralCommission(10), 1);
  assert.equal(calculateReferralCommission(15), 1);
  assert.equal(calculateReferralCommission(40), 4);
  assert.equal(calculateReferralCommission(250), 25);
});

test('builds Telegram Mini App referral invite link cleanly', () => {
  assert.equal(
    buildInviteLink('@YourQuizBot', 'app', '123456789'),
    'https://t.me/YourQuizBot/app?startapp=ref_123456789'
  );
});

test('parses claimedMilestones JSON safely', () => {
  assert.deepEqual(parseClaimedMilestones('[]'), []);
  assert.deepEqual(parseClaimedMilestones('[5, 15]'), [5, 15]);
  assert.deepEqual(parseClaimedMilestones('invalid-json'), []);
});
