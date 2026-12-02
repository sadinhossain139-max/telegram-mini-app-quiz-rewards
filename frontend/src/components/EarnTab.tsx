import { useCallback, useEffect, useRef, useState } from 'react';
import { claimAdReward } from '../lib/api';
import {
  ADSGRAM_DEBUG,
  ADSGRAM_REWARD_BLOCK_ID,
  ADSGRAM_TASK_BLOCK_ID,
  useAdsgram,
} from '../hooks/useAdsgram';
import { impactOccurred, notificationOccurred } from '../lib/telegram';
import type { AdStatusResponse, ToastType, UserProfile } from '../types/user';

interface EarnTabProps {
  initData: string;
  user: UserProfile;
  adStatus: AdStatusResponse | null;
  onUserUpdate: (user: UserProfile) => void;
  onAdStatusUpdate: (status: AdStatusResponse) => void;
  onRefreshAdStatus: () => Promise<void>;
  onToast: (message: string, type: ToastType) => void;
}

export function EarnTab({
  initData,
  user,
  adStatus,
  onUserUpdate,
  onAdStatusUpdate,
  onRefreshAdStatus,
  onToast,
}: EarnTabProps) {
  const [cooldownSeconds, setCooldownSeconds] = useState(
    adStatus?.cooldownRemainingSeconds ?? 0
  );
  const [claimingTask, setClaimingTask] = useState(false);
  const [claimingEnergy, setClaimingEnergy] = useState(false);
  const taskElementRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    void onRefreshAdStatus();
  }, [onRefreshAdStatus]);

  useEffect(() => {
    setCooldownSeconds(adStatus?.cooldownRemainingSeconds ?? 0);
  }, [adStatus?.cooldownRemainingSeconds]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const id = window.setInterval(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownSeconds]);

  const handleClaimTaskBonus = useCallback(async () => {
    if (claimingTask) return;
    setClaimingTask(true);
    try {
      const res = await claimAdReward(initData, 'TASK_BONUS', 'TASK');
      onUserUpdate(res.user);
      onAdStatusUpdate(res.adStatus);
      notificationOccurred('success');
      onToast(`Task complete! +${res.pointsAwarded} points earned.`, 'success');
    } catch (err) {
      notificationOccurred('error');
      onToast(
        err instanceof Error ? err.message : 'Failed to claim task bonus',
        'error'
      );
    } finally {
      setClaimingTask(false);
    }
  }, [claimingTask, initData, onAdStatusUpdate, onToast, onUserUpdate]);

  useEffect(() => {
    const el = taskElementRef.current;
    if (!el) return;

    const onTaskReward = () => {
      void handleClaimTaskBonus();
    };
    const onTaskError = () => {
      onToast('Task could not be loaded right now.', 'info');
    };

    el.addEventListener('reward', onTaskReward);
    el.addEventListener('error', onTaskError);
    return () => {
      el.removeEventListener('reward', onTaskReward);
      el.removeEventListener('error', onTaskError);
    };
  }, [handleClaimTaskBonus, onToast]);

  const { showAd: showEnergyAd, isShowing: showingEnergyAd } = useAdsgram({
    blockId: ADSGRAM_REWARD_BLOCK_ID,
    onToast,
    onReward: async () => {
      setClaimingEnergy(true);
      try {
        const res = await claimAdReward(initData, 'ENERGY_REFILL', 'REWARD');
        onUserUpdate(res.user);
        onAdStatusUpdate(res.adStatus);
        notificationOccurred('success');
        onToast(
          res.energyAwarded > 0
            ? `⚡ Refilled +${res.energyAwarded} Energy!`
            : '⚡ Energy is already full!',
          'success'
        );
      } catch (err) {
        notificationOccurred('error');
        onToast(
          err instanceof Error ? err.message : 'Could not refill energy',
          'error'
        );
      } finally {
        setClaimingEnergy(false);
      }
    },
  });

  const handleRefillEnergyClick = async () => {
    impactOccurred('medium');
    await showEnergyAd();
  };

  const dailyCount = adStatus?.dailyRewardedCount ?? 0;
  const dailyCap = adStatus?.dailyRewardedCap ?? 12;
  const quotaPercent = Math.min(100, (dailyCount / dailyCap) * 100);
  const canWatchNow = dailyCount < dailyCap && cooldownSeconds === 0;

  return (
    <div className="space-y-4">
      {/* Daily Rewarded Ad Quota Card */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/85 p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">
              Rewarded Ad Quota
            </h2>
            <p className="text-xs text-slate-400">
              Watch ads for energy, hints, extra spins &amp; 2x rewards
            </p>
          </div>
          <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/30">
            {dailyCount}/{dailyCap}
          </span>
        </div>

        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-300"
            style={{ width: `${quotaPercent}%` }}
          />
        </div>

        <div className="mt-3 flex items-center justify-between text-xs">
          {cooldownSeconds > 0 ? (
            <span className="font-semibold text-amber-300">
              ⏳ Cooldown active: {cooldownSeconds}s remaining
            </span>
          ) : dailyCount >= dailyCap ? (
            <span className="font-semibold text-slate-400">
              Daily rewarded ad limit reached. Resets at 00:00 UTC.
            </span>
          ) : (
            <span className="font-semibold text-emerald-300">
              ✓ Ready to watch rewarded ads
            </span>
          )}
        </div>
      </section>

      {/* Quick Refill +2 Energy Card */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/15 text-xl ring-1 ring-cyan-500/30">
              ⚡
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                Refill +2 Energy
              </h3>
              <p className="text-xs text-slate-400">
                Current energy: {user.energy}/5 (capped at 5)
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={
            !canWatchNow ||
            showingEnergyAd ||
            claimingEnergy ||
            user.energy >= 5
          }
          onClick={() => void handleRefillEnergyClick()}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-sky-500/20 transition active:scale-[0.98] disabled:opacity-50"
        >
          <span>🎬</span>
          <span>
            {user.energy >= 5
              ? 'Energy Full (5/5)'
              : showingEnergyAd || claimingEnergy
                ? 'Loading Ad...'
                : cooldownSeconds > 0
                  ? `Wait ${cooldownSeconds}s`
                  : 'Refill +2 Energy (Watch Ad)'}
          </span>
        </button>
      </section>

      {/* Native AdsGram Task Card */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Partner Tasks</h3>
            <p className="text-xs text-slate-400">
              Complete sponsored AdsGram tasks for bonus points
            </p>
          </div>
          <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-300 ring-1 ring-amber-500/30">
            +40 pts
          </span>
        </div>

        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
          <adsgram-task
            ref={taskElementRef}
            data-block-id={ADSGRAM_TASK_BLOCK_ID}
            data-debug={ADSGRAM_DEBUG ? 'true' : 'false'}
            className="block w-full"
          >
            <span
              slot="reward"
              className="text-xs font-bold text-amber-300"
            >
              +40 pts
            </span>
            <div
              slot="button"
              className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-slate-950"
            >
              Go
            </div>
            <div
              slot="claim"
              className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950"
            >
              Claim +40
            </div>
            <div
              slot="done"
              className="inline-flex items-center justify-center rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-400"
            >
              Done ✓
            </div>
          </adsgram-task>

          {ADSGRAM_DEBUG && (
            <div className="mt-3 border-t border-slate-800/80 pt-3">
              <button
                type="button"
                disabled={claimingTask}
                onClick={() => {
                  impactOccurred('light');
                  void handleClaimTaskBonus();
                }}
                className="w-full rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20 disabled:opacity-50"
              >
                {claimingTask
                  ? 'Claiming Task Bonus...'
                  : '🧪 [Dev] Simulate Task Reward (+40 pts)'}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
