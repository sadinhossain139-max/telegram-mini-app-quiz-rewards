export const SUPPORTED_WITHDRAW_METHODS = [
  'TON',
  'USDT_TON',
  'USDT_TRC20',
] as const;

export type WithdrawMethod = (typeof SUPPORTED_WITHDRAW_METHODS)[number];

export const WITHDRAW_STATUSES = [
  'PENDING',
  'APPROVED',
  'PAID',
  'REJECTED',
] as const;

export type WithdrawStatus = (typeof WITHDRAW_STATUSES)[number];

// User-friendly TON address (48 base64url chars starting with EQ/UQ/kQ)
const TON_FRIENDLY_REGEX = /^(EQ|UQ|kQ)[A-Za-z0-9_-]{46}$/;
// Raw TON address (0: + 64 hex chars)
const TON_RAW_REGEX = /^0:[0-9a-fA-F]{64}$/;
// TRON TRC-20 address (starts with T, 34 base58 chars)
const TRC20_REGEX = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;

export function isSupportedWithdrawMethod(
  value: unknown
): value is WithdrawMethod {
  return (
    typeof value === 'string' &&
    (SUPPORTED_WITHDRAW_METHODS as readonly string[]).includes(value)
  );
}

export function isValidTonAddress(address: string): boolean {
  const trimmed = address.trim();
  return TON_FRIENDLY_REGEX.test(trimmed) || TON_RAW_REGEX.test(trimmed);
}

export function isValidTrc20Address(address: string): boolean {
  const trimmed = address.trim();
  return TRC20_REGEX.test(trimmed);
}

export function validateWalletAddress(
  method: WithdrawMethod,
  address: string
): { ok: true } | { ok: false; error: string } {
  if (typeof address !== 'string' || !address.trim()) {
    return { ok: false, error: 'Wallet address is required' };
  }

  if (method === 'TON' || method === 'USDT_TON') {
    if (!isValidTonAddress(address)) {
      return {
        ok: false,
        error:
          'Invalid TON address. Expected 48-char EQ/UQ/kQ base64url address or raw 0:<64-hex> format.',
      };
    }
    return { ok: true };
  }

  if (method === 'USDT_TRC20') {
    if (!isValidTrc20Address(address)) {
      return {
        ok: false,
        error:
          'Invalid TRC20 address. Expected a 34-character TRON address starting with "T".',
      };
    }
    return { ok: true };
  }

  return { ok: false, error: 'Unsupported withdraw method' };
}

export type AdminTransitionResult =
  | { ok: true; shouldRefund: boolean; refundAmount: number }
  | { ok: false; error: string };

/**
 * Validates admin withdraw status transitions and determines whether points must be refunded.
 * Refund occurs strictly when transitioning from PENDING -> REJECTED.
 */
export function computeAdminWithdrawTransition(
  currentStatus: string,
  nextStatus: string,
  amountPoints: number
): AdminTransitionResult {
  if (!['APPROVED', 'PAID', 'REJECTED'].includes(nextStatus)) {
    return {
      ok: false,
      error: 'Status must be one of APPROVED, PAID, or REJECTED',
    };
  }

  if (currentStatus === 'REJECTED') {
    return {
      ok: false,
      error: 'Cannot modify a withdraw request that was already REJECTED',
    };
  }

  if (currentStatus === 'PAID') {
    return {
      ok: false,
      error: 'Cannot modify a withdraw request that was already PAID',
    };
  }

  const shouldRefund =
    currentStatus === 'PENDING' && nextStatus === 'REJECTED';

  return {
    ok: true,
    shouldRefund,
    refundAmount: shouldRefund ? Math.max(0, amountPoints) : 0,
  };
}
