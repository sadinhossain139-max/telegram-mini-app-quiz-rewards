import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { telegramAuthMiddleware } from '../middleware/telegramAuth';

const router = Router();

/**
 * GET /api/leaderboard
 * Returns top 50 users ordered by weeklyPoints DESC, points DESC (safe public fields only) plus myRank.
 */
router.get(
  '/',
  telegramAuthMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = req.telegramAuth!;
      const me = await prisma.user.findUnique({
        where: { telegramId: auth.telegramId },
        select: {
          id: true,
          firstName: true,
          username: true,
          level: true,
          weeklyPoints: true,
          points: true,
        },
      });

      if (!me) {
        res.status(404).json({
          error: 'Not Found',
          message:
            'User not found. Authenticate first via POST /api/auth/telegram.',
        });
        return;
      }

      const [topUsers, aheadCount] = await Promise.all([
        prisma.user.findMany({
          select: {
            id: true,
            firstName: true,
            username: true,
            level: true,
            weeklyPoints: true,
            points: true,
          },
          orderBy: [
            { weeklyPoints: 'desc' },
            { points: 'desc' },
            { createdAt: 'asc' },
          ],
          take: 50,
        }),
        prisma.user.count({
          where: {
            OR: [
              { weeklyPoints: { gt: me.weeklyPoints } },
              {
                weeklyPoints: me.weeklyPoints,
                points: { gt: me.points },
              },
            ],
          },
        }),
      ]);

      const leaderboard = topUsers.map((u, idx) => ({
        rank: idx + 1,
        ...u,
      }));

      res.status(200).json({
        leaderboard,
        myRank: aheadCount + 1,
        me,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
