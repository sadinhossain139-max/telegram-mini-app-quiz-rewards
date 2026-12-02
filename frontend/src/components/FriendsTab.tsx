import { useCallback, useEffect, useState } from 'react';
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
  PENDING: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  APPROVED: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  PAID: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  REJECTED: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
};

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
        `🎉 Squad Milestone (${target} active) claimed! +${res.pointsAwarded} pts`,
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
      {/* 3 Sub-Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/80 p-1.5">
        {(
          [
            { id: 'friends', label: '👥 Friends' },
            { id: 'leaderboard', label: '🏆 Top 50' },
            { id: 'wallet', label: '💎 Wallet' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handleSubTabChange(item.id)}
            className={`rounded-xl py-2 text-xs font-bold transition-all ${
              subTab === item.id
                ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: FRIENDS */}
      {subTab === 'friends' && (
        <div className="space-y-4">
          {loadingFriends && !friendsData ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
              <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
              <p className="mt-3 text-xs text-slate-400">
                Loading referral squad...
              </p>
            </div>
          ) : (
            friendsData && (
              <>
                {/* Invite & 10% Commission Card */}
                <section className="rounded-2xl border border-slate-800 bg-slate-900/85 p-5 shadow-xl">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-white">
                        Build Your Squad
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Earn +100 pts when a friend completes 1 Quiz or Task +
                        10% lifetime commission!
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/30">
                      10% Team
                    </span>
                  </div>

                  {/* Commission Stats */}
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-slate-950/70 p-3 text-center ring-1 ring-slate-800">
                      <p className="text-[10px] uppercase text-slate-400">
                        Active
                      </p>
                      <p className="mt-0.5 text-lg font-extrabold text-emerald-400">
                        {friendsData.activeCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-950/70 p-3 text-center ring-1 ring-slate-800">
                      <p className="text-[10px] uppercase text-slate-400">
                        Pending
                      </p>
                      <p className="mt-0.5 text-lg font-extrabold text-amber-300">
                        {friendsData.pendingCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-950/70 p-3 text-center ring-1 ring-slate-800">
                      <p className="text-[10px] uppercase text-slate-400">
                        10% Earned
                      </p>
                      <p className="mt-0.5 text-lg font-extrabold text-sky-300">
                        {friendsData.referralCommissionEarned}
                      </p>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={handleInviteViaTelegram}
                      className="flex-1 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-3 text-xs font-extrabold text-white shadow-lg shadow-sky-500/20 transition active:scale-[0.98]"
                    >
                      ✈️ Invite via Telegram
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyInvite()}
                      className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-3 text-xs font-bold text-slate-100 transition hover:bg-slate-700 active:scale-[0.98]"
                    >
                      {copied ? '✓ Copied' : 'Copy'}
                    </button>
                  </div>
                </section>

                {/* Squad Milestones */}
                <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
                  <h3 className="text-sm font-bold text-white">
                    Squad Milestones
                  </h3>
                  <div className="mt-3 space-y-3">
                    {friendsData.milestones.map((m) => {
                      const pct = Math.min(
                        100,
                        (friendsData.activeCount / m.target) * 100
                      );
                      return (
                        <div
                          key={m.target}
                          className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-white">
                                {Math.min(friendsData.activeCount, m.target)}/
                                {m.target} Active Friends
                              </p>
                              <p className="text-[11px] text-amber-300">
                                Reward: +{m.rewardPoints} pts
                              </p>
                            </div>
                            {m.claimed ? (
                              <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                                ✓ Claimed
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
                                className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition active:scale-[0.98] disabled:bg-slate-800 disabled:text-slate-500"
                              >
                                {claimingMilestone === m.target
                                  ? '...'
                                  : `Claim ${m.rewardPoints}`}
                              </button>
                            )}
                          </div>
                          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Active & Pending Friends List */}
                <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
                  <h3 className="text-sm font-bold text-white">
                    Invited Friends (
                    {friendsData.activeCount + friendsData.pendingCount})
                  </h3>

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
                          className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/60 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-white">
                              {friend.firstName}
                              <span className="ml-1.5 text-[10px] font-medium text-slate-400">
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
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 ${
                              friend.referralActive
                                ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-300 ring-amber-500/30'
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
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
              <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
              <p className="mt-3 text-xs text-slate-400">
                Loading Weekly Top 50...
              </p>
            </div>
          ) : (
            leaderboardData && (
              <>
                {/* Pinned Your Rank Card */}
                <section className="rounded-2xl border border-sky-500/35 bg-gradient-to-r from-sky-500/15 to-indigo-500/15 p-4 shadow-lg">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-300">
                        Your Weekly Rank
                      </p>
                      <p className="mt-0.5 text-2xl font-extrabold text-white">
                        #{leaderboardData.myRank}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-amber-300">
                        🪙 {leaderboardData.me.weeklyPoints.toLocaleString()} wk
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {leaderboardData.me.points.toLocaleString()} total · Lv.
                        {leaderboardData.me.level}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Top 50 List */}
                <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                  <h3 className="px-1 text-sm font-bold text-white">
                    Weekly Top 50
                  </h3>
                  <ul className="mt-3 space-y-2">
                    {leaderboardData.leaderboard.map((entry) => {
                      const isMe = entry.id === leaderboardData.me.id;
                      const medal =
                        entry.rank === 1
                          ? '🥇'
                          : entry.rank === 2
                            ? '🥈'
                            : entry.rank === 3
                              ? '🥉'
                              : `#${entry.rank}`;

                      return (
                        <li
                          key={entry.id}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                            entry.rank <= 3
                              ? 'border-amber-500/30 bg-amber-500/10'
                              : isMe
                                ? 'border-sky-500/40 bg-sky-500/10'
                                : 'border-slate-800/80 bg-slate-950/60'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="w-8 shrink-0 text-center text-sm font-extrabold text-amber-300">
                              {medal}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-white">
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
                            <p className="text-xs font-extrabold text-amber-300">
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
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
              <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
              <p className="mt-3 text-xs text-slate-400">Loading wallet...</p>
            </div>
          ) : (
            walletData && (
              <>
                {/* Balance & Estimated USDT */}
                <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 via-slate-900 to-slate-900 p-5 shadow-xl">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-slate-400">
                        Available Balance
                      </p>
                      <p className="mt-1 text-2xl font-extrabold text-white">
                        🪙 {walletData.points.toLocaleString()} pts
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-medium text-emerald-300/80">
                        Estimated Value
                      </p>
                      <p className="mt-1 text-xl font-extrabold text-emerald-300">
                        ≈ ${walletData.estimatedUsdt.toFixed(2)} USDT
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] text-slate-400">
                    Rate: {walletData.pointsPerUsdt.toLocaleString()} pts = 1
                    USDT · Min withdraw:{' '}
                    {walletData.minWithdrawPoints.toLocaleString()} pts
                  </p>
                </section>

                {/* Withdraw Form */}
                <form
                  onSubmit={(e) => void handleSubmitWithdraw(e)}
                  className="space-y-3.5 rounded-2xl border border-slate-800 bg-slate-900/85 p-5"
                >
                  <h3 className="text-sm font-bold text-white">
                    Request Withdrawal
                  </h3>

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
                        className={`rounded-xl border px-2 py-2 text-[11px] font-bold transition ${
                          method === m
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-slate-800 bg-slate-950/70 text-slate-400'
                        }`}
                      >
                        {METHOD_LABELS[m]}
                      </button>
                    ))}
                  </div>

                  {/* Address Input */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300">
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
                      className="mt-1.5 w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  {/* Amount Input */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-slate-300">
                        Amount (Points)
                      </label>
                      <button
                        type="button"
                        onClick={() => setAmountPoints(String(user.points))}
                        className="text-[11px] font-bold text-sky-400 hover:text-sky-300"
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
                      className="mt-1.5 w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  {withdrawError && (
                    <p className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-200 ring-1 ring-rose-500/30">
                      {withdrawError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submittingWithdraw}
                    className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 px-4 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition active:scale-[0.98] disabled:opacity-55"
                  >
                    {submittingWithdraw ? 'Submitting...' : 'Submit Withdraw'}
                  </button>
                </form>

                {/* Withdraw History */}
                <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
                  <h3 className="text-sm font-bold text-white">
                    Withdraw History
                  </h3>
                  {walletData.withdrawRequests.length === 0 ? (
                    <p className="mt-3 text-center text-xs text-slate-400">
                      No withdrawal requests yet.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2.5">
                      {walletData.withdrawRequests.map((req) => (
                        <li
                          key={req.id}
                          className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white">
                              {req.amountPoints.toLocaleString()} pts ·{' '}
                              {METHOD_LABELS[req.method] ?? req.method}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 ${
                                STATUS_BADGE[req.status] ??
                                'bg-slate-800 text-slate-300 ring-slate-700'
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
