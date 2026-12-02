export const DAILY_REWARDED_AD_CAP = 12;
export const DEFAULT_AD_COOLDOWN_SECONDS = 45;
export const ENERGY_REFILL_AMOUNT = 2;
export const TASK_BONUS_POINTS = 40;

export const AD_PLACEMENTS = [
  'CHECKIN_DOUBLE',
  'ENERGY_REFILL',
  'QUIZ_HINT',
  'EXTRA_SPIN',
  'TASK_BONUS',
] as const;

export type AdPlacement = (typeof AD_PLACEMENTS)[number];

export const AD_TYPES = ['REWARD', 'TASK'] as const;
export type AdType = (typeof AD_TYPES)[number];

export interface AdStatus {
  dailyRewardedCount: number;
  dailyRewardedCap: number;
  cooldownRemainingSeconds: number;
  canWatchRewardedAd: boolean;
  doubledCheckInToday: boolean;
}

export function isValidAdPlacement(value: unknown): value is AdPlacement {
  return (
    typeof value === 'string' &&
    (AD_PLACEMENTS as readonly string[]).includes(value)
  );
}

export function isValidAdType(value: unknown): value is AdType {
  return (
    typeof value === 'string' && (AD_TYPES as readonly string[]).includes(value)
  );
}

export function computeAdStatus(params: {
  dailyRewardedCount: number;
  lastRewardedAdAt: Date | null;
  doubledCheckInToday: boolean;
  cooldownSeconds?: number;
  now?: Date;
}): AdStatus {
  const cooldownSeconds =
    params.cooldownSeconds ?? DEFAULT_AD_COOLDOWN_SECONDS;
  const now = params.now ?? new Date();

  let cooldownRemainingSeconds = 0;
  if (params.lastRewardedAdAt && cooldownSeconds > 0) {
    const elapsedSeconds =
      (now.getTime() - params.lastRewardedAdAt.getTime()) / 1000;
    const remaining = Math.ceil(cooldownSeconds - elapsedSeconds);
    cooldownRemainingSeconds = Math.max(0, remaining);
  }

  const canWatchRewardedAd =
    params.dailyRewardedCount < DAILY_REWARDED_AD_CAP &&
    cooldownRemainingSeconds === 0;

  return {
    dailyRewardedCount: params.dailyRewardedCount,
    dailyRewardedCap: DAILY_REWARDED_AD_CAP,
    cooldownRemainingSeconds,
    canWatchRewardedAd,
    doubledCheckInToday: params.doubledCheckInToday,
  };
}

export type AdClaimValidation =
  | { ok: true }
  | {
      ok: false;
      status: number;
      error: string;
      cooldownRemainingSeconds?: number;
    };

export function validateAdClaim(params: {
  placement: unknown;
  adType: unknown;
  dailyRewardedCount: number;
  lastRewardedAdAt: Date | null;
  doubledCheckInToday: boolean;
  checkedInToday: boolean;
  cooldownSeconds?: number;
  now?: Date;
}): AdClaimValidation {
  if (!isValidAdPlacement(params.placement)) {
    return { ok: false, status: 400, error: 'Invalid ad placement' };
  }

  if (!isValidAdType(params.adType)) {
    return { ok: false, status: 400, error: 'Invalid adType' };
  }

  if (params.adType === 'REWARD') {
    const status = computeAdStatus({
      dailyRewardedCount: params.dailyRewardedCount,
      lastRewardedAdAt: params.lastRewardedAdAt,
      doubledCheckInToday: params.doubledCheckInToday,
      cooldownSeconds: params.cooldownSeconds,
      now: params.now,
    });

    if (status.dailyRewardedCount >= DAILY_REWARDED_AD_CAP) {
      return {
        ok: false,
        status: 429,
        error: `Daily rewarded ad limit reached (${DAILY_REWARDED_AD_CAP}/day)`,
      };
    }

    if (status.cooldownRemainingSeconds > 0) {
      return {
        ok: false,
        status: 429,
        error: `Please wait ${status.cooldownRemainingSeconds}s before watching another rewarded ad`,
        cooldownRemainingSeconds: status.cooldownRemainingSeconds,
      };
    }
  }

  if (params.placement === 'CHECKIN_DOUBLE') {
    if (!params.checkedInToday) {
      return {
        ok: false,
        status: 400,
        error: 'Complete your daily check-in before doubling the reward',
      };
    }
    if (params.doubledCheckInToday) {
      return {
        ok: false,
        status: 400,
        error: 'Check-in reward already doubled today',
      };
    }
  }

  return { ok: true };
}
