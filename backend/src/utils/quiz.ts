export const DAILY_QUIZ_LIMIT = 5;

export interface QuizAnswerCheckInput {
  energy: number;
  answeredTodayCount: number;
  alreadyAnsweredQuestionToday: boolean;
  selectedIndex: number;
  optionsCount: number;
  correctIndex: number;
  rewardPoints: number;
}

export type QuizAnswerValidation =
  | { ok: false; status: number; error: string }
  | { ok: true; isCorrect: boolean; pointsAwarded: number };

export function validateQuizAnswer(
  input: QuizAnswerCheckInput
): QuizAnswerValidation {
  if (
    !Number.isInteger(input.selectedIndex) ||
    input.selectedIndex < 0 ||
    input.selectedIndex >= input.optionsCount
  ) {
    return { ok: false, status: 400, error: 'Invalid selectedIndex' };
  }

  if (input.alreadyAnsweredQuestionToday) {
    return {
      ok: false,
      status: 400,
      error: 'Question already answered today',
    };
  }

  if (input.answeredTodayCount >= DAILY_QUIZ_LIMIT) {
    return { ok: false, status: 400, error: 'Daily quiz limit reached' };
  }

  if (input.energy < 1) {
    return { ok: false, status: 400, error: 'Not enough energy' };
  }

  const isCorrect = input.selectedIndex === input.correctIndex;
  return {
    ok: true,
    isCorrect,
    pointsAwarded: isCorrect ? input.rewardPoints : 0,
  };
}

/**
 * Selects 2 distinct wrong option indices for a 50-50 hint.
 */
export function pickEliminatedIndices(
  optionsCount: number,
  correctIndex: number,
  rng: () => number = Math.random
): number[] {
  const wrongIndices: number[] = [];
  for (let i = 0; i < optionsCount; i++) {
    if (i !== correctIndex) {
      wrongIndices.push(i);
    }
  }

  // Fisher-Yates shuffle
  for (let i = wrongIndices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [wrongIndices[i], wrongIndices[j]] = [wrongIndices[j], wrongIndices[i]];
  }

  return wrongIndices.slice(0, Math.min(2, wrongIndices.length)).sort((a, b) => a - b);
}
