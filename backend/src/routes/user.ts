import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { telegramAuthMiddleware } from '../middleware/telegramAuth';
import { computeDailyCheckIn } from '../utils/checkin';
import { syncUserEnergy } from '../utils/energy';
import { handlePostActivityReferral } from '../utils/referral';

const router = Router();

/**
 * GET /api/user/profile
 * Returns the authenticated user's profile and aggregated activity statistics.
 */
router.get(
  '/profile',
  telegramAuthMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = req.telegramAuth!;

      const user = await prisma.user.findUnique({
        where: { telegramId: auth.telegramId },
        include: {
          referredBy: {
            select: {
              id: true,
              username: true,
              firstName: true,
            },
          },
          _count: {
            select: {
              referrals: true,
              quizAttempts: true,
              adRewardLogs: true,
              withdrawRequests: true,
            },
          },
        },
      });

      if (!user) {
        res.status(404).json({
          error: 'Not Found',
          message:
            'User profile not found. Authenticate first via POST /api/auth/telegram.',
        });
        return;
      }

      const syncedUser = await syncUserEnergy(user);

      const [correctQuizCount, totalQuestionsCount] = await Promise.all([
        prisma.quizAttempt.count({
          where: { userId: syncedUser.id, isCorrect: true },
        }),
        prisma.quizQuestion.count(),
      ]);

      const { _count, ...userFields } = syncedUser;

      res.status(200).json({
        user: userFields,
        stats: {
          referralsCount: _count.referrals,
          quizAttemptsCount: _count.quizAttempts,
          correctQuizCount,
          totalQuestionsCount,
          adRewardsCount: _count.adRewardLogs,
          withdrawRequestsCount: _count.withdrawRequests,
        },
        referralCode: `ref_${syncedUser.telegramId}`,
        isMock: auth.isMock,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/user/checkin
 * Claims the daily UTC check-in reward with an escalating 7-day streak schedule.
 */
router.post(
  '/checkin',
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
      const result = computeDailyCheckIn(
        user.points,
        user.streakCount,
        user.lastCheckInDate,
        now
      );

      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      const updatedUser = await prisma.user.update({
        where: { id: user.id },
        data: {
          points: result.newPoints,
          streakCount: result.nextStreak,
          lastCheckInDate: now,
          level: result.newLevel,
        },
      });

      const postActivity = await handlePostActivityReferral(
        prisma,
        updatedUser.id,
        result.awardedPoints
      );

      res.status(200).json({
        user: postActivity.user,
        awardedPoints: result.awardedPoints,
        canDoubleWithAd: true,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
