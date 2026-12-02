import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Play,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  claimAdReward,
  fetchDailyQuiz,
  requestQuizHint,
  submitQuizAnswer,
} from '../lib/api';
import {
  ADSGRAM_INTERSTITIAL_BLOCK_ID,
  ADSGRAM_REWARD_BLOCK_ID,
  useAdsgram,
} from '../hooks/useAdsgram';
import { impactOccurred, notificationOccurred } from '../lib/telegram';
import { Coin3D, EnergyBolt3D, Trophy3D } from './GameIcons';
import type {
  AdStatusResponse,
  QuizAnswerResponse,
  QuizQuestionItem,
  ToastType,
  UserProfile,
} from '../types/user';

interface QuizTabProps {
  initData: string;
  user: UserProfile;
  onUserUpdate: (user: UserProfile) => void;
  onAdStatusUpdate: (status: AdStatusResponse) => void;
  onToast: (message: string, type: ToastType) => void;
}

const CATEGORY_STYLES: Record<string, string> = {
  general: 'border-sky-400/35 bg-sky-500/15 text-sky-200',
  tech: 'border-indigo-400/35 bg-indigo-500/15 text-indigo-200',
  sports: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function QuizTab({
  initData,
  user,
  onUserUpdate,
  onAdStatusUpdate,
  onToast,
}: QuizTabProps) {
  const [questions, setQuestions] = useState<QuizQuestionItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answeredTodayCount, setAnsweredTodayCount] = useState(0);
  const [dailyLimit, setDailyLimit] = useState(5);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [answerResult, setAnswerResult] = useState<QuizAnswerResponse | null>(
    null
  );

  const [hintLoading, setHintLoading] = useState(false);
  const [eliminatedIndices, setEliminatedIndices] = useState<number[]>([]);
  const [refillingEnergy, setRefillingEnergy] = useState(false);

  // Session tracking & one-time interstitial guard (after 3 completed questions)
  const [sessionPoints, setSessionPoints] = useState(0);
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [sessionAnswered, setSessionAnswered] = useState(0);
  const interstitialShownRef = useRef(false);

  const loadQuiz = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDailyQuiz(initData);
      setQuestions(res.questions);
      setCurrentIndex(0);
      setAnsweredTodayCount(res.answeredTodayCount);
      setDailyLimit(res.dailyLimit);
      onUserUpdate(res.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load daily quiz'
      );
    } finally {
      setLoading(false);
    }
  }, [initData, onUserUpdate]);

  useEffect(() => {
    void loadQuiz();
  }, [loadQuiz]);

  const currentQuestion = questions[currentIndex] ?? null;

  const { showAd: showHintAd, isShowing: showingHintAd } = useAdsgram({
    blockId: ADSGRAM_REWARD_BLOCK_ID,
    onToast,
    onReward: async () => {
      if (!currentQuestion) return;
      setHintLoading(true);
      setError(null);
      try {
        const claimRes = await claimAdReward(initData, 'QUIZ_HINT', 'REWARD');
        onUserUpdate(claimRes.user);
        onAdStatusUpdate(claimRes.adStatus);

        const hintRes = await requestQuizHint(initData, currentQuestion.id);
        setEliminatedIndices(hintRes.eliminatedIndices);
        notificationOccurred('success');
        onToast('50-50 Hint applied! Two wrong answers removed.', 'success');
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Could not unlock 50-50 hint';
        setError(msg);
        onToast(msg, 'error');
        notificationOccurred('error');
      } finally {
        setHintLoading(false);
      }
    },
  });

  const { showAd: showEnergyAd, isShowing: showingEnergyAd } = useAdsgram({
    blockId: ADSGRAM_REWARD_BLOCK_ID,
    onToast,
    onReward: async () => {
      setRefillingEnergy(true);
      try {
        const res = await claimAdReward(initData, 'ENERGY_REFILL', 'REWARD');
        onUserUpdate(res.user);
        onAdStatusUpdate(res.adStatus);
        notificationOccurred('success');
        onToast(`Refilled +${res.energyAwarded} Energy!`, 'success');
      } catch (err) {
        notificationOccurred('error');
        onToast(
          err instanceof Error ? err.message : 'Could not refill energy',
          'error'
        );
      } finally {
        setRefillingEnergy(false);
      }
    },
  });

  const { showAd: showInterstitialAd } = useAdsgram({
    blockId: ADSGRAM_INTERSTITIAL_BLOCK_ID,
    onToast,
  });

  const isCompleted =
    !loading &&
    (answeredTodayCount >= dailyLimit ||
      (questions.length > 0 && currentIndex >= questions.length));

  const handleSelectOption = async (optionIdx: number) => {
    if (!currentQuestion || submitting || answerResult) return;
    if (eliminatedIndices.includes(optionIdx)) return;

    setSubmitting(true);
    setError(null);
    setSelectedIndex(optionIdx);
    impactOccurred('light');

    try {
      const res = await submitQuizAnswer(
        initData,
        currentQuestion.id,
        optionIdx
      );
      setAnswerResult(res);
      setAnsweredTodayCount((prev) => prev + 1);
      setSessionAnswered((prev) => prev + 1);
      onUserUpdate(res.user);

      if (res.isCorrect) {
        setSessionPoints((p) => p + res.pointsAwarded);
        setSessionCorrect((c) => c + 1);
        notificationOccurred('success');
      } else {
        notificationOccurred('error');
      }
    } catch (err) {
      setSelectedIndex(null);
      setError(err instanceof Error ? err.message : 'Failed to submit answer');
      notificationOccurred('error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = async () => {
    impactOccurred('light');

    // Trigger Interstitial Ad ONLY once after completing 3 quiz questions (never immediately on wrong answer)
    if (sessionAnswered === 3 && !interstitialShownRef.current) {
      interstitialShownRef.current = true;
      await showInterstitialAd();
    }

    setSelectedIndex(null);
    setAnswerResult(null);
    setEliminatedIndices([]);
    setCurrentIndex((prev) => prev + 1);
  };

  const handleUseHint = async () => {
    if (
      !currentQuestion ||
      hintLoading ||
      showingHintAd ||
      answerResult ||
      eliminatedIndices.length > 0
    ) {
      return;
    }
    impactOccurred('medium');
    await showHintAd();
  };

  const handleRefillEnergy = async () => {
    impactOccurred('medium');
    await showEnergyAd();
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="glass-card rounded-3xl p-4">
          <div className="flex justify-between">
            <div className="skeleton-shimmer h-4 w-32 rounded-lg" />
            <div className="skeleton-shimmer h-4 w-10 rounded-lg" />
          </div>
          <div className="skeleton-shimmer mt-2.5 h-2.5 w-full rounded-full" />
        </div>
        <div className="glass-card rounded-3xl p-5">
          <div className="flex justify-between">
            <div className="skeleton-shimmer h-6 w-20 rounded-full" />
            <div className="skeleton-shimmer h-6 w-16 rounded-full" />
          </div>
          <div className="skeleton-shimmer mt-4 h-6 w-11/12 rounded-lg" />
          <div className="skeleton-shimmer mt-2 h-6 w-3/4 rounded-lg" />
          <div className="mt-5 space-y-2.5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="skeleton-shimmer h-14 rounded-2xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (isCompleted) {
    return (
      <section className="glass-card-emerald rounded-3xl p-6 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl border border-amber-300/35 bg-amber-500/15 shadow-lg">
          <Trophy3D className="h-14 w-14" />
        </div>
        <h1 className="mt-4 text-xl font-extrabold tracking-tight text-white">
          Daily Quiz Complete!
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
          You&apos;ve answered all {dailyLimit}/{dailyLimit} questions for today
          (UTC). Come back tomorrow for a fresh set!
        </p>

        {sessionPoints > 0 && (
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="glass-subcard rounded-2xl p-3.5">
              <p className="text-[11px] font-semibold text-slate-400">
                Earned This Session
              </p>
              <div className="mt-1 flex items-center justify-center gap-1.5">
                <Coin3D className="h-5 w-5" />
                <span className="text-lg font-extrabold tabular-nums text-amber-300">
                  +{sessionPoints}
                </span>
              </div>
            </div>
            <div className="glass-subcard rounded-2xl p-3.5">
              <p className="text-[11px] font-semibold text-slate-400">
                Correct Answers
              </p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-emerald-300">
                {sessionCorrect}
              </p>
            </div>
          </div>
        )}
      </section>
    );
  }

  if (!currentQuestion) {
    return (
      <section className="glass-card rounded-3xl p-6 text-center">
        <p className="text-sm font-extrabold text-white">
          No questions available
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Check back later for new trivia questions.
        </p>
      </section>
    );
  }

  const questionNumber = Math.min(
    dailyLimit,
    answeredTodayCount + (answerResult ? 0 : 1)
  );
  const progressPercent = (questionNumber / dailyLimit) * 100;
  const categoryClass =
    CATEGORY_STYLES[currentQuestion.category.toLowerCase()] ??
    'border-slate-600/40 bg-slate-700/40 text-slate-200';
  const outOfEnergy = user.energy < 1 && !answerResult;

  return (
    <div className="space-y-4">
      {/* Progress Header */}
      <div className="glass-card rounded-3xl p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-300">
            Daily Trivia Progress
          </span>
          <span className="font-extrabold tabular-nums text-sky-300">
            {questionNumber}/{dailyLimit}
          </span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full border border-white/10 bg-slate-900/90 p-[1px]">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${progressPercent}%`,
              background: 'linear-gradient(90deg, #38bdf8 0%, #6366f1 100%)',
              boxShadow: '0 0 12px rgba(56, 189, 248, 0.55)',
            }}
          />
        </div>
      </div>

      {/* Out of Energy Banner */}
      {outOfEnergy && (
        <section className="glass-card-gold rounded-3xl p-4 text-center">
          <div className="flex items-center justify-center gap-1.5 text-sm font-extrabold text-amber-200">
            <EnergyBolt3D className="h-5 w-5" />
            <span>Out of Energy</span>
          </div>
          <p className="mt-1 text-xs text-amber-100/80">
            Energy refills +1 every hour, or refill +2 immediately with a
            rewarded ad.
          </p>
          <button
            type="button"
            disabled={showingEnergyAd || refillingEnergy}
            onClick={() => void handleRefillEnergy()}
            className="btn-3d-gold mt-3 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-extrabold"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>
              {showingEnergyAd || refillingEnergy
                ? 'Loading Rewarded Ad...'
                : 'Refill Energy (Watch Ad)'}
            </span>
          </button>
        </section>
      )}

      {/* Question Card */}
      <section className="glass-card rounded-3xl p-5">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`rounded-full border px-3 py-0.5 text-[11px] font-bold capitalize ${categoryClass}`}
          >
            {currentQuestion.category}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-300">
            <Coin3D className="h-3.5 w-3.5" />
            <span>+{currentQuestion.rewardPoints} pts</span>
          </span>
        </div>

        <h1 className="mt-4 text-base font-extrabold leading-snug tracking-tight text-white">
          {currentQuestion.question}
        </h1>

        {/* Tactile 3D Option Cards */}
        <div className="mt-4 space-y-2.5">
          {currentQuestion.options.map((optionText, idx) => {
            const isEliminated = eliminatedIndices.includes(idx);
            const isSelected = selectedIndex === idx;
            const isCorrectChoice =
              answerResult !== null && idx === answerResult.correctIndex;
            const isWrongSelected =
              answerResult !== null && isSelected && !answerResult.isCorrect;

            let optionClasses =
              'border-white/12 bg-slate-900/75 text-slate-100 hover:border-sky-400/55 hover:bg-slate-800/85';
            let badgeClasses = 'bg-white/10 text-sky-200 border border-white/10';

            if (isEliminated && !answerResult) {
              optionClasses =
                'border-white/5 bg-slate-950/35 text-slate-600 line-through opacity-45 cursor-not-allowed';
              badgeClasses = 'bg-slate-900 text-slate-600 border border-white/5';
            } else if (isCorrectChoice) {
              optionClasses =
                'border-emerald-400 bg-emerald-500/20 text-emerald-50';
              badgeClasses =
                'bg-emerald-500/30 text-emerald-100 border border-emerald-400/50';
            } else if (isWrongSelected) {
              optionClasses = 'border-rose-400 bg-rose-500/20 text-rose-50';
              badgeClasses =
                'bg-rose-500/30 text-rose-100 border border-rose-400/50';
            } else if (answerResult !== null) {
              optionClasses =
                'border-white/8 bg-slate-950/45 text-slate-500 opacity-70';
              badgeClasses = 'bg-slate-900 text-slate-500 border border-white/5';
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={
                  submitting ||
                  answerResult !== null ||
                  isEliminated ||
                  outOfEnergy
                }
                onClick={() => void handleSelectOption(idx)}
                className={`btn-3d-option flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3.5 text-left text-sm font-bold ${optionClasses}`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${badgeClasses}`}
                >
                  {OPTION_LETTERS[idx] ?? idx + 1}
                </span>
                <span className="flex-1 leading-snug">{optionText}</span>
                {isCorrectChoice && (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />
                )}
                {isWrongSelected && (
                  <XCircle className="h-5 w-5 shrink-0 text-rose-300" />
                )}
              </button>
            );
          })}
        </div>

        {/* Error feedback */}
        {error && (
          <p className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200">
            {error}
          </p>
        )}

        {/* Hint or Result Action */}
        <div className="mt-4">
          {!answerResult ? (
            <button
              type="button"
              disabled={
                hintLoading ||
                showingHintAd ||
                eliminatedIndices.length > 0 ||
                outOfEnergy ||
                submitting
              }
              onClick={() => void handleUseHint()}
              className="btn-3d-dark flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-extrabold text-amber-200"
            >
              <Lightbulb className="h-4 w-4 text-amber-300" />
              <span>
                {showingHintAd || hintLoading
                  ? 'Loading Ad for 50-50 Hint...'
                  : eliminatedIndices.length > 0
                    ? '50-50 Hint Applied'
                    : '50-50 Hint (Watch Ad)'}
              </span>
            </button>
          ) : (
            <div className="space-y-3">
              <div
                className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-bold ${
                  answerResult.isCorrect
                    ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-400/35 bg-rose-500/15 text-rose-200'
                }`}
              >
                {answerResult.isCorrect ? (
                  <Sparkles className="h-4 w-4 shrink-0 text-emerald-300" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0 text-rose-300" />
                )}
                <span>
                  {answerResult.isCorrect
                    ? `Correct! +${answerResult.pointsAwarded} points earned.`
                    : 'Not quite! Check the highlighted answer above.'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => void handleNext()}
                className="btn-3d-primary flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-extrabold"
              >
                <span>
                  {answeredTodayCount >= dailyLimit ||
                  currentIndex + 1 >= questions.length
                    ? 'Finish Daily Quiz'
                    : 'Next Question'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
