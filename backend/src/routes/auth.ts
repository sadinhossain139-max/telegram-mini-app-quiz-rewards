import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { telegramAuthMiddleware } from '../middleware/telegramAuth';

const router = Router();

const REFERRED_WELCOME_POINTS = 25;

function normalizeReferralCode(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.startsWith('ref_') ? trimmed.slice(4) : trimmed;
}

/**
 * POST /api/auth/telegram
 * Auto-registers a new user or logs in an existing user via verified Telegram WebApp initData.
 * Supports referral codes via request body `referralCode` or Telegram `start_param` (e.g. `ref_<telegramId>` or `ref_<userId>`).
 */
router.post(
  '/telegram',
  telegramAuthMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = req.telegramAuth!;
      const rawReferral =
        typeof req.body?.referralCode === 'string' && req.body.referralCode.trim()
          ? req.body.referralCode
          : auth.startParam;
      const referralKey = normalizeReferralCode(rawReferral);

      const existingUser = await prisma.user.findUnique({
        where: { telegramId: auth.telegramId },
      });

      if (existingUser) {
        const needsSync =
          existingUser.username !== auth.username ||
          existingUser.firstName !== auth.firstName;

        const user = needsSync
          ? await prisma.user.update({
              where: { id: existingUser.id },
              data: {
                username: auth.username,
                firstName: auth.firstName,
              },
            })
          : existingUser;

        res.status(200).json({
          user,
          isNewUser: false,
          referralApplied: false,
          referralCode: `ref_${user.telegramId}`,
          isMock: auth.isMock,
        });
        return;
      }

      // Resolve referrer for new users (prevent self-referral)
      let referrer: { id: string; telegramId: string } | null = null;
      if (referralKey && referralKey !== auth.telegramId) {
        referrer = await prisma.user.findFirst({
          where: {
            OR: [{ telegramId: referralKey }, { id: referralKey }],
            NOT: { telegramId: auth.telegramId },
          },
          select: { id: true, telegramId: true },
        });
      }

      const createdUser = await prisma.user.create({
        data: {
          telegramId: auth.telegramId,
          username: auth.username,
          firstName: auth.firstName,
          points: referrer ? REFERRED_WELCOME_POINTS : 0,
          weeklyPoints: referrer ? REFERRED_WELCOME_POINTS : 0,
          referredById: referrer ? referrer.id : null,
          // Anti-fake referral: stays PENDING until the invitee completes 1 Quiz or 1 Task
          referralActive: false,
        },
      });

      res.status(201).json({
        user: createdUser,
        isNewUser: true,
        referralApplied: Boolean(referrer),
        referralCode: `ref_${createdUser.telegramId}`,
        isMock: auth.isMock,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
