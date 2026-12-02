import { useMemo, useState } from 'react';
import {
  Brain,
  Check,
  ChevronRight,
  Disc3,
  Lock,
  Play,
  Sparkles,
  Zap,
} from 'lucide-react';
import { claimAdReward } from '../lib/api';
import { ADSGRAM_REWARD_BLOCK_ID, useAdsgram } from '../hooks/useAdsgram';
import { impactOccurred, notificationOccurred } from '../lib/telegram';
import { Coin3D, Flame3D, TreasureChest3D } from './GameIcons';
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
          `Check-in doubled! +${res.pointsAwarded} bonus points!`,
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

  const day7 = CHECKIN_SCHEDULE[6];
  const day7Claimed = 7 <= streakState.claimedThroughDay;
  const day7IsToday = streakState.activeDay === 7;

  return (
    <div className="space-y-5">
      {/* 7-Day Daily Check-In Streak Card */}
      <section className="glass-card rounded-3xl p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-white">
              7-Day Daily Check-In
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              {streakState.checkedInToday
                ? `Streak active: Day ${streakState.claimedThroughDay} of 7 claimed`
                : `Claim Day ${streakState.activeDay} reward to keep your streak`}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-xs font-extrabold text-amber-300">
            <Flame3D className="h-4 w-4" />
            <span>{profile.user.streakCount}d</span>
          </span>
        </div>

        {/* Days 1-6 Glowing Tiles */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {CHECKIN_SCHEDULE.slice(0, 6).map(({ day, points }) => {
            const isClaimed = day <= streakState.claimedThroughDay;
            const isToday = day === streakState.activeDay;

            return (
              <div
                key={day}
                className={`relative flex flex-col items-center justify-center rounded-2xl border px-2 py-3 text-center transition-all ${
                  isToday
                    ? 'border-sky-400/80 bg-sky-500/15'
                    : isClaimed
                      ? 'border-emerald-400/35 bg-emerald-500/10'
                      : 'border-white/10 bg-slate-950/60 opacity-80'
                }`}
                style={
                  isToday
                    ? {
                        boxShadow:
                          'inset 0 1px 0 rgba(186,230,253,0.45), 0 0 20px rgba(56,189,248,0.22)',
                      }
                    : undefined
                }
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Day {day}
                </span>
                <div className="mt-1.5 flex items-center justify-center gap-1">
                  <Coin3D className="h-4 w-4" />
                  <span
                    className={`text-sm font-extrabold tabular-nums ${
                      isToday
                        ? 'text-sky-100'
                        : isClaimed
                          ? 'text-emerald-300'
                          : 'text-slate-200'
                    }`}
                  >
                    +{points}
                  </span>
                </div>
                <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold">
                  {isClaimed ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      <span className="text-emerald-400">Claimed</span>
                    </>
                  ) : isToday ? (
                    <span className="rounded-full bg-sky-400/20 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-sky-200">
                      Ready
                    </span>
                  ) : (
                    <>
                      <Lock className="h-2.5 w-2.5 text-slate-500" />
                      <span className="text-slate-500">Locked</span>
                    </>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {/* Standout Golden Day-7 Treasure Chest Card */}
        <div
          className={`mt-3 flex items-center justify-between rounded-2xl px-4 py-3.5 transition-all ${
            day7Claimed
              ? 'border border-emerald-400/35 bg-emerald-500/10'
              : 'glass-card-gold'
          }`}
          style={
            day7IsToday
              ? {
                  boxShadow:
                    'inset 0 1px 0 rgba(254,249,195,0.5), 0 0 26px rgba(245,158,11,0.3)',
                }
              : undefined
          }
        >
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-500/20">
              <TreasureChest3D className="h-9 w-9" />
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                Day 7 Jackpot Chest
              </p>
              <p className="mt-0.5 text-xs text-amber-100/75">
                {day7Claimed
                  ? 'Jackpot chest claimed!'
                  : day7IsToday
                    ? 'Ready to unlock today!'
                    : 'Complete 7 consecutive days'}
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="flex items-center justify-end gap-1">
              <Coin3D className="h-4 w-4" />
              <span className="text-base font-extrabold tabular-nums text-amber-300">
                +{day7.points}
              </span>
            </div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/70">
              points
            </p>
          </div>
        </div>

        {/* Error banner */}
        {checkInError && (
          <p className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200">
            {checkInError}
          </p>
        )}

        {/* 3D Action Button Area */}
        <div className="mt-4 space-y-2.5">
          {!streakState.checkedInToday && activeReward !== null ? (
            <button
              type="button"
              onClick={() => void onClaimCheckIn()}
              disabled={checkingIn}
              className="btn-3d-primary flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-extrabold"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {checkingIn
                  ? 'Claiming Reward...'
                  : `Claim Day ${streakState.activeDay} (+${activeReward} pts)`}
              </span>
            </button>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between rounded-2xl border border-emerald-400/35 bg-emerald-500/12 px-4 py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                  <Check className="h-4 w-4" />
                  <span>Checked in for today (UTC)</span>
                </span>
                {lastAwardedPoints !== null && (
                  <span className="font-extrabold text-emerald-200">
                    +{lastAwardedPoints} pts
                  </span>
                )}
              </div>

              {doubledToday ? (
                <div className="flex items-center justify-center gap-1.5 rounded-2xl border border-amber-400/35 bg-amber-500/12 px-4 py-2.5 text-xs font-bold text-amber-200">
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  <span>2x Check-In Reward Doubled Today</span>
                </div>
              ) : (
                (canDoubleWithAd || streakState.checkedInToday) && (
                  <button
                    type="button"
                    disabled={showingDoubleAd || doubling}
                    onClick={() => void handleWatchDoubleAd()}
                    className="btn-3d-gold flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-extrabold"
                  >
                    <Play className="h-4 w-4 fill-current" />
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

      {/* Quick-Action Arcade Cards */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
          Arcade Modes
        </h2>

        <div className="grid grid-cols-1 gap-2.5">
          <button
            type="button"
            onClick={() => handleQuickJump('quiz')}
            className="glass-card btn-3d-option flex items-center justify-between rounded-2xl p-4 text-left hover:border-sky-400/45"
          >
            <div className="flex items-center gap-3.5">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-sky-400/40"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(56,189,248,0.28) 0%, rgba(37,99,235,0.25) 100%)',
                }}
              >
                <Brain className="h-6 w-6 text-sky-300" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-white">Daily Quiz</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {profile.stats.totalQuestionsCount} trivia challenges ready
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-500" />
          </button>

          <button
            type="button"
            onClick={() => handleQuickJump('spin')}
            className="glass-card btn-3d-option flex items-center justify-between rounded-2xl p-4 text-left hover:border-fuchsia-400/45"
          >
            <div className="flex items-center gap-3.5">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-fuchsia-400/40"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(232,121,249,0.28) 0%, rgba(124,58,237,0.25) 100%)',
                }}
              >
                <Disc3 className="h-6 w-6 text-fuchsia-300" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-white">Lucky Spin</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Spin the golden wheel for bonus points &amp; energy
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-500" />
          </button>

          <button
            type="button"
            onClick={() => handleQuickJump('earn')}
            className="glass-card btn-3d-option flex items-center justify-between rounded-2xl p-4 text-left hover:border-emerald-400/45"
          >
            <div className="flex items-center gap-3.5">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-emerald-400/40"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(52,211,153,0.28) 0%, rgba(5,150,105,0.25) 100%)',
                }}
              >
                <Zap className="h-6 w-6 text-emerald-300" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-white">
                  Earn &amp; Tasks
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Watch rewarded ads &amp; claim bonus missions
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-500" />
          </button>
        </div>
      </section>
    </div>
  );
}
