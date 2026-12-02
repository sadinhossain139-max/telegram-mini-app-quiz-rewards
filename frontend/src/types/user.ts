export interface UserProfile {
  id: string;
  telegramId: string;
  username: string | null;
  firstName: string;
  points: number;
  energy: number;
  lastEnergyRefillAt?: string;
  level: number;
  streakCount: number;
  lastCheckInDate: string | null;
  referredById: string | null;
  referralActive: boolean;
  createdAt: string;
  referredBy?: {
    id: string;
    username: string | null;
    firstName: string;
  } | null;
}

export interface UserStats {
  referralsCount: number;
  quizAttemptsCount: number;
  correctQuizCount: number;
  totalQuestionsCount: number;
  adRewardsCount: number;
  withdrawRequestsCount: number;
}

export interface AuthTelegramResponse {
  user: UserProfile;
  isNewUser: boolean;
  referralApplied: boolean;
  referralCode: string;
  isMock: boolean;
}

export interface ProfileResponse {
  user: UserProfile;
  stats: UserStats;
  referralCode: string;
  isMock: boolean;
}

export interface CheckInResponse {
  user: UserProfile;
  awardedPoints: number;
  canDoubleWithAd: boolean;
}

export interface QuizQuestionItem {
  id: string;
  category: string;
  question: string;
  options: string[];
  rewardPoints: number;
}

export interface DailyQuizResponse {
  questions: QuizQuestionItem[];
  answeredTodayCount: number;
  dailyLimit: number;
  user: UserProfile;
}

export interface QuizAnswerResponse {
  isCorrect: boolean;
  correctIndex: number;
  pointsAwarded: number;
  user: UserProfile;
}

export interface QuizHintResponse {
  eliminatedIndices: number[];
}

export interface SpinSliceItem {
  index: number;
  label: string;
  rewardType: 'POINTS' | 'ENERGY';
  rewardValue: number;
}

export interface SpinStatusResponse {
  slices: SpinSliceItem[];
  freeSpinsLeft: number;
  freeSpinsMax: number;
  adSpinsLeft: number;
  adSpinsMax: number;
  user: UserProfile;
}

export interface SpinPlayResponse {
  sliceIndex: number;
  slice: SpinSliceItem;
  user: UserProfile;
  freeSpinsLeft: number;
  adSpinsLeft: number;
}

export type AdPlacement =
  | 'CHECKIN_DOUBLE'
  | 'ENERGY_REFILL'
  | 'QUIZ_HINT'
  | 'EXTRA_SPIN'
  | 'TASK_BONUS';

export type AdType = 'REWARD' | 'TASK';

export interface AdStatusResponse {
  dailyRewardedCount: number;
  dailyRewardedCap: number;
  cooldownRemainingSeconds: number;
  canWatchRewardedAd: boolean;
  doubledCheckInToday: boolean;
}

export interface AdClaimResponse {
  user: UserProfile;
  pointsAwarded: number;
  energyAwarded: number;
  unlocked?: boolean;
  placement?: AdPlacement;
  adStatus: AdStatusResponse;
}

export interface ReferralFriendItem {
  id: string;
  firstName: string;
  username: string | null;
  level: number;
  points: number;
  referralActive: boolean;
  createdAt: string;
}

export interface SquadMilestoneItem {
  target: 5 | 15;
  rewardPoints: number;
  claimed: boolean;
  canClaim: boolean;
}

export interface FriendsSummaryResponse {
  inviteLink: string;
  referralCode: string;
  activeCount: number;
  pendingCount: number;
  referralCommissionEarned: number;
  activeReferrals: ReferralFriendItem[];
  pendingReferrals: ReferralFriendItem[];
  milestones: SquadMilestoneItem[];
}

export interface ClaimMilestoneResponse {
  user: UserProfile;
  milestone: number;
  pointsAwarded: number;
  claimedMilestones: number[];
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  firstName: string;
  username: string | null;
  level: number;
  weeklyPoints: number;
  points: number;
}

export interface LeaderboardResponse {
  leaderboard: LeaderboardEntry[];
  myRank: number;
  me: Omit<LeaderboardEntry, 'rank'>;
}

export type WithdrawMethod = 'TON' | 'USDT_TON' | 'USDT_TRC20';
export type WithdrawStatus = 'PENDING' | 'APPROVED' | 'PAID' | 'REJECTED';

export interface WithdrawRequestItem {
  id: string;
  userId: string;
  amountPoints: number;
  walletAddress: string;
  method: WithdrawMethod;
  status: WithdrawStatus;
  note?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface WalletSummaryResponse {
  points: number;
  estimatedUsdt: number;
  pointsPerUsdt: number;
  minWithdrawPoints: number;
  supportedMethods: WithdrawMethod[];
  withdrawRequests: WithdrawRequestItem[];
}

export interface WithdrawResponse {
  withdrawRequest: WithdrawRequestItem;
  user: UserProfile;
}

export type ToastType = 'success' | 'info' | 'error';

export type TabId = 'home' | 'quiz' | 'spin' | 'earn' | 'friends';
