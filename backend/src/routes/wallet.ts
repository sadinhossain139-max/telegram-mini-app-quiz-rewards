import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { telegramAuthMiddleware } from '../middleware/telegramAuth';
import {
  isSupportedWithdrawMethod,
  SUPPORTED_WITHDRAW_METHODS,
  validateWalletAddress,
} from '../utils/wallet';

const router = Router();

/**
 * GET /api/wallet/summary
 * Returns points balance, estimated USDT, withdraw rules, and withdraw history.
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
          withdrawRequests: {
            orderBy: { createdAt: 'desc' },
            take: 25,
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

      const estimatedUsdt = Number(
        (user.points / Math.max(1, env.pointsPerUsdt)).toFixed(2)
      );

      res.status(200).json({
        points: user.points,
        estimatedUsdt,
        pointsPerUsdt: env.pointsPerUsdt,
        minWithdrawPoints: env.minWithdrawPoints,
        supportedMethods: [...SUPPORTED_WITHDRAW_METHODS],
        withdrawRequests: user.withdrawRequests,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/wallet/withdraw
 * Creates a PENDING withdraw request after validating balance, minimum, method, address, and no existing PENDING request.
 */
router.post(
  '/withdraw',
  telegramAuthMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = req.telegramAuth!;
      const { amountPoints, method, walletAddress } = req.body ?? {};

      const parsedAmount = Number(amountPoints);
      if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
        res.status(400).json({ error: 'amountPoints must be a positive integer' });
        return;
      }

      if (parsedAmount < env.minWithdrawPoints) {
        res.status(400).json({
          error: `Minimum withdrawal is ${env.minWithdrawPoints} points`,
        });
        return;
      }

      if (!isSupportedWithdrawMethod(method)) {
        res.status(400).json({
          error: `Unsupported withdraw method. Supported: ${SUPPORTED_WITHDRAW_METHODS.join(', ')}`,
        });
        return;
      }

      const addressCheck = validateWalletAddress(method, String(walletAddress ?? ''));
      if (!addressCheck.ok) {
        res.status(400).json({ error: addressCheck.error });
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

      if (user.points < parsedAmount) {
        res.status(400).json({ error: 'Insufficient points balance' });
        return;
      }

      const existingPending = await prisma.withdrawRequest.findFirst({
        where: { userId: user.id, status: 'PENDING' },
        select: { id: true },
      });

      if (existingPending) {
        res.status(400).json({
          error:
            'You already have a PENDING withdraw request. Please wait for it to be processed.',
        });
        return;
      }

      const { withdrawRequest, updatedUser } = await prisma.$transaction(
        async (tx) => {
          const updated = await tx.user.update({
            where: { id: user.id },
            data: {
              points: { decrement: parsedAmount },
            },
          });

          const request = await tx.withdrawRequest.create({
            data: {
              userId: user.id,
              amountPoints: parsedAmount,
              method,
              walletAddress: String(walletAddress).trim(),
              status: 'PENDING',
            },
          });

          return { withdrawRequest: request, updatedUser: updated };
        }
      );

      res.status(201).json({
        withdrawRequest,
        user: updatedUser,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
