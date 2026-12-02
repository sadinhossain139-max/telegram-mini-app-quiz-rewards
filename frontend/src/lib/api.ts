import type {
  AdClaimResponse,
  AdPlacement,
  AdStatusResponse,
  AdType,
  AuthTelegramResponse,
  CheckInResponse,
  ClaimMilestoneResponse,
  DailyQuizResponse,
  FriendsSummaryResponse,
  LeaderboardResponse,
  ProfileResponse,
  QuizAnswerResponse,
  QuizHintResponse,
  SpinPlayResponse,
  SpinStatusResponse,
  WalletSummaryResponse,
  WithdrawMethod,
  WithdrawResponse,
} from '../types/user';

export const API_BASE = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  ''
).replace(/\/+$/, '');

export function getApiBaseLabel(): string {
  return API_BASE || `${window.location.origin} (same-origin)`;
}

async function apiRequest<T>(
  path: string,
  initData: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');

  if (initData) {
    headers.set('Authorization', `tma ${initData}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      payload?.message || payload?.error || `Request failed (${response.status})`
    );
  }

  return payload as T;
}

export function authenticateTelegram(
  initData: string,
  referralCode?: string
): Promise<AuthTelegramResponse> {
  return apiRequest<AuthTelegramResponse>('/api/auth/telegram', initData, {
    method: 'POST',
    body: JSON.stringify({
      ...(initData ? { initData } : {}),
      ...(referralCode ? { referralCode } : {}),
    }),
  });
}

export function fetchUserProfile(initData: string): Promise<ProfileResponse> {
  return apiRequest<ProfileResponse>('/api/user/profile', initData, {
    method: 'GET',
  });
}

export function claimDailyCheckIn(initData: string): Promise<CheckInResponse> {
  return apiRequest<CheckInResponse>('/api/user/checkin', initData, {
    method: 'POST',
  });
}

export function fetchDailyQuiz(initData: string): Promise<DailyQuizResponse> {
  return apiRequest<DailyQuizResponse>('/api/quiz/daily', initData, {
    method: 'GET',
  });
}

export function submitQuizAnswer(
  initData: string,
  questionId: string,
  selectedIndex: number
): Promise<QuizAnswerResponse> {
  return apiRequest<QuizAnswerResponse>('/api/quiz/answer', initData, {
    method: 'POST',
    body: JSON.stringify({ questionId, selectedIndex }),
  });
}

export function requestQuizHint(
  initData: string,
  questionId: string
): Promise<QuizHintResponse> {
  return apiRequest<QuizHintResponse>('/api/quiz/hint', initData, {
    method: 'POST',
    body: JSON.stringify({ questionId }),
  });
}

export function fetchSpinStatus(initData: string): Promise<SpinStatusResponse> {
  return apiRequest<SpinStatusResponse>('/api/spin/status', initData, {
    method: 'GET',
  });
}

export function playSpinWheel(
  initData: string,
  useAdSpin = false
): Promise<SpinPlayResponse> {
  return apiRequest<SpinPlayResponse>('/api/spin/play', initData, {
    method: 'POST',
    body: JSON.stringify({ useAdSpin }),
  });
}

export function fetchAdStatus(initData: string): Promise<AdStatusResponse> {
  return apiRequest<AdStatusResponse>('/api/ads/status', initData, {
    method: 'GET',
  });
}

export function claimAdReward(
  initData: string,
  placement: AdPlacement,
  adType: AdType
): Promise<AdClaimResponse> {
  return apiRequest<AdClaimResponse>('/api/ads/claim', initData, {
    method: 'POST',
    body: JSON.stringify({ placement, adType }),
  });
}

export function fetchFriendsSummary(
  initData: string
): Promise<FriendsSummaryResponse> {
  return apiRequest<FriendsSummaryResponse>('/api/friends/summary', initData, {
    method: 'GET',
  });
}

export function claimSquadMilestone(
  initData: string,
  milestone: 5 | 15
): Promise<ClaimMilestoneResponse> {
  return apiRequest<ClaimMilestoneResponse>(
    '/api/friends/claim-milestone',
    initData,
    {
      method: 'POST',
      body: JSON.stringify({ milestone }),
    }
  );
}

export function fetchLeaderboard(
  initData: string
): Promise<LeaderboardResponse> {
  return apiRequest<LeaderboardResponse>('/api/leaderboard', initData, {
    method: 'GET',
  });
}

export function fetchWalletSummary(
  initData: string
): Promise<WalletSummaryResponse> {
  return apiRequest<WalletSummaryResponse>('/api/wallet/summary', initData, {
    method: 'GET',
  });
}

export function submitWithdrawRequest(
  initData: string,
  payload: {
    amountPoints: number;
    method: WithdrawMethod;
    walletAddress: string;
  }
): Promise<WithdrawResponse> {
  return apiRequest<WithdrawResponse>('/api/wallet/withdraw', initData, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
