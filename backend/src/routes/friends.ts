import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { telegramAuthMiddleware } from '../middleware/telegramAuth';
import { calculateLevel } from '../utils/checkin';
import {
  buildInviteLink,
  parseClaimedMilestones,
  SQUAD_MILESTONES,
} from '../utils/referral';

const router = Router();

/**
 * GET /api/friends/summary
 * Returns invite link, active & pending referrals list, lifetime 10% commission stats, and squad milestones.
 */
router.get(
  '/summary',
  telegramAuthMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = req.telegramAuth!;
      const user = await prisma.user.findUnique({
        where: { telegramId: auth.telegramId },
        include: {
          referrals: {
            select: {
              id: true,
              firstName: true,
              username: true,
              level: true,
              points: true,
              referralActive: true,
              createdAt: true,
            },
            orderBy: [{ referralActive: 'desc' }, { createdAt: 'desc' }],
          },
        },
      });

      if (!user) {
        res.status(404).json({
          error: 'Not Found',
          message:
            'User not found. Authenticate first via POST /api/auth/telegram.',
        });
        return;
      }

      const activeReferrals = user.referrals.filter((r) => r.referralActive);
      const pendingReferrals = user.referrals.filter((r) => !r.referralActive);
      const claimed = parseClaimedMilestones(user.claimedMilestones);

      const milestones = SQUAD_MILESTONES.map((m) => {
        const isClaimed = claimed.includes(m.target);
        return {
          target: m.target,
          rewardPoints: m.rewardPoints,
          claimed: isClaimed,
          canClaim: !isClaimed && activeReferrals.length >= m.target,
        };
      });

      const inviteLink = buildInviteLink(
        env.telegramBotUsername,
        env.telegramAppShortName,
        user.telegramId
      );

      res.status(200).json({
        inviteLink,
        referralCode: `ref_${user.telegramId}`,
        activeCount: activeReferrals.length,
        pendingCount: pendingReferrals.length,
        referralCommissionEarned: user.referralCommissionEarned,
        activeReferrals,
        pendingReferrals,
        milestones,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/friends/claim-milestone
 * Claims a Squad Milestone bonus (5 active friends -> 500 pts; 15 active friends -> 1500 pts).
 */
router.post(
  '/claim-milestone',
  telegramAuthMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = req.telegramAuth!;
      const milestoneNum = Number(req.body?.milestone);

      const milestoneConfig = SQUAD_MILESTONES.find(
        (m) => m.target === milestoneNum
      );
      if (!milestoneConfig) {
        res.status(400).json({ error: 'Invalid milestone (expected 5 or 15)' });
        return;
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

      const claimed = parseClaimedMilestones(user.claimedMilestones);
      if (claimed.includes(milestoneConfig.target)) {
        res.status(400).json({ error: 'Milestone already claimed' });
        return;
      }

      const activeCount = await prisma.user.count({
        where: {
          referredById: user.id,
          referralActive: true,
        },
      });

      if (activeCount < milestoneConfig.target) {
        res.status(400).json({
          error: `Need ${milestoneConfig.target} active referrals to claim this milestone (currently ${activeCount})`,
        });
        return;
      }

      const nextClaimed = [...claimed, milestoneConfig.target].sort(
        (a, b) => a - b
      );
      const newPoints = user.points + milestoneConfig.rewardPoints;
      const newLevel = calculateLevel(newPoints);

      const updatedUser = await prisma.user.update({
        where: { id: user.id },
        data: {
          points: newPoints,
          weeklyPoints: { increment: milestoneConfig.rewardPoints },
          level: newLevel,
          claimedMilestones: JSON.stringify(nextClaimed),
        },
      });

      res.status(200).json({
        user: updatedUser,
        milestone: milestoneConfig.target,
        pointsAwarded: milestoneConfig.rewardPoints,
        claimedMilestones: nextClaimed,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
