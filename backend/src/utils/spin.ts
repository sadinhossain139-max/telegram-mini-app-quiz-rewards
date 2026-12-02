export type SpinRewardType = 'POINTS' | 'ENERGY';

export interface SpinSlice {
  index: number;
  label: string;
  rewardType: SpinRewardType;
  rewardValue: number;
  weight: number;
}

export const FREE_SPINS_MAX = 2;
export const AD_SPINS_MAX = 5;

export const SPIN_SLICES: readonly SpinSlice[] = [
  { index: 0, label: '10 pts', rewardType: 'POINTS', rewardValue: 10, weight: 25 },
  { index: 1, label: '25 pts', rewardType: 'POINTS', rewardValue: 25, weight: 22 },
  { index: 2, label: '50 pts', rewardType: 'POINTS', rewardValue: 50, weight: 15 },
  { index: 3, label: '+1 Energy', rewardType: 'ENERGY', rewardValue: 1, weight: 14 },
  { index: 4, label: '15 pts', rewardType: 'POINTS', rewardValue: 15, weight: 12 },
  { index: 5, label: '100 pts', rewardType: 'POINTS', rewardValue: 100, weight: 6 },
  { index: 6, label: '75 pts', rewardType: 'POINTS', rewardValue: 75, weight: 4.5 },
  { index: 7, label: '250 pts', rewardType: 'POINTS', rewardValue: 250, weight: 1.5 },
] as const;

export function getPublicSpinSlices() {
  return SPIN_SLICES.map(({ index, label, rewardType, rewardValue }) => ({
    index,
    label,
    rewardType,
    rewardValue,
  }));
}

export function computeSpinAvailability(
  freeUsedToday: number,
  adUsedToday: number
): { freeSpinsLeft: number; adSpinsLeft: number } {
  return {
    freeSpinsLeft: Math.max(0, FREE_SPINS_MAX - freeUsedToday),
    adSpinsLeft: Math.max(0, AD_SPINS_MAX - adUsedToday),
  };
}

export type SpinValidationResult =
  | { ok: true }
  | { ok: false; error: string };

export function validateSpinAttempt(
  useAdSpin: boolean,
  freeUsedToday: number,
  adUsedToday: number
): SpinValidationResult {
  const { freeSpinsLeft, adSpinsLeft } = computeSpinAvailability(
    freeUsedToday,
    adUsedToday
  );

  if (useAdSpin) {
    if (adSpinsLeft <= 0) {
      return { ok: false, error: 'No ad spins remaining today' };
    }
    return { ok: true };
  }

  if (freeSpinsLeft <= 0) {
    return { ok: false, error: 'No free spins remaining today' };
  }

  return { ok: true };
}

/**
 * Picks a weighted random slice index in [0, SPIN_SLICES.length - 1].
 * `randomUnit` should be in [0, 1).
 */
export function pickWeightedSliceIndex(
  randomUnit: number = Math.random()
): number {
  const totalWeight = SPIN_SLICES.reduce((sum, s) => sum + s.weight, 0);
  const clamped = Math.min(Math.max(randomUnit, 0), 0.999999999);
  let threshold = clamped * totalWeight;

  for (const slice of SPIN_SLICES) {
    threshold -= slice.weight;
    if (threshold < 0) {
      return slice.index;
    }
  }

  return SPIN_SLICES[SPIN_SLICES.length - 1].index;
}
