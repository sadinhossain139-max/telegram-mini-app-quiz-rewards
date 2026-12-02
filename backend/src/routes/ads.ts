import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { telegramAuthMiddleware } from '../middleware/telegramAuth';
import {
  calculateLevel,
  CHECKIN_REWARDS,
  getUtcDayNumber,
} from '../utils/checkin';
import { getUtcDayBounds, MAX_ENERGY, syncUserEnergy } from '../utils/energy';
import {
  AdPlacement,
  AdType,
  computeAdStatus,
  ENERGY_REFILL_AMOUNT,
  TASK_BONUS_POINTS,
  validateAdClaim,
} from '../utils/ads';
import { handlePostActivityReferral } from '../utils/referral';

const router = Router();

async function loadUserAdState(userId: string, now: Date) {
  const { start, end } = getUtcDayBounds(now);

  const [dailyRewardedCount, latestRewardedAd, doubledCheckInCount] =
    await Promise.all([
      prisma.adRewardLog.count({
        where: {
          userId,
          adType: 'REWARD',
          createdAt: { gte: start, lt: end },
        },
      }),
      prisma.adRewardLog.findFirst({
        where: {
          userId,
          adType: 'REWARD',
        },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
      prisma.adRewardLog.count({
        where: {
          userId,
          placement: 'CHECKIN_DOUBLE',
          createdAt: { gte: start, lt: end },
        },
      }),
    ]);

  return {
    dailyRewardedCount,
    lastRewardedAdAt: latestRewardedAd?.createdAt ?? null,
    doubledCheckInToday: doubledCheckInCount > 0,
  };
}

/**
 * GET /api/ads/status
 * Returns daily rewarded ad usage, cooldown remaining, and whether check-in was doubled today.
 */
router.get(
  '/status',
  telegramAuthMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = req.telegramAuth!;
      const user = await prisma.user.findUnique({
        where: { telegramId: auth.telegramId },
      });

      if (!user) {
        res.status(404).json({
          error: 'Not Found',
          message:
            'User not found. Authenticate first via POST /api/auth/telegram.',
        });
        return;
      }

      const now = new Date();
      const syncedUser = await syncUserEnergy(user, now);
      const state = await loadUserAdState(syncedUser.id, now);
      const status = computeAdStatus({
        ...state,
        cooldownSeconds: env.adCooldownSeconds,
        now,
      });

      res.status(200).json(status);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ads/claim
 * Claims a placement-specific ad reward with anti-fraud daily cap & cooldown checks.
 */
router.post(
  '/claim',
  telegramAuthMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = req.telegramAuth!;
      const { placement, adType } = req.body ?? {};

      const user = await prisma.user.findUnique({
        where: { telegramId: auth.telegramId },
      });

      if (!user) {
        res.status(404).json({
          error: 'Not Found',
          message:
            'User not found. Authenticate first via POST /api/auth/telegram.',
        });
        return;
      }

      const now = new Date();
      const syncedUser = await syncUserEnergy(user, now);
      const state = await loadUserAdState(syncedUser.id, now);
      const checkedInToday = Boolean(
        syncedUser.lastCheckInDate &&
          getUtcDayNumber(syncedUser.lastCheckInDate) === getUtcDayNumber(now)
      );

      const validation = validateAdClaim({
        placement,
        adType,
        dailyRewardedCount: state.dailyRewardedCount,
        lastRewardedAdAt: state.lastRewardedAdAt,
        doubledCheckInToday: state.doubledCheckInToday,
        checkedInToday,
        cooldownSeconds: env.adCooldownSeconds,
        now,
      });

      if (!validation.ok) {
        res.status(validation.status).json({
          error: validation.error,
          ...(validation.cooldownRemainingSeconds !== undefined
            ? { cooldownRemainingSeconds: validation.cooldownRemainingSeconds }
            : {}),
        });
        return;
      }

      const validPlacement = placement as AdPlacement;
      const validAdType = adType as AdType;

      let pointsAwarded = 0;
      let energyAwarded = 0;
      let unlocked = false;

      if (validPlacement === 'CHECKIN_DOUBLE') {
        const streakIndex = Math.min(
          CHECKIN_REWARDS.length,
          Math.max(1, syncedUser.streakCount)
        );
        pointsAwarded = CHECKIN_REWARDS[streakIndex - 1];
      } else if (validPlacement === 'ENERGY_REFILL') {
        const nextEnergy = Math.min(
          MAX_ENERGY,
          syncedUser.energy + ENERGY_REFILL_AMOUNT
        );
        energyAwarded = Math.max(0, nextEnergy - syncedUser.energy);
      } else if (validPlacement === 'TASK_BONUS') {
        pointsAwarded = TASK_BONUS_POINTS;
      } else if (
        validPlacement === 'QUIZ_HINT' ||
        validPlacement === 'EXTRA_SPIN'
      ) {
        unlocked = true;
      }

      const newPoints = syncedUser.points + pointsAwarded;
      const newLevel = calculateLevel(newPoints);
      const newEnergy = Math.min(MAX_ENERGY, syncedUser.energy + energyAwarded);
      const nextRefillAt =
        newEnergy >= MAX_ENERGY ? now : syncedUser.lastEnergyRefillAt;

      const updatedUser = await prisma.$transaction(async (tx) => {
        await tx.adRewardLog.create({
          data: {
            userId: syncedUser.id,
            adType: validAdType,
            placement: validPlacement,
            pointsAwarded,
          },
        });

        if (pointsAwarded > 0 || energyAwarded > 0) {
          return tx.user.update({
            where: { id: syncedUser.id },
            data: {
              points: newPoints,
              level: newLevel,
              energy: newEnergy,
              lastEnergyRefillAt: nextRefillAt,
            },
          });
        }

        return syncedUser;
      });

      const finalUser =
        pointsAwarded > 0 || validPlacement === 'TASK_BONUS'
          ? (await handlePostActivityReferral(prisma, updatedUser.id, pointsAwarded))
              .user
          : updatedUser;

      const nextDailyRewardedCount =
        state.dailyRewardedCount + (validAdType === 'REWARD' ? 1 : 0);
      const nextLastRewardedAdAt =
        validAdType === 'REWARD' ? now : state.lastRewardedAdAt;
      const nextDoubledCheckInToday =
        state.doubledCheckInToday || validPlacement === 'CHECKIN_DOUBLE';

      const adStatus = computeAdStatus({
        dailyRewardedCount: nextDailyRewardedCount,
        lastRewardedAdAt: nextLastRewardedAdAt,
        doubledCheckInToday: nextDoubledCheckInToday,
        cooldownSeconds: env.adCooldownSeconds,
        now,
      });

      res.status(200).json({
        user: finalUser,
        pointsAwarded,
        energyAwarded,
        ...(unlocked ? { unlocked: true, placement: validPlacement } : {}),
        adStatus,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/ads/adsgram-callback
 * AdsGram server-to-server Reward URL endpoint: ?userid=<telegramId>[&secret=...]
 */
router.get(
  '/adsgram-callback',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (env.adsgramCallbackSecret) {
        const providedSecret =
          (typeof req.query.secret === 'string' && req.query.secret) ||
          req.header('x-adsgram-secret') ||
          '';

        if (providedSecret !== env.adsgramCallbackSecret) {
          res.status(401).json({ error: 'Invalid callback secret' });
          return;
        }
      }

      const rawUserId = req.query.userid;
      if (typeof rawUserId !== 'string' || !rawUserId.trim()) {
        res.status(400).json({ error: 'Missing userid query parameter' });
        return;
      }

      const user = await prisma.user.findUnique({
        where: { telegramId: rawUserId.trim() },
      });

      if (!user) {
        res.status(404).json({ error: 'User not found for userid' });
        return;
      }

      const placement =
        typeof req.query.placement === 'string' && req.query.placement.trim()
          ? req.query.placement.trim()
          : 'S2S_CALLBACK';

      const log = await prisma.adRewardLog.create({
        data: {
          userId: user.id,
          adType: 'ADSGRAM_S2S',
          placement,
          pointsAwarded: 0,
        },
      });

      res.status(200).json({ ok: true, logId: log.id });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
