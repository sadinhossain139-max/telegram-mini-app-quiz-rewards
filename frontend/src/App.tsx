import { useCallback, useEffect, useRef, useState } from 'react';
import {
  authenticateTelegram,
  claimDailyCheckIn,
  fetchAdStatus,
  fetchUserProfile,
} from './lib/api';
import {
  impactOccurred,
  initTelegramWebApp,
  notificationOccurred,
} from './lib/telegram';
import { HomeTab } from './components/HomeTab';
import { QuizTab } from './components/QuizTab';
import { SpinTab } from './components/SpinTab';
import { EarnTab } from './components/EarnTab';
import { FriendsTab } from './components/FriendsTab';
import type {
  AdStatusResponse,
  ProfileResponse,
  TabId,
  ToastType,
  UserProfile,
} from './types/user';

const MAX_ENERGY = 5;

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: string }> = [
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'quiz', label: 'Quiz', icon: '🧠' },
  { id: 'spin', label: 'Spin', icon: '🎡' },
  { id: 'earn', label: 'Earn', icon: '⚡' },
  { id: 'friends', label: 'Friends', icon: '👥' },
];

function getInitials(firstName: string): string {
  const parts = firstName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function App() {
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [adStatus, setAdStatus] = useState<AdStatusResponse | null>(null);
  const [initData, setInitData] = useState<string>('');
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Daily check-in state
  const [checkingIn, setCheckingIn] = useState(false);
  const [lastAwardedPoints, setLastAwardedPoints] = useState<number | null>(
    null
  );
  const [canDoubleWithAd, setCanDoubleWithAd] = useState(false);
  const [checkInError, setCheckInError] = useState<string | null>(null);

  // Lightweight global toast state
  const [toast, setToast] = useState<{
    message: string;
    type: ToastType;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    setToast({ message, type });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const refreshAdStatus = useCallback(
    async (overrideInitData?: string) => {
      try {
        const status = await fetchAdStatus(overrideInitData ?? initData);
        setAdStatus(status);
      } catch {
        // Non-fatal; status will retry when visiting Earn tab
      }
    },
    [initData]
  );

  const loadSession = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tg = initTelegramWebApp();
      setInitData(tg.initData);

      await authenticateTelegram(tg.initData, tg.startParam);
      const [profileRes, statusRes] = await Promise.all([
        fetchUserProfile(tg.initData),
        fetchAdStatus(tg.initData).catch(() => null),
      ]);
      setProfile(profileRes);
      if (statusRes) setAdStatus(statusRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const handleClaimCheckIn = async () => {
    if (checkingIn) return;
    setCheckingIn(true);
    setCheckInError(null);
    impactOccurred('medium');

    try {
      const result = await claimDailyCheckIn(initData);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              user: {
                ...prev.user,
                ...result.user,
              },
            }
          : prev
      );
      setLastAwardedPoints(result.awardedPoints);
      setCanDoubleWithAd(result.canDoubleWithAd);
      notificationOccurred('success');
      showToast(`Check-in claimed! +${result.awardedPoints} pts`, 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not complete check-in';
      setCheckInError(msg);
      showToast(msg, 'error');
      notificationOccurred('error');
    } finally {
      setCheckingIn(false);
    }
  };

  const handleTabChange = (tab: TabId) => {
    if (tab === activeTab) return;
    impactOccurred('light');
    setActiveTab(tab);
  };

  const handleUserUpdate = useCallback((updatedUser: UserProfile) => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            user: {
              ...prev.user,
              ...updatedUser,
            },
          }
        : prev
    );
  }, []);

  const handleAdStatusUpdate = useCallback((status: AdStatusResponse) => {
    setAdStatus(status);
  }, []);

  const energyValue = profile?.user.energy ?? 0;
  const energyPercent = Math.min(
    100,
    Math.max(0, (energyValue / MAX_ENERGY) * 100)
  );

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100">
      {/* Global Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-3 z-50 mx-auto max-w-md px-4"
        >
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-center text-xs font-semibold shadow-2xl backdrop-blur-md ${
              toast.type === 'success'
                ? 'border-emerald-400/40 bg-emerald-950/90 text-emerald-100'
                : toast.type === 'error'
                  ? 'border-rose-400/40 bg-rose-950/90 text-rose-100'
                  : 'border-sky-400/40 bg-slate-900/95 text-sky-100'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto max-w-md px-4 py-3">
          {profile ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                {/* Avatar + Name + Level */}
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-sm font-bold text-white shadow-md shadow-sky-500/20">
                    {getInitials(profile.user.firstName)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-white">
                        {profile.user.firstName}
                      </span>
                      <span className="shrink-0 rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 ring-1 ring-sky-500/30">
                        Lv. {profile.user.level}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-slate-400">
                      {profile.user.username
                        ? `@${profile.user.username}`
                        : `ID ${profile.user.telegramId}`}
                      {profile.isMock ? ' · Dev Mock' : ''}
                    </p>
                  </div>
                </div>

                {/* Points Balance */}
                <div className="shrink-0 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-right">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-amber-300/80">
                    Points
                  </p>
                  <p className="text-sm font-extrabold leading-tight text-amber-300">
                    🪙 {profile.user.points.toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Energy Bar (energy/5) */}
              <div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-400">⚡ Energy</span>
                  <span className="font-semibold text-cyan-300">
                    {energyValue}/{MAX_ENERGY}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-300 transition-all duration-300"
                    style={{ width: `${energyPercent}%` }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between py-1">
              <span className="text-sm font-bold text-white">
                Quiz &amp; Rewards
              </span>
              <span className="text-xs text-slate-400">Telegram Mini App</span>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-md px-4 pt-4 pb-24">
        {loading && !profile && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
            <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
            <p className="mt-3 text-sm text-slate-400">
              Authenticating with Telegram...
            </p>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-950/40 p-4 text-sm text-rose-200">
            <p className="font-semibold text-rose-100">Connection Error</p>
            <p className="mt-1 text-xs text-rose-200/80">{error}</p>
            <button
              type="button"
              onClick={() => void loadSession()}
              className="mt-3 rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/30"
            >
              Retry
            </button>
          </div>
        )}

        {profile && activeTab === 'home' && (
          <HomeTab
            initData={initData}
            profile={profile}
            adStatus={adStatus}
            checkingIn={checkingIn}
            lastAwardedPoints={lastAwardedPoints}
            canDoubleWithAd={canDoubleWithAd}
            checkInError={checkInError}
            onClaimCheckIn={handleClaimCheckIn}
            onUserUpdate={handleUserUpdate}
            onAdStatusUpdate={handleAdStatusUpdate}
            onToast={showToast}
            onNavigateTab={handleTabChange}
          />
        )}

        {profile && activeTab === 'quiz' && (
          <QuizTab
            initData={initData}
            user={profile.user}
            onUserUpdate={handleUserUpdate}
            onAdStatusUpdate={handleAdStatusUpdate}
            onToast={showToast}
          />
        )}

        {profile && activeTab === 'spin' && (
          <SpinTab
            initData={initData}
            onUserUpdate={handleUserUpdate}
            onAdStatusUpdate={handleAdStatusUpdate}
            onToast={showToast}
          />
        )}

        {profile && activeTab === 'earn' && (
          <EarnTab
            initData={initData}
            user={profile.user}
            adStatus={adStatus}
            onUserUpdate={handleUserUpdate}
            onAdStatusUpdate={handleAdStatusUpdate}
            onRefreshAdStatus={() => refreshAdStatus()}
            onToast={showToast}
          />
        )}

        {profile && activeTab === 'friends' && (
          <FriendsTab
            initData={initData}
            user={profile.user}
            onUserUpdate={handleUserUpdate}
            onToast={showToast}
          />
        )}
      </main>

      {/* Fixed Bottom 5-Tab Navigation Bar */}
      <nav
        aria-label="Primary navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-md"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 px-2 py-1.5">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabChange(item.id)}
                className={`flex flex-col items-center justify-center rounded-xl py-1.5 transition-colors ${
                  isActive
                    ? 'bg-sky-500/15 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="text-lg leading-none">{item.icon}</span>
                <span className="mt-1 text-[10px] font-semibold">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
