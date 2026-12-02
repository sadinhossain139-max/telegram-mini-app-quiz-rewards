import test from 'node:test';
import assert from 'node:assert/strict';
import { pickEliminatedIndices, validateQuizAnswer } from './quiz';

test('awards points for a valid correct quiz answer', () => {
  const res = validateQuizAnswer({
    energy: 3,
    answeredTodayCount: 1,
    alreadyAnsweredQuestionToday: false,
    selectedIndex: 2,
    optionsCount: 4,
    correctIndex: 2,
    rewardPoints: 15,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.isCorrect, true);
    assert.equal(res.pointsAwarded, 15);
  }
});

test('returns 0 points for an incorrect quiz answer', () => {
  const res = validateQuizAnswer({
    energy: 2,
    answeredTodayCount: 0,
    alreadyAnsweredQuestionToday: false,
    selectedIndex: 0,
    optionsCount: 4,
    correctIndex: 2,
    rewardPoints: 15,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.isCorrect, false);
    assert.equal(res.pointsAwarded, 0);
  }
});

test('rejects duplicate answer to the same question today', () => {
  const res = validateQuizAnswer({
    energy: 5,
    answeredTodayCount: 1,
    alreadyAnsweredQuestionToday: true,
    selectedIndex: 1,
    optionsCount: 4,
    correctIndex: 1,
    rewardPoints: 10,
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.error, 'Question already answered today');
  }
});

test('rejects quiz answer when energy is 0 or daily limit reached', () => {
  const noEnergy = validateQuizAnswer({
    energy: 0,
    answeredTodayCount: 2,
    alreadyAnsweredQuestionToday: false,
    selectedIndex: 1,
    optionsCount: 4,
    correctIndex: 1,
    rewardPoints: 10,
  });
  assert.equal(noEnergy.ok, false);
  if (!noEnergy.ok) {
    assert.equal(noEnergy.error, 'Not enough energy');
  }

  const limitReached = validateQuizAnswer({
    energy: 5,
    answeredTodayCount: 5,
    alreadyAnsweredQuestionToday: false,
    selectedIndex: 1,
    optionsCount: 4,
    correctIndex: 1,
    rewardPoints: 10,
  });
  assert.equal(limitReached.ok, false);
  if (!limitReached.ok) {
    assert.equal(limitReached.error, 'Daily quiz limit reached');
  }
});

test('50-50 hint eliminates 2 distinct wrong indices and never eliminates correctIndex', () => {
  for (let correctIndex = 0; correctIndex < 4; correctIndex++) {
    const eliminated = pickEliminatedIndices(4, correctIndex);
    assert.equal(eliminated.length, 2);
    assert.notEqual(eliminated[0], eliminated[1]);
    assert.equal(eliminated.includes(correctIndex), false);
  }
});
