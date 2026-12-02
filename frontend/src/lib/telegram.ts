export type HapticImpactStyle = 'light' | 'medium' | 'heavy' | 'rigid' | 'soft';
export type HapticNotificationType = 'error' | 'success' | 'warning';

interface TelegramHapticFeedback {
  impactOccurred?: (style: HapticImpactStyle) => void;
  notificationOccurred?: (type: HapticNotificationType) => void;
}

interface TelegramWebAppInstance {
  initData: string;
  initDataUnsafe?: {
    start_param?: string;
    user?: {
      id: number;
      first_name: string;
      username?: string;
    };
  };
  HapticFeedback?: TelegramHapticFeedback;
  openTelegramLink?: (url: string) => void;
  ready: () => void;
  expand: () => void;
  colorScheme?: 'light' | 'dark';
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

export function getTelegramWebApp(): TelegramWebAppInstance | null {
  return window.Telegram?.WebApp ?? null;
}

export function initTelegramWebApp(): {
  initData: string;
  startParam?: string;
  isTelegramEnv: boolean;
} {
  const tg = getTelegramWebApp();
  if (tg) {
    tg.ready();
    tg.expand();
  }

  const initData = tg?.initData ?? '';
  const urlParams = new URLSearchParams(window.location.search);
  const startParam =
    tg?.initDataUnsafe?.start_param || urlParams.get('ref') || undefined;

  return {
    initData,
    startParam,
    isTelegramEnv: Boolean(initData),
  };
}

/**
 * Safely triggers Telegram WebApp HapticFeedback.impactOccurred.
 * Falls back to a no-op outside Telegram (browser dev mode).
 */
export function impactOccurred(style: HapticImpactStyle = 'light'): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.impactOccurred?.(style);
  } catch {
    // No-op in unsupported environments
  }
}

/**
 * Safely triggers Telegram WebApp HapticFeedback.notificationOccurred.
 * Falls back to a no-op outside Telegram (browser dev mode).
 */
export function notificationOccurred(type: HapticNotificationType): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.notificationOccurred?.(type);
  } catch {
    // No-op in unsupported environments
  }
}

/**
 * Opens a Telegram share/invite link natively inside Telegram WebApp,
 * falling back to window.open in local browser preview.
 */
export function openTelegramLink(url: string): void {
  const tg = getTelegramWebApp();
  if (tg?.openTelegramLink) {
    tg.openTelegramLink(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
