import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Brain,
  CheckCircle2,
  Disc3,
  Home,
  Info,
  RefreshCw,
  Users,
  Zap,
} from 'lucide-react';
import {
  authenticateTelegram,
  claimDailyCheckIn,
  fetchAdStatus,
  fetchUserProfile,
  getApiBaseLabel,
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
import { Coin3D, EnergyBolt3D } from './components/GameIcons';
import type {
  AdStatusResponse,
  ProfileResponse,
  TabId,
  ToastType,
  UserProfile,
} from './types/user';

const MAX_ENERGY = 5;

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  Icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'quiz', label: 'Quiz', Icon: Brain },
  { id: 'spin', label: 'Spin', Icon: Disc3 },
  { id: 'earn', label: 'Earn', Icon: Zap },
  { id: 'friends', label: 'Friends', Icon: Users },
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
  const apiBaseLabel = getApiBaseLabel();

  return (
    <div className="game-bg relative min-h-screen text-slate-100">
      {/* Global Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-3 z-50 mx-auto max-w-md px-4"
        >
          <div
            className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-bold shadow-2xl ${
              toast.type === 'success'
                ? 'border-emerald-400/45 bg-emerald-950/95 text-emerald-100'
                : toast.type === 'error'
                  ? 'border-rose-400/45 bg-rose-950/95 text-rose-100'
                  : 'border-sky-400/45 bg-slate-900/95 text-sky-100'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-sky-400" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* Sticky Top Gaming HUD Bar */}
      <header className="glass-hud sticky top-0 z-30">
        <div className="mx-auto max-w-md px-4 py-3">
          {profile ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                {/* Glowing Avatar Frame + Name + Level Pill */}
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="relative shrink-0">
                    <div
                      className="flex h-11 w-11 items-center justify-center rounded-full p-[2px]"
                      style={{
                        background:
                          'linear-gradient(135deg, #38bdf8 0%, #6366f1 55%, #f59e0b 100%)',
                        boxShadow: '0 0 16px rgba(56, 189, 248, 0.35)',
                      }}
                    >
                      <div className="flex h-full w-full items-center justify-center rounded-full bg-slate-950 text-xs font-extrabold tracking-tight text-white">
                        {getInitials(profile.user.firstName)}
                      </div>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-extrabold tracking-tight text-white">
                        {profile.user.firstName}
                      </span>
                      <span className="shrink-0 rounded-full border border-sky-400/40 bg-sky-500/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-sky-200">
                        Lv.{profile.user.level}
                      </span>
                    </div>
                    <p className="truncate text-[11px] font-medium text-slate-400">
                      {profile.user.username
                        ? `@${profile.user.username}`
                        : `ID ${profile.user.telegramId}`}
                      {profile.isMock ? ' · Dev Mock' : ''}
                    </p>
                  </div>
                </div>

                {/* Golden Coin Counter Pill */}
                <div
                  className="flex shrink-0 items-center gap-2 rounded-2xl border border-amber-400/35 px-3 py-1.5"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(245,158,11,0.18) 0%, rgba(180,83,9,0.14) 100%)',
                    boxShadow:
                      'inset 0 1px 0 rgba(254,240,138,0.28), 0 4px 14px rgba(245,158,11,0.16)',
                  }}
                >
                  <Coin3D className="h-6 w-6 shrink-0" />
                  <div className="text-right leading-none">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-amber-200/80">
                      Points
                    </p>
                    <p className="mt-0.5 text-sm font-extrabold tabular-nums text-amber-300">
                      {profile.user.points.toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>

              {/* Glowing Cyan Energy Progress Bar */}
              <div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1 font-bold text-slate-300">
                    <EnergyBolt3D className="h-3.5 w-3.5" />
                    <span>Energy</span>
                  </span>
                  <span className="font-extrabold tabular-nums text-cyan-300">
                    {energyValue}/{MAX_ENERGY}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full border border-white/10 bg-slate-900/90 p-[1px]">
                  <div
                    className="energy-bar-fill h-full rounded-full transition-all duration-300"
                    style={{ width: `${energyPercent}%` }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between py-1">
              <div className="flex items-center gap-2">
                <Coin3D className="h-6 w-6" />
                <span className="text-sm font-extrabold tracking-tight text-white">
                  Quiz &amp; Rewards
                </span>
              </div>
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                Mini App
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-md px-4 pt-4 pb-28">
        {loading && !profile && (
          <div className="space-y-4">
            <div className="glass-card rounded-3xl p-5">
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <div className="skeleton-shimmer h-5 w-40 rounded-lg" />
                  <div className="skeleton-shimmer h-3 w-52 rounded-lg" />
                </div>
                <div className="skeleton-shimmer h-7 w-14 rounded-full" />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="skeleton-shimmer h-20 rounded-2xl border border-white/5"
                  />
                ))}
              </div>
              <div className="skeleton-shimmer mt-3 h-16 rounded-2xl" />
              <div className="skeleton-shimmer mt-4 h-12 rounded-2xl" />
            </div>
          </div>
        )}

        {error && (
          <div className="glass-card rounded-3xl border-rose-500/40 p-5 text-sm">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-rose-400/35 bg-rose-500/15 text-rose-300">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-extrabold text-rose-100">
                  Connection Error
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-rose-200/85">
                  {error}
                </p>
                <div className="mt-2.5 rounded-xl border border-white/10 bg-slate-950/75 px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    API Base URL
                  </p>
                  <p className="mt-0.5 break-all font-mono text-[11px] text-sky-300">
                    {apiBaseLabel}
                  </p>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadSession()}
              className="btn-3d-primary mt-4 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-extrabold"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry Connection</span>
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

      {/* Floating Pill-Style Bottom Navigation Dock */}
      <nav
        aria-label="Primary navigation"
        className="pointer-events-none fixed inset-x-0 bottom-3 z-40 px-3"
      >
        <div className="glass-dock pointer-events-auto mx-auto grid max-w-md grid-cols-5 gap-1 rounded-3xl p-1.5">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabChange(id)}
                className={`relative flex flex-col items-center justify-center rounded-2xl py-2 transition-all ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                style={
                  isActive
                    ? {
                        background:
                          'linear-gradient(180deg, rgba(56,189,248,0.28) 0%, rgba(99,102,241,0.22) 100%)',
                        boxShadow:
                          'inset 0 1px 0 rgba(186,230,253,0.45), 0 0 18px rgba(56,189,248,0.28)',
                        border: '1px solid rgba(56,189,248,0.4)',
                      }
                    : { border: '1px solid transparent' }
                }
              >
                <Icon
                  className={`h-5 w-5 transition-transform ${
                    isActive ? 'scale-110 text-sky-300' : 'text-slate-400'
                  }`}
                  strokeWidth={isActive ? 2.4 : 2}
                />
                <span
                  className={`mt-1 text-[10px] font-bold tracking-tight ${
                    isActive ? 'text-sky-100' : 'text-slate-400'
                  }`}
                >
                  {label}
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
