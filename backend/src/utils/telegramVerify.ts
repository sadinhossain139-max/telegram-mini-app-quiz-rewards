import crypto from 'crypto';

export interface TelegramWebAppUser {
  id: number | string;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  photo_url?: string;
}

export interface VerifiedInitData {
  user: TelegramWebAppUser;
  authDate: number;
  queryId?: string;
  startParam?: string;
  raw: string;
}

export type VerifyInitDataResult =
  | { ok: true; data: VerifiedInitData }
  | { ok: false; error: string };

/**
 * Verifies Telegram WebApp initData using HMAC-SHA256 per Telegram Mini Apps specification:
 *   secret_key = HMAC_SHA256("WebAppData", bot_token)
 *   expected_hash = hex(HMAC_SHA256(secret_key, sorted_key_value_pairs_joined_by_newline))
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds = 86400
): VerifyInitDataResult {
  if (!initData || typeof initData !== 'string') {
    return { ok: false, error: 'Missing Telegram initData' };
  }

  if (!botToken) {
    return { ok: false, error: 'Server BOT_TOKEN is not configured' };
  }

  const params = new URLSearchParams(initData);
  const providedHash = params.get('hash');

  if (!providedHash || !/^[0-9a-f]{64}$/i.test(providedHash)) {
    return { ok: false, error: 'Missing or malformed hash in initData' };
  }

  // Build data_check_string by sorting all parameters except `hash` alphabetically by key
  const entries: Array<[string, string]> = [];
  params.forEach((value, key) => {
    if (key !== 'hash') {
      entries.push([key, value]);
    }
  });
  entries.sort(([a], [b]) => a.localeCompare(b));

  const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();

  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const providedBuf = Buffer.from(providedHash.toLowerCase(), 'hex');
  const computedBuf = Buffer.from(computedHash.toLowerCase(), 'hex');

  if (
    providedBuf.length !== computedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, computedBuf)
  ) {
    return { ok: false, error: 'Invalid Telegram initData signature' };
  }

  const authDateRaw = params.get('auth_date');
  const authDate = authDateRaw ? Number(authDateRaw) : NaN;
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { ok: false, error: 'Missing or invalid auth_date in initData' };
  }

  if (maxAgeSeconds > 0) {
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (nowSeconds - authDate > maxAgeSeconds) {
      return { ok: false, error: 'Telegram initData has expired' };
    }
  }

  const userRaw = params.get('user');
  if (!userRaw) {
    return { ok: false, error: 'Missing user payload in initData' };
  }

  let parsedUser: TelegramWebAppUser;
  try {
    parsedUser = JSON.parse(userRaw) as TelegramWebAppUser;
  } catch {
    return { ok: false, error: 'Invalid user JSON in initData' };
  }

  if (!parsedUser || parsedUser.id === undefined || !parsedUser.first_name) {
    return { ok: false, error: 'Incomplete Telegram user data' };
  }

  return {
    ok: true,
    data: {
      user: parsedUser,
      authDate,
      queryId: params.get('query_id') ?? undefined,
      startParam: params.get('start_param') ?? undefined,
      raw: initData,
    },
  };
}
