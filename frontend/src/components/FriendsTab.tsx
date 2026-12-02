import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Send,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import {
  claimSquadMilestone,
  fetchFriendsSummary,
  fetchLeaderboard,
  fetchWalletSummary,
  submitWithdrawRequest,
} from '../lib/api';
import {
  impactOccurred,
  notificationOccurred,
  openTelegramLink,
} from '../lib/telegram';
import { Coin3D, RankMedal3D, Trophy3D } from './GameIcons';
import type {
  FriendsSummaryResponse,
  LeaderboardResponse,
  ToastType,
  UserProfile,
  WalletSummaryResponse,
  WithdrawMethod,
  WithdrawStatus,
} from '../types/user';

type FriendsSubTab = 'friends' | 'leaderboard' | 'wallet';

interface FriendsTabProps {
  initData: string;
  user: UserProfile;
  onUserUpdate: (user: UserProfile) => void;
  onToast: (message: string, type: ToastType) => void;
}

const METHOD_LABELS: Record<WithdrawMethod, string> = {
  TON: 'TON',
  USDT_TON: 'USDT (TON)',
  USDT_TRC20: 'USDT (TRC20)',
};

const STATUS_BADGE: Record<WithdrawStatus, string> = {
  PENDING: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
  APPROVED: 'border-sky-400/35 bg-sky-500/15 text-sky-300',
  PAID: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
  REJECTED: 'border-rose-400/35 bg-rose-500/15 text-rose-300',
};

const SUB_TABS: Array<{
  id: FriendsSubTab;
  label: string;
  Icon: typeof Users;
}> = [
  { id: 'friends', label: 'Friends', Icon: Users },
  { id: 'leaderboard', label: 'Top 50', Icon: Trophy },
  { id: 'wallet', label: 'Wallet', Icon: Wallet },
];

export function FriendsTab({
  initData,
  user,
  onUserUpdate,
  onToast,
}: FriendsTabProps) {
  const [subTab, setSubTab] = useState<FriendsSubTab>('friends');

  // Friends state
  const [friendsData, setFriendsData] = useState<FriendsSummaryResponse | null>(
    null
  );
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [claimingMilestone, setClaimingMilestone] = useState<number | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  // Leaderboard state
  const [leaderboardData, setLeaderboardData] =
    useState<LeaderboardResponse | null>(null);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);

  // Wallet state
  const [walletData, setWalletData] = useState<WalletSummaryResponse | null>(
    null
  );
  const [loadingWallet, setLoadingWallet] = useState(false);
  const [method, setMethod] = useState<WithdrawMethod>('TON');
  const [walletAddress, setWalletAddress] = useState('');
  const [amountPoints, setAmountPoints] = useState('');
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  const loadFriends = useCallback(async () => {
    setLoadingFriends(true);
    try {
      const res = await fetchFriendsSummary(initData);
      setFriendsData(res);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Failed to load referrals',
        'error'
      );
    } finally {
      setLoadingFriends(false);
    }
  }, [initData, onToast]);

  const loadLeaderboard = useCallback(async () => {
    setLoadingLeaderboard(true);
    try {
      const res = await fetchLeaderboard(initData);
      setLeaderboardData(res);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Failed to load leaderboard',
        'error'
      );
    } finally {
      setLoadingLeaderboard(false);
    }
  }, [initData, onToast]);

  const loadWallet = useCallback(async () => {
    setLoadingWallet(true);
    try {
      const res = await fetchWalletSummary(initData);
      setWalletData(res);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Failed to load wallet',
        'error'
      );
    } finally {
      setLoadingWallet(false);
    }
  }, [initData, onToast]);

  useEffect(() => {
    if (subTab === 'friends') void loadFriends();
    if (subTab === 'leaderboard') void loadLeaderboard();
    if (subTab === 'wallet') void loadWallet();
  }, [subTab, loadFriends, loadLeaderboard, loadWallet]);

  const handleSubTabChange = (next: FriendsSubTab) => {
    if (next === subTab) return;
    impactOccurred('light');
    setSubTab(next);
  };

  const handleInviteViaTelegram = () => {
    if (!friendsData?.inviteLink) return;
    impactOccurred('medium');
    const shareText =
      'Join me on Quiz & Rewards! Answer daily trivia, spin the wheel, and earn +25 welcome points!';
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(
      friendsData.inviteLink
    )}&text=${encodeURIComponent(shareText)}`;
    openTelegramLink(shareUrl);
  };

  const handleCopyInvite = async () => {
    if (!friendsData?.inviteLink) return;
    impactOccurred('light');
    try {
      await navigator.clipboard.writeText(friendsData.inviteLink);
      setCopied(true);
      onToast('Invite link copied!', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Could not access clipboard', 'error');
    }
  };

  const handleClaimMilestone = async (target: 5 | 15) => {
    if (claimingMilestone !== null) return;
    setClaimingMilestone(target);
    impactOccurred('medium');
    try {
      const res = await claimSquadMilestone(initData, target);
      onUserUpdate(res.user);
      notificationOccurred('success');
      onToast(
        `Squad Milestone (${target} active) claimed! +${res.pointsAwarded} pts`,
        'success'
      );
      await loadFriends();
    } catch (err) {
      notificationOccurred('error');
      onToast(
        err instanceof Error ? err.message : 'Could not claim milestone',
        'error'
      );
    } finally {
      setClaimingMilestone(null);
    }
  };

  const handleSubmitWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingWithdraw) return;
    setWithdrawError(null);

    const parsedAmount = Number(amountPoints);
    const minPoints = walletData?.minWithdrawPoints ?? 2000;

    if (!Number.isInteger(parsedAmount) || parsedAmount < minPoints) {
      setWithdrawError(`Minimum withdrawal is ${minPoints} points.`);
      return;
    }

    if (parsedAmount > user.points) {
      setWithdrawError('Insufficient points balance.');
      return;
    }

    if (!walletAddress.trim()) {
      setWithdrawError('Please enter a valid wallet address.');
      return;
    }

    setSubmittingWithdraw(true);
    impactOccurred('medium');

    try {
      const res = await submitWithdrawRequest(initData, {
        amountPoints: parsedAmount,
        method,
        walletAddress: walletAddress.trim(),
      });
      onUserUpdate(res.user);
      setAmountPoints('');
      setWalletAddress('');
      notificationOccurred('success');
      onToast('Withdraw request submitted (PENDING review)!', 'success');
      await loadWallet();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Withdraw request failed';
      setWithdrawError(msg);
      onToast(msg, 'error');
      notificationOccurred('error');
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 3 Glass Sub-Tabs */}
      <div className="glass-card grid grid-cols-3 gap-1.5 rounded-2xl p-1.5">
        {SUB_TABS.map(({ id, label, Icon }) => {
          const isActive = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSubTabChange(id)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition-all ${
                isActive
                  ? 'btn-3d-primary'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: FRIENDS */}
      {subTab === 'friends' && (
        <div className="space-y-4">
          {loadingFriends && !friendsData ? (
            <div className="glass-card space-y-4 rounded-3xl p-5">
              <div className="skeleton-shimmer h-5 w-40 rounded-lg" />
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="skeleton-shimmer h-16 rounded-2xl" />
                ))}
              </div>
              <div className="skeleton-shimmer h-12 rounded-2xl" />
            </div>
          ) : (
            friendsData && (
              <>
                {/* Invite & 10% Commission Card */}
                <section className="glass-card rounded-3xl p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h1 className="text-base font-extrabold tracking-tight text-white">
                        Build Your Squad
                      </h1>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Earn +100 pts when a friend completes 1 Quiz or Task +
                        10% lifetime commission!
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-xs font-extrabold text-emerald-300">
                      10% Team
                    </span>
                  </div>

                  {/* Commission Stats */}
                  <div className="mt-4 grid grid-cols-3 gap-2.5">
                    <div className="glass-subcard rounded-2xl p-3 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Active
                      </p>
                      <p className="mt-1 text-lg font-extrabold tabular-nums text-emerald-400">
                        {friendsData.activeCount}
                      </p>
                    </div>
                    <div className="glass-subcard rounded-2xl p-3 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Pending
                      </p>
                      <p className="mt-1 text-lg font-extrabold tabular-nums text-amber-300">
                        {friendsData.pendingCount}
                      </p>
                    </div>
                    <div className="glass-subcard rounded-2xl p-3 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        10% Earned
                      </p>
                      <p className="mt-1 text-lg font-extrabold tabular-nums text-sky-300">
                        {friendsData.referralCommissionEarned}
                      </p>
                    </div>
                  </div>

                  {/* 3D Action Buttons */}
                  <div className="mt-4 flex gap-2.5">
                    <button
                      type="button"
                      onClick={handleInviteViaTelegram}
                      className="btn-3d-primary flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-extrabold"
                    >
                      <Send className="h-4 w-4" />
                      <span>Invite via Telegram</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyInvite()}
                      className="btn-3d-dark inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-3 text-xs font-extrabold"
                    >
                      {copied ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-400" />
                          <span className="text-emerald-300">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </section>

                {/* Squad Milestones */}
                <section className="glass-card rounded-3xl p-5">
                  <h2 className="text-sm font-extrabold text-white">
                    Squad Milestones
                  </h2>
                  <div className="mt-3 space-y-3">
                    {friendsData.milestones.map((m) => {
                      const pct = Math.min(
                        100,
                        (friendsData.activeCount / m.target) * 100
                      );
                      return (
                        <div
                          key={m.target}
                          className="glass-subcard rounded-2xl p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-extrabold text-white">
                                {Math.min(friendsData.activeCount, m.target)}/
                                {m.target} Active Friends
                              </p>
                              <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-amber-300">
                                <Coin3D className="h-3.5 w-3.5" />
                                <span>Reward: +{m.rewardPoints} pts</span>
                              </p>
                            </div>
                            {m.claimed ? (
                              <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-extrabold text-emerald-300">
                                <Check className="h-3.5 w-3.5" />
                                <span>Claimed</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={
                                  !m.canClaim || claimingMilestone !== null
                                }
                                onClick={() =>
                                  void handleClaimMilestone(m.target)
                                }
                                className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold ${
                                  m.canClaim ? 'btn-3d-gold' : 'btn-3d-dark'
                                }`}
                              >
                                {claimingMilestone === m.target
                                  ? '...'
                                  : `Claim ${m.rewardPoints}`}
                              </button>
                            )}
                          </div>
                          <div className="mt-2.5 h-2 overflow-hidden rounded-full border border-white/10 bg-slate-900">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct}%`,
                                background:
                                  'linear-gradient(90deg, #34d399 0%, #38bdf8 100%)',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Active & Pending Friends List */}
                <section className="glass-card rounded-3xl p-5">
                  <h2 className="text-sm font-extrabold text-white">
                    Invited Friends (
                    {friendsData.activeCount + friendsData.pendingCount})
                  </h2>

                  {friendsData.activeCount + friendsData.pendingCount === 0 ? (
                    <p className="mt-3 text-center text-xs text-slate-400">
                      No friends invited yet. Share your link to start earning!
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {[
                        ...friendsData.activeReferrals,
                        ...friendsData.pendingReferrals,
                      ].map((friend) => (
                        <li
                          key={friend.id}
                          className="glass-subcard flex items-center justify-between rounded-2xl px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold text-white">
                              {friend.firstName}
                              <span className="ml-1.5 text-[10px] font-semibold text-slate-400">
                                Lv.{friend.level}
                              </span>
                            </p>
                            <p className="truncate text-[11px] text-slate-400">
                              {friend.username
                                ? `@${friend.username}`
                                : 'Telegram User'}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                              friend.referralActive
                                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                                : 'border-amber-400/35 bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {friend.referralActive ? 'Active' : 'Pending'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )
          )}
        </div>
      )}

      {/* SUB-TAB 2: WEEKLY LEADERBOARD */}
      {subTab === 'leaderboard' && (
        <div className="space-y-4">
          {loadingLeaderboard && !leaderboardData ? (
            <div className="glass-card space-y-3 rounded-3xl p-5">
              <div className="skeleton-shimmer h-16 rounded-2xl" />
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="skeleton-shimmer h-12 rounded-2xl" />
              ))}
            </div>
          ) : (
            leaderboardData && (
              <>
                {/* Pinned Your Rank Card */}
                <section className="glass-card-gold rounded-3xl p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300/35 bg-amber-500/15">
                        <Trophy3D className="h-9 w-9" />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
                          Your Weekly Rank
                        </p>
                        <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-white">
                          #{leaderboardData.myRank}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Coin3D className="h-4 w-4" />
                        <p className="text-sm font-extrabold tabular-nums text-amber-300">
                          {leaderboardData.me.weeklyPoints.toLocaleString()} wk
                        </p>
                      </div>
                      <p className="mt-0.5 text-[11px] text-amber-100/70">
                        {leaderboardData.me.points.toLocaleString()} total · Lv.
                        {leaderboardData.me.level}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Top 50 List */}
                <section className="glass-card rounded-3xl p-4">
                  <h2 className="px-1 text-sm font-extrabold text-white">
                    Weekly Top 50
                  </h2>
                  <ul className="mt-3 space-y-2">
                    {leaderboardData.leaderboard.map((entry) => {
                      const isMe = entry.id === leaderboardData.me.id;

                      return (
                        <li
                          key={entry.id}
                          className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 ${
                            entry.rank <= 3
                              ? 'border-amber-400/35 bg-amber-500/10'
                              : isMe
                                ? 'border-sky-400/45 bg-sky-500/12'
                                : 'border-white/8 bg-slate-950/60'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex w-8 shrink-0 items-center justify-center">
                              {entry.rank === 1 ||
                              entry.rank === 2 ||
                              entry.rank === 3 ? (
                                <RankMedal3D
                                  rank={entry.rank}
                                  className="h-7 w-7"
                                />
                              ) : (
                                <span className="text-xs font-extrabold tabular-nums text-slate-400">
                                  #{entry.rank}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-extrabold text-white">
                                {entry.firstName}
                                {isMe && (
                                  <span className="ml-1.5 text-[10px] text-sky-300">
                                    (You)
                                  </span>
                                )}
                              </p>
                              <p className="truncate text-[11px] text-slate-400">
                                {entry.username
                                  ? `@${entry.username}`
                                  : `Lv.${entry.level}`}
                              </p>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-xs font-extrabold tabular-nums text-amber-300">
                              {entry.weeklyPoints.toLocaleString()}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              weekly pts
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </>
            )
          )}
        </div>
      )}

      {/* SUB-TAB 3: WALLET (TON / USDT) */}
      {subTab === 'wallet' && (
        <div className="space-y-4">
          {loadingWallet && !walletData ? (
            <div className="glass-card space-y-4 rounded-3xl p-5">
              <div className="skeleton-shimmer h-20 rounded-2xl" />
              <div className="skeleton-shimmer h-40 rounded-2xl" />
            </div>
          ) : (
            walletData && (
              <>
                {/* Balance & Estimated USDT */}
                <section className="glass-card-emerald rounded-3xl p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-emerald-100/75">
                        Available Balance
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <Coin3D className="h-7 w-7" />
                        <p className="text-2xl font-extrabold tabular-nums text-white">
                          {walletData.points.toLocaleString()} pts
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold text-emerald-300/80">
                        Estimated Value
                      </p>
                      <p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-300">
                        ≈ ${walletData.estimatedUsdt.toFixed(2)} USDT
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] text-slate-300/80">
                    Rate: {walletData.pointsPerUsdt.toLocaleString()} pts = 1
                    USDT · Min withdraw:{' '}
                    {walletData.minWithdrawPoints.toLocaleString()} pts
                  </p>
                </section>

                {/* Withdraw Form */}
                <form
                  onSubmit={(e) => void handleSubmitWithdraw(e)}
                  className="glass-card space-y-3.5 rounded-3xl p-5"
                >
                  <h2 className="text-sm font-extrabold text-white">
                    Request Withdrawal
                  </h2>

                  {/* Method Selector */}
                  <div className="grid grid-cols-3 gap-2">
                    {walletData.supportedMethods.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          impactOccurred('light');
                          setMethod(m);
                          setWithdrawError(null);
                        }}
                        className={`rounded-xl border px-2 py-2.5 text-[11px] font-extrabold transition ${
                          method === m
                            ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                            : 'border-white/10 bg-slate-950/70 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {METHOD_LABELS[m]}
                      </button>
                    ))}
                  </div>

                  {/* Address Input */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300">
                      {METHOD_LABELS[method]} Wallet Address
                    </label>
                    <input
                      type="text"
                      value={walletAddress}
                      onChange={(e) => setWalletAddress(e.target.value)}
                      placeholder={
                        method === 'USDT_TRC20'
                          ? 'T... (34-char TRON address)'
                          : 'EQ... / UQ... (48-char TON address)'
                      }
                      className="mt-1.5 w-full rounded-xl border border-white/12 bg-slate-950/85 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>

                  {/* Amount Input */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-300">
                        Amount (Points)
                      </label>
                      <button
                        type="button"
                        onClick={() => setAmountPoints(String(user.points))}
                        className="text-[11px] font-extrabold text-sky-400 hover:text-sky-300"
                      >
                        Max ({user.points})
                      </button>
                    </div>
                    <input
                      type="number"
                      min={walletData.minWithdrawPoints}
                      step={1}
                      value={amountPoints}
                      onChange={(e) => setAmountPoints(e.target.value)}
                      placeholder={`Min ${walletData.minWithdrawPoints}`}
                      className="mt-1.5 w-full rounded-xl border border-white/12 bg-slate-950/85 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>

                  {withdrawError && (
                    <p className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200">
                      {withdrawError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submittingWithdraw}
                    className="btn-3d-emerald w-full rounded-2xl px-4 py-3.5 text-sm font-extrabold"
                  >
                    {submittingWithdraw ? 'Submitting...' : 'Submit Withdraw'}
                  </button>
                </form>

                {/* Withdraw History */}
                <section className="glass-card rounded-3xl p-5">
                  <h2 className="text-sm font-extrabold text-white">
                    Withdraw History
                  </h2>
                  {walletData.withdrawRequests.length === 0 ? (
                    <p className="mt-3 text-center text-xs text-slate-400">
                      No withdrawal requests yet.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2.5">
                      {walletData.withdrawRequests.map((req) => (
                        <li
                          key={req.id}
                          className="glass-subcard rounded-2xl p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-white">
                              {req.amountPoints.toLocaleString()} pts ·{' '}
                              {METHOD_LABELS[req.method] ?? req.method}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                                STATUS_BADGE[req.status] ??
                                'border-slate-700 bg-slate-800 text-slate-300'
                              }`}
                            >
                              {req.status}
                            </span>
                          </div>
                          <p className="mt-1 truncate font-mono text-[11px] text-slate-400">
                            {req.walletAddress}
                          </p>
                          {req.note && (
                            <p className="mt-1 text-[11px] text-slate-300">
                              Note: {req.note}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )
          )}
        </div>
      )}
    </div>
  );
}
