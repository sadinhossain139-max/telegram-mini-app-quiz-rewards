import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FlaskConical,
  Play,
  Sparkles,
} from 'lucide-react';
import { claimAdReward } from '../lib/api';
import {
  ADSGRAM_DEBUG,
  ADSGRAM_REWARD_BLOCK_ID,
  ADSGRAM_TASK_BLOCK_ID,
  useAdsgram,
} from '../hooks/useAdsgram';
import { impactOccurred, notificationOccurred } from '../lib/telegram';
import { Coin3D, EnergyBolt3D } from './GameIcons';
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
            ? `Refilled +${res.energyAwarded} Energy!`
            : 'Energy is already full!',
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
      <section className="glass-card rounded-3xl p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-white">
              Rewarded Ad Quota
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Watch ads for energy, hints, extra spins &amp; 2x rewards
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-xs font-extrabold tabular-nums text-emerald-300">
            {dailyCount}/{dailyCap}
          </span>
        </div>

        <div className="mt-3.5 h-2.5 overflow-hidden rounded-full border border-white/10 bg-slate-900/90 p-[1px]">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${quotaPercent}%`,
              background: 'linear-gradient(90deg, #34d399 0%, #38bdf8 100%)',
              boxShadow: '0 0 12px rgba(52, 211, 153, 0.5)',
            }}
          />
        </div>

        <div className="mt-3 flex items-center justify-between text-xs">
          {cooldownSeconds > 0 ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
              <Clock className="h-3.5 w-3.5" />
              <span>Cooldown active: {cooldownSeconds}s remaining</span>
            </span>
          ) : dailyCount >= dailyCap ? (
            <span className="font-semibold text-slate-400">
              Daily rewarded ad limit reached. Resets at 00:00 UTC.
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Ready to watch rewarded ads</span>
            </span>
          )}
        </div>
      </section>

      {/* Quick Refill +2 Energy Card */}
      <section className="glass-card rounded-3xl p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/35"
              style={{
                background:
                  'linear-gradient(135deg, rgba(6,182,212,0.28) 0%, rgba(2,132,199,0.22) 100%)',
              }}
            >
              <EnergyBolt3D className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-white">
                Refill +2 Energy
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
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
          className="btn-3d-primary mt-4 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-extrabold"
        >
          <Play className="h-4 w-4 fill-current" />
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

      {/* Native AdsGram Partner Tasks Card */}
      <section className="glass-card rounded-3xl p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-white">Partner Tasks</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Complete sponsored AdsGram tasks for bonus points
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-xs font-extrabold text-amber-300">
            <Coin3D className="h-3.5 w-3.5" />
            <span>+40 pts</span>
          </span>
        </div>

        <div className="glass-subcard mt-4 rounded-2xl p-3.5">
          <adsgram-task
            ref={taskElementRef}
            data-block-id={ADSGRAM_TASK_BLOCK_ID}
            data-debug={ADSGRAM_DEBUG ? 'true' : 'false'}
            className="block w-full"
          >
            <span
              slot="reward"
              className="text-xs font-extrabold text-amber-300"
            >
              +40 pts
            </span>
            <div
              slot="button"
              className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-sky-500 px-3.5 py-1.5 text-xs font-extrabold text-slate-950"
            >
              Go
            </div>
            <div
              slot="claim"
              className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-emerald-400 px-3.5 py-1.5 text-xs font-extrabold text-slate-950"
            >
              Claim +40
            </div>
            <div
              slot="done"
              className="inline-flex items-center justify-center rounded-xl bg-slate-800 px-3.5 py-1.5 text-xs font-bold text-slate-400"
            >
              Done
            </div>
          </adsgram-task>

          {ADSGRAM_DEBUG && (
            <div className="mt-3 border-t border-white/10 pt-3">
              <button
                type="button"
                disabled={claimingTask}
                onClick={() => {
                  impactOccurred('light');
                  void handleClaimTaskBonus();
                }}
                className="btn-3d-dark flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold text-amber-200"
              >
                {claimingTask ? (
                  <Sparkles className="h-3.5 w-3.5 animate-pulse text-amber-300" />
                ) : (
                  <FlaskConical className="h-3.5 w-3.5 text-amber-300" />
                )}
                <span>
                  {claimingTask
                    ? 'Claiming Task Bonus...'
                    : '[Dev] Simulate Task Reward (+40 pts)'}
                </span>
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
