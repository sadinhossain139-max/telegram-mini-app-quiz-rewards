import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToastType } from '../types/user';

export const ADSGRAM_REWARD_BLOCK_ID =
  import.meta.env.VITE_ADSGRAM_REWARD_BLOCK_ID || '1234';
export const ADSGRAM_INTERSTITIAL_BLOCK_ID =
  import.meta.env.VITE_ADSGRAM_INTERSTITIAL_BLOCK_ID || 'int-1234';
export const ADSGRAM_TASK_BLOCK_ID =
  import.meta.env.VITE_ADSGRAM_TASK_BLOCK_ID || 'task-1234';
export const ADSGRAM_DEBUG =
  (import.meta.env.VITE_ADSGRAM_DEBUG ?? 'true') === 'true';

export interface ShowPromiseResult {
  done: boolean;
  description: string;
  state: 'load' | 'render' | 'playing' | 'destroy';
  error: boolean;
}

type AdsgramEventName =
  | 'onReward'
  | 'onComplete'
  | 'onSkip'
  | 'onError'
  | 'onBannerNotFound'
  | 'onNonStopShow'
  | 'onTooLongSession';

interface AdsgramAdController {
  show: () => Promise<ShowPromiseResult>;
  addEventListener?: (
    event: AdsgramEventName,
    handler: (result?: ShowPromiseResult) => void
  ) => void;
  removeEventListener?: (
    event: AdsgramEventName,
    handler: (result?: ShowPromiseResult) => void
  ) => void;
  destroy?: () => void;
}

declare global {
  interface Window {
    Adsgram?: {
      init: (params: {
        blockId: string;
        debug?: boolean;
        debugBannerType?: string;
      }) => AdsgramAdController;
    };
  }
}

export interface UseAdsgramOptions {
  blockId: string;
  debug?: boolean;
  onReward?: () => void | Promise<void>;
  onComplete?: () => void;
  onSkip?: () => void;
  onError?: (message: string) => void;
  onBannerNotFound?: () => void;
  onNonStopShow?: () => void;
  onTooLongSession?: () => void;
  onToast?: (message: string, type: ToastType) => void;
}

export function useAdsgram({
  blockId,
  debug = ADSGRAM_DEBUG,
  onReward,
  onComplete,
  onSkip,
  onError,
  onBannerNotFound,
  onNonStopShow,
  onTooLongSession,
  onToast,
}: UseAdsgramOptions) {
  const [isShowing, setIsShowing] = useState(false);
  const controllerRef = useRef<AdsgramAdController | null>(null);

  const callbacksRef = useRef({
    onReward,
    onComplete,
    onSkip,
    onError,
    onBannerNotFound,
    onNonStopShow,
    onTooLongSession,
    onToast,
  });

  useEffect(() => {
    callbacksRef.current = {
      onReward,
      onComplete,
      onSkip,
      onError,
      onBannerNotFound,
      onNonStopShow,
      onTooLongSession,
      onToast,
    };
  }, [
    onReward,
    onComplete,
    onSkip,
    onError,
    onBannerNotFound,
    onNonStopShow,
    onTooLongSession,
    onToast,
  ]);

  useEffect(() => {
    if (!window.Adsgram?.init) {
      controllerRef.current = null;
      return;
    }

    const controller = window.Adsgram.init({ blockId, debug });
    controllerRef.current = controller;

    const handleSkip = () => {
      callbacksRef.current.onSkip?.();
      callbacksRef.current.onToast?.('Ad skipped before reward completed.', 'info');
    };
    const handleBannerNotFound = () => {
      callbacksRef.current.onBannerNotFound?.();
      callbacksRef.current.onToast?.(
        'No ad available right now. Try again shortly.',
        'info'
      );
    };
    const handleNonStopShow = () => {
      callbacksRef.current.onNonStopShow?.();
      callbacksRef.current.onToast?.(
        'Please wait a moment before watching another ad.',
        'info'
      );
    };
    const handleTooLongSession = () => {
      callbacksRef.current.onTooLongSession?.();
      callbacksRef.current.onToast?.(
        'Session expired. Reopen the Mini App to watch ads.',
        'error'
      );
    };
    const handleError = (result?: ShowPromiseResult) => {
      const msg = result?.description || 'Ad playback error';
      callbacksRef.current.onError?.(msg);
      callbacksRef.current.onToast?.(msg, 'error');
    };

    controller.addEventListener?.('onSkip', handleSkip);
    controller.addEventListener?.('onBannerNotFound', handleBannerNotFound);
    controller.addEventListener?.('onNonStopShow', handleNonStopShow);
    controller.addEventListener?.('onTooLongSession', handleTooLongSession);
    controller.addEventListener?.('onError', handleError);

    return () => {
      controller.removeEventListener?.('onSkip', handleSkip);
      controller.removeEventListener?.('onBannerNotFound', handleBannerNotFound);
      controller.removeEventListener?.('onNonStopShow', handleNonStopShow);
      controller.removeEventListener?.('onTooLongSession', handleTooLongSession);
      controller.removeEventListener?.('onError', handleError);
      controller.destroy?.();
      controllerRef.current = null;
    };
  }, [blockId, debug]);

  const showAd = useCallback(async (): Promise<boolean> => {
    if (isShowing) return false;
    setIsShowing(true);

    try {
      const controller = controllerRef.current;

      // Safe dev fallback simulator when window.Adsgram is unavailable in local browser preview
      if (!controller) {
        if (debug) {
          callbacksRef.current.onToast?.(
            `[Dev AdsGram] Simulating ad (${blockId})...`,
            'info'
          );
          await new Promise((resolve) => window.setTimeout(resolve, 600));
          await callbacksRef.current.onReward?.();
          callbacksRef.current.onComplete?.();
          return true;
        }

        callbacksRef.current.onBannerNotFound?.();
        callbacksRef.current.onToast?.(
          'AdsGram SDK is unavailable in this environment.',
          'error'
        );
        return false;
      }

      const result = await controller.show();
      if (result.done && !result.error) {
        await callbacksRef.current.onReward?.();
        callbacksRef.current.onComplete?.();
        return true;
      }

      callbacksRef.current.onSkip?.();
      return false;
    } catch (err) {
      const result = err as Partial<ShowPromiseResult> | undefined;
      const msg =
        result?.description ||
        (err instanceof Error ? err.message : 'Unable to display ad');

      if (/banner/i.test(msg)) {
        callbacksRef.current.onBannerNotFound?.();
      } else if (/skip/i.test(msg)) {
        callbacksRef.current.onSkip?.();
      } else if (/non.?stop/i.test(msg)) {
        callbacksRef.current.onNonStopShow?.();
      } else if (/session/i.test(msg)) {
        callbacksRef.current.onTooLongSession?.();
      } else {
        callbacksRef.current.onError?.(msg);
      }

      callbacksRef.current.onToast?.(msg, 'error');
      return false;
    } finally {
      setIsShowing(false);
    }
  }, [blockId, debug, isShowing]);

  return { showAd, isShowing };
}
