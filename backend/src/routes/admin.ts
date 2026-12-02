import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import {
  computeAdminWithdrawTransition,
  WITHDRAW_STATUSES,
} from '../utils/wallet';

const router = Router();

function adminAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const provided = req.header('x-admin-secret') || '';
  const expected = env.adminSecret;

  if (!expected || !provided) {
    res.status(401).json({ error: 'Unauthorized: missing X-Admin-Secret' });
    return;
  }

  const providedBuf = Buffer.from(provided);
  const expectedBuf = Buffer.from(expected);

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    res.status(401).json({ error: 'Unauthorized: invalid X-Admin-Secret' });
    return;
  }

  next();
}

router.use(adminAuthMiddleware);

/**
 * GET /api/admin/withdraws
 * Lists withdraw requests (optional ?status=PENDING|APPROVED|PAID|REJECTED) with user stats.
 */
router.get(
  '/withdraws',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const statusParam =
        typeof req.query.status === 'string'
          ? req.query.status.toUpperCase().trim()
          : undefined;

      if (
        statusParam &&
        !(WITHDRAW_STATUSES as readonly string[]).includes(statusParam)
      ) {
        res.status(400).json({
          error: `Invalid status filter. Expected one of: ${WITHDRAW_STATUSES.join(', ')}`,
        });
        return;
      }

      const withdraws = await prisma.withdrawRequest.findMany({
        where: statusParam ? { status: statusParam } : undefined,
        include: {
          user: {
            select: {
              id: true,
              telegramId: true,
              username: true,
              firstName: true,
              points: true,
              weeklyPoints: true,
              level: true,
              streakCount: true,
              referralCommissionEarned: true,
              createdAt: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      res.status(200).json({ withdraws });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/admin/withdraws/:id/status
 * Updates a withdraw request's status (APPROVED | PAID | REJECTED) with optional note.
 * Atomically refunds amountPoints back to the user if transitioning from PENDING -> REJECTED.
 */
router.post(
  '/withdraws/:id/status',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id ?? '');
      const status = String(req.body?.status ?? '').toUpperCase().trim();
      const note =
        typeof req.body?.note === 'string' && req.body.note.trim()
          ? req.body.note.trim()
          : undefined;

      const existing = await prisma.withdrawRequest.findUnique({
        where: { id },
      });

      if (!existing) {
        res.status(404).json({ error: 'Withdraw request not found' });
        return;
      }

      const transition = computeAdminWithdrawTransition(
        existing.status,
        status,
        existing.amountPoints
      );

      if (!transition.ok) {
        res.status(400).json({ error: transition.error });
        return;
      }

      const result = await prisma.$transaction(async (tx) => {
        const updatedRequest = await tx.withdrawRequest.update({
          where: { id: existing.id },
          data: {
            status,
            ...(note !== undefined ? { note } : {}),
          },
        });

        let updatedUser = await tx.user.findUniqueOrThrow({
          where: { id: existing.userId },
        });

        if (transition.shouldRefund && transition.refundAmount > 0) {
          updatedUser = await tx.user.update({
            where: { id: existing.userId },
            data: {
              points: { increment: transition.refundAmount },
            },
          });
        }

        return { updatedRequest, updatedUser };
      });

      res.status(200).json({
        withdrawRequest: result.updatedRequest,
        refunded: transition.shouldRefund,
        refundAmount: transition.refundAmount,
        user: result.updatedUser,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
