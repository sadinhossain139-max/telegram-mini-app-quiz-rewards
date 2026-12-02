import { useMemo, useState } from 'react';
import { claimAdReward } from '../lib/api';
import { ADSGRAM_REWARD_BLOCK_ID, useAdsgram } from '../hooks/useAdsgram';
import { impactOccurred, notificationOccurred } from '../lib/telegram';
import type {
  AdStatusResponse,
  ProfileResponse,
  TabId,
  ToastType,
  UserProfile,
} from '../types/user';

const CHECKIN_SCHEDULE = [
  { day: 1, points: 20 },
  { day: 2, points: 40 },
  { day: 3, points: 60 },
  { day: 4, points: 80 },
  { day: 5, points: 120 },
  { day: 6, points: 160 },
  { day: 7, points: 300 },
] as const;

function getUtcDayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) /
      86_400_000
  );
}

interface HomeTabProps {
  initData: string;
  profile: ProfileResponse;
  adStatus: AdStatusResponse | null;
  checkingIn: boolean;
  lastAwardedPoints: number | null;
  canDoubleWithAd: boolean;
  checkInError: string | null;
  onClaimCheckIn: () => Promise<void>;
  onUserUpdate: (user: UserProfile) => void;
  onAdStatusUpdate: (status: AdStatusResponse) => void;
  onToast: (message: string, type: ToastType) => void;
  onNavigateTab: (tab: TabId) => void;
}

export function HomeTab({
  initData,
  profile,
  adStatus,
  checkingIn,
  lastAwardedPoints,
  canDoubleWithAd,
  checkInError,
  onClaimCheckIn,
  onUserUpdate,
  onAdStatusUpdate,
  onToast,
  onNavigateTab,
}: HomeTabProps) {
  const [doubling, setDoubling] = useState(false);

  const streakState = useMemo(() => {
    const { streakCount, lastCheckInDate } = profile.user;
    const todayUtc = getUtcDayNumber(new Date());

    if (!lastCheckInDate) {
      return {
        checkedInToday: false,
        claimedThroughDay: 0,
        activeDay: 1,
      };
    }

    const lastUtc = getUtcDayNumber(new Date(lastCheckInDate));
    const diff = todayUtc - lastUtc;

    if (diff === 0) {
      const claimed = Math.min(7, Math.max(1, streakCount));
      return {
        checkedInToday: true,
        claimedThroughDay: claimed,
        activeDay: null as number | null,
      };
    }

    if (diff === 1) {
      const normalized = streakCount >= 1 ? streakCount : 0;
      const nextDay = (normalized % 7) + 1;
      return {
        checkedInToday: false,
        claimedThroughDay: nextDay === 1 ? 0 : normalized,
        activeDay: nextDay,
      };
    }

    return {
      checkedInToday: false,
      claimedThroughDay: 0,
      activeDay: 1,
    };
  }, [profile.user]);

  const activeReward = streakState.activeDay
    ? CHECKIN_SCHEDULE[streakState.activeDay - 1].points
    : null;

  const doubledToday = Boolean(adStatus?.doubledCheckInToday);

  const { showAd: showDoubleAd, isShowing: showingDoubleAd } = useAdsgram({
    blockId: ADSGRAM_REWARD_BLOCK_ID,
    onToast,
    onReward: async () => {
      setDoubling(true);
      try {
        const res = await claimAdReward(initData, 'CHECKIN_DOUBLE', 'REWARD');
        onUserUpdate(res.user);
        onAdStatusUpdate(res.adStatus);
        notificationOccurred('success');
        onToast(
          `🎉 Check-in doubled! +${res.pointsAwarded} bonus points!`,
          'success'
        );
      } catch (err) {
        notificationOccurred('error');
        onToast(
          err instanceof Error
            ? err.message
            : 'Could not double check-in reward',
          'error'
        );
      } finally {
        setDoubling(false);
      }
    },
  });

  const handleWatchDoubleAd = async () => {
    impactOccurred('medium');
    await showDoubleAd();
  };

  const handleQuickJump = (tab: TabId) => {
    impactOccurred('light');
    onNavigateTab(tab);
  };

  return (
    <div className="space-y-5">
      {/* Daily Check-In Streak Card */}
      <section className="rounded-2xl border border-slate-800/90 bg-slate-900/80 p-4 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">
              7-Day Daily Check-In
            </h2>
            <p className="text-xs text-slate-400">
              {streakState.checkedInToday
                ? `Streak active: Day ${streakState.claimedThroughDay} of 7 claimed`
                : `Claim Day ${streakState.activeDay} reward to keep your streak`}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/30">
            <span>🔥</span>
            <span>{profile.user.streakCount}d</span>
          </span>
        </div>

        {/* Days 1-6 Grid */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {CHECKIN_SCHEDULE.slice(0, 6).map(({ day, points }) => {
            const isClaimed = day <= streakState.claimedThroughDay;
            const isToday = day === streakState.activeDay;

            return (
              <div
                key={day}
                className={`relative flex flex-col items-center justify-center rounded-xl border px-2 py-3 text-center transition-all ${
                  isToday
                    ? 'border-sky-400 bg-sky-500/15 shadow-md shadow-sky-500/10 ring-1 ring-sky-400/50'
                    : isClaimed
                      ? 'border-emerald-500/30 bg-emerald-500/10'
                      : 'border-slate-800 bg-slate-950/60 opacity-75'
                }`}
              >
                <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                  Day {day}
                </span>
                <span
                  className={`mt-1 text-sm font-bold ${
                    isToday
                      ? 'text-sky-200'
                      : isClaimed
                        ? 'text-emerald-300'
                        : 'text-slate-200'
                  }`}
                >
                  +{points}
                </span>
                <span className="mt-1 text-[10px] font-semibold">
                  {isClaimed ? (
                    <span className="text-emerald-400">✓ Claimed</span>
                  ) : isToday ? (
                    <span className="text-sky-300">Today</span>
                  ) : (
                    <span className="text-slate-500">Locked</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {/* Day 7 Jackpot Card */}
        {(() => {
          const day7 = CHECKIN_SCHEDULE[6];
          const isClaimed = 7 <= streakState.claimedThroughDay;
          const isToday = streakState.activeDay === 7;

          return (
            <div
              className={`mt-2.5 flex items-center justify-between rounded-xl border px-4 py-3 transition-all ${
                isToday
                  ? 'border-amber-400 bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-amber-500/20 ring-1 ring-amber-400/50'
                  : isClaimed
                    ? 'border-emerald-500/30 bg-emerald-500/10'
                    : 'border-slate-800 bg-slate-950/60 opacity-80'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/20 text-lg">
                  🎁
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-300">
                    Day 7 Jackpot
                  </p>
                  <p className="text-xs text-slate-400">
                    {isClaimed
                      ? 'Jackpot claimed!'
                      : isToday
                        ? 'Ready to claim today!'
                        : 'Complete 7 consecutive days'}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-base font-extrabold text-amber-300">
                  +{day7.points}
                </p>
                <p className="text-[10px] text-slate-400">points</p>
              </div>
            </div>
          );
        })()}

        {/* Error banner */}
        {checkInError && (
          <p className="mt-3 rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-200 ring-1 ring-rose-500/30">
            {checkInError}
          </p>
        )}

        {/* Action Button Area */}
        <div className="mt-4 space-y-2.5">
          {!streakState.checkedInToday && activeReward !== null ? (
            <button
              type="button"
              onClick={() => void onClaimCheckIn()}
              disabled={checkingIn}
              className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-sky-500/20 transition active:scale-[0.98] disabled:opacity-60"
            >
              {checkingIn
                ? 'Claiming...'
                : `Claim Day ${streakState.activeDay} (+${activeReward} pts)`}
            </button>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-emerald-300">
                  ✓ Checked in for today (UTC)
                </span>
                {lastAwardedPoints !== null && (
                  <span className="font-bold text-emerald-200">
                    +{lastAwardedPoints} pts
                  </span>
                )}
              </div>

              {doubledToday ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-center text-xs font-semibold text-amber-300">
                  ✨ 2x Check-In Reward Doubled Today
                </div>
              ) : (
                (canDoubleWithAd || streakState.checkedInToday) && (
                  <button
                    type="button"
                    disabled={showingDoubleAd || doubling}
                    onClick={() => void handleWatchDoubleAd()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/20 to-orange-500/20 px-4 py-3 text-sm font-bold text-amber-200 transition hover:from-amber-500/30 hover:to-orange-500/30 active:scale-[0.98] disabled:opacity-55"
                  >
                    <span>🎬</span>
                    <span>
                      {showingDoubleAd || doubling
                        ? 'Loading Rewarded Ad...'
                        : '2x Reward (Watch Ad)'}
                    </span>
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </section>

      {/* Quick-Action Cards */}
      <section className="space-y-2.5">
        <h3 className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Quick Actions
        </h3>

        <div className="grid grid-cols-1 gap-2.5">
          <button
            type="button"
            onClick={() => handleQuickJump('quiz')}
            className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/75 p-4 text-left transition hover:border-sky-500/40 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-xl ring-1 ring-sky-500/30">
                🧠
              </div>
              <div>
                <p className="text-sm font-bold text-white">Daily Quiz</p>
                <p className="text-xs text-slate-400">
                  {profile.stats.totalQuestionsCount} trivia questions ready
                </p>
              </div>
            </div>
            <span className="text-slate-500">→</span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickJump('spin')}
            className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/75 p-4 text-left transition hover:border-fuchsia-500/40 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-fuchsia-500/15 text-xl ring-1 ring-fuchsia-500/30">
                🎡
              </div>
              <div>
                <p className="text-sm font-bold text-white">Lucky Spin</p>
                <p className="text-xs text-slate-400">
                  Spin the wheel for bonus points &amp; energy
                </p>
              </div>
            </div>
            <span className="text-slate-500">→</span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickJump('earn')}
            className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/75 p-4 text-left transition hover:border-emerald-500/40 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-xl ring-1 ring-emerald-500/30">
                ⚡
              </div>
              <div>
                <p className="text-sm font-bold text-white">Earn &amp; Tasks</p>
                <p className="text-xs text-slate-400">
                  Watch rewarded ads &amp; claim bonus missions
                </p>
              </div>
            </div>
            <span className="text-slate-500">→</span>
          </button>
        </div>
      </section>
    </div>
  );
}
