import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import {
  TelegramWebAppUser,
  verifyTelegramInitData,
} from '../utils/telegramVerify';

export interface AuthenticatedTelegramContext {
  telegramId: string;
  username: string | null;
  firstName: string;
  startParam?: string;
  isMock: boolean;
  rawUser: TelegramWebAppUser;
}

declare global {
  namespace Express {
    interface Request {
      telegramAuth?: AuthenticatedTelegramContext;
    }
  }
}

function extractInitData(req: Request): string | null {
  // 1. Authorization: tma <initData>
  const authHeader = req.header('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('tma ')) {
    const token = authHeader.slice(4).trim();
    if (token) return token;
  }

  // 2. X-Telegram-Init-Data header
  const headerInitData = req.header('x-telegram-init-data');
  if (headerInitData && headerInitData.trim()) {
    return headerInitData.trim();
  }

  // 3. Request body initData (commonly sent by POST /api/auth/telegram)
  if (req.body && typeof req.body.initData === 'string' && req.body.initData.trim()) {
    return req.body.initData.trim();
  }

  return null;
}

/**
 * Express middleware that verifies Telegram WebApp initData using HMAC-SHA256.
 * When DEV_MOCK_USER=true (and NODE_ENV !== 'production') and no initData is supplied,
 * injects a mock Telegram user for local browser development.
 */
export function telegramAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const initData = extractInitData(req);

  if (!initData) {
    if (env.devMockUser) {
      const mockTelegramId =
        req.header('x-mock-telegram-id')?.trim() || env.devMockTelegramId;
      const mockUsername =
        req.header('x-mock-username')?.trim() || env.devMockUsername;
      const mockFirstName =
        req.header('x-mock-first-name')?.trim() || env.devMockFirstName;
      const startParam =
        req.header('x-mock-start-param')?.trim() ||
        (typeof req.body?.referralCode === 'string'
          ? req.body.referralCode.trim()
          : undefined);

      req.telegramAuth = {
        telegramId: String(mockTelegramId),
        username: mockUsername || null,
        firstName: mockFirstName,
        startParam: startParam || undefined,
        isMock: true,
        rawUser: {
          id: mockTelegramId,
          username: mockUsername,
          first_name: mockFirstName,
        },
      };
      next();
      return;
    }

    res.status(401).json({
      error: 'Unauthorized',
      message:
        'Missing Telegram WebApp initData. Send it via "Authorization: tma <initData>", "X-Telegram-Init-Data" header, or request body.',
    });
    return;
  }

  const verification = verifyTelegramInitData(
    initData,
    env.botToken,
    env.initDataMaxAgeSeconds
  );

  if (!verification.ok) {
    res.status(401).json({
      error: 'Unauthorized',
      message: verification.error,
    });
    return;
  }

  const { user, startParam } = verification.data;
  req.telegramAuth = {
    telegramId: String(user.id),
    username: user.username ?? null,
    firstName: user.first_name,
    startParam,
    isMock: false,
    rawUser: user,
  };

  next();
}
