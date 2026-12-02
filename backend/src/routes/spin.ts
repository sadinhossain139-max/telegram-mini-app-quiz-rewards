import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { telegramAuthMiddleware } from '../middleware/telegramAuth';
import { calculateLevel } from '../utils/checkin';
import { getUtcDayBounds, MAX_ENERGY, syncUserEnergy } from '../utils/energy';
import {
  AD_SPINS_MAX,
  computeSpinAvailability,
  FREE_SPINS_MAX,
  getPublicSpinSlices,
  pickWeightedSliceIndex,
  SPIN_SLICES,
  validateSpinAttempt,
} from '../utils/spin';
import { handlePostActivityReferral } from '../utils/referral';

const router = Router();

/**
 * GET /api/spin/status
 * Returns wheel slices, remaining free/ad spins for today (UTC), and synced user.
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

      const syncedUser = await syncUserEnergy(user);
      const { start, end } = getUtcDayBounds();

      const [freeUsedToday, adUsedToday] = await Promise.all([
        prisma.spinLog.count({
          where: {
            userId: syncedUser.id,
            isAdSpin: false,
            createdAt: { gte: start, lt: end },
          },
        }),
        prisma.spinLog.count({
          where: {
            userId: syncedUser.id,
            isAdSpin: true,
            createdAt: { gte: start, lt: end },
          },
        }),
      ]);

      const { freeSpinsLeft, adSpinsLeft } = computeSpinAvailability(
        freeUsedToday,
        adUsedToday
      );

      res.status(200).json({
        slices: getPublicSpinSlices(),
        freeSpinsLeft,
        freeSpinsMax: FREE_SPINS_MAX,
        adSpinsLeft,
        adSpinsMax: AD_SPINS_MAX,
        user: syncedUser,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/spin/play
 * Executes a weighted server-side spin, enforcing daily free (2/day) and ad (5/day) limits.
 */
router.post(
  '/play',
  telegramAuthMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = req.telegramAuth!;
      const useAdSpin = Boolean(req.body?.useAdSpin);

      if (useAdSpin) {
        // TODO(Step 4): Enforce AdsGram rewarded ad verification before allowing an ad spin.
      }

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
      const { start, end } = getUtcDayBounds(now);

      const [freeUsedToday, adUsedToday] = await Promise.all([
        prisma.spinLog.count({
          where: {
            userId: syncedUser.id,
            isAdSpin: false,
            createdAt: { gte: start, lt: end },
          },
        }),
        prisma.spinLog.count({
          where: {
            userId: syncedUser.id,
            isAdSpin: true,
            createdAt: { gte: start, lt: end },
          },
        }),
      ]);

      const validation = validateSpinAttempt(
        useAdSpin,
        freeUsedToday,
        adUsedToday
      );
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const sliceIndex = pickWeightedSliceIndex();
      const slice = SPIN_SLICES[sliceIndex];

      const newPoints =
        slice.rewardType === 'POINTS'
          ? syncedUser.points + slice.rewardValue
          : syncedUser.points;
      const newLevel = calculateLevel(newPoints);
      const newEnergy =
        slice.rewardType === 'ENERGY'
          ? Math.min(MAX_ENERGY, syncedUser.energy + slice.rewardValue)
          : syncedUser.energy;
      const nextRefillAt =
        newEnergy >= MAX_ENERGY ? now : syncedUser.lastEnergyRefillAt;

      const updatedUser = await prisma.$transaction(async (tx) => {
        await tx.spinLog.create({
          data: {
            userId: syncedUser.id,
            sliceIndex,
            rewardType: slice.rewardType,
            rewardValue: slice.rewardValue,
            isAdSpin: useAdSpin,
          },
        });

        return tx.user.update({
          where: { id: syncedUser.id },
          data: {
            points: newPoints,
            level: newLevel,
            energy: newEnergy,
            lastEnergyRefillAt: nextRefillAt,
          },
        });
      });

      const pointsAwarded =
        slice.rewardType === 'POINTS' ? slice.rewardValue : 0;
      const finalUser =
        pointsAwarded > 0
          ? (await handlePostActivityReferral(prisma, updatedUser.id, pointsAwarded))
              .user
          : updatedUser;

      const nextAvailability = computeSpinAvailability(
        freeUsedToday + (useAdSpin ? 0 : 1),
        adUsedToday + (useAdSpin ? 1 : 0)
      );

      res.status(200).json({
        sliceIndex,
        slice: {
          index: slice.index,
          label: slice.label,
          rewardType: slice.rewardType,
          rewardValue: slice.rewardValue,
        },
        user: finalUser,
        freeSpinsLeft: nextAvailability.freeSpinsLeft,
        adSpinsLeft: nextAvailability.adSpinsLeft,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
