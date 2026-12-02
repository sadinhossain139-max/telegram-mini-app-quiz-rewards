export const CHECKIN_REWARDS = [20, 40, 60, 80, 120, 160, 300] as const;

export function getUtcDayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) /
      86_400_000
  );
}

export function calculateLevel(points: number): number {
  return Math.floor(Math.max(0, points) / 500) + 1;
}

export type CheckInComputation =
  | { ok: false; error: string }
  | {
      ok: true;
      nextStreak: number;
      awardedPoints: number;
      newPoints: number;
      newLevel: number;
    };

/**
 * Computes the next daily check-in state using UTC calendar days.
 * - Rejects if the user has already checked in on the same UTC date.
 * - Increments streak (cycling 1 -> 7 -> 1) if last check-in was yesterday (UTC).
 * - Resets streak to 1 otherwise.
 */
export function computeDailyCheckIn(
  currentPoints: number,
  currentStreak: number,
  lastCheckInDate: Date | null,
  now: Date = new Date()
): CheckInComputation {
  const todayUtc = getUtcDayNumber(now);

  let nextStreak = 1;

  if (lastCheckInDate) {
    const lastUtc = getUtcDayNumber(lastCheckInDate);

    if (lastUtc === todayUtc) {
      return { ok: false, error: 'Already checked in today' };
    }

    if (todayUtc - lastUtc === 1) {
      const normalized = currentStreak >= 1 ? currentStreak : 0;
      nextStreak = (normalized % CHECKIN_REWARDS.length) + 1;
    } else {
      nextStreak = 1;
    }
  }

  const awardedPoints = CHECKIN_REWARDS[nextStreak - 1];
  const newPoints = currentPoints + awardedPoints;
  const newLevel = calculateLevel(newPoints);

  return {
    ok: true,
    nextStreak,
    awardedPoints,
    newPoints,
    newLevel,
  };
}
