import { useCallback, useEffect, useRef, useState } from 'react';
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
  general: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  tech: 'bg-violet-500/15 text-violet-300 ring-violet-500/30',
  sports: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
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
        onToast('💡 50-50 Hint applied! Two wrong answers removed.', 'success');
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
        onToast(`⚡ Refilled +${res.energyAwarded} Energy!`, 'success');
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
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center">
        <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
        <p className="mt-3 text-xs text-slate-400">
          Loading daily questions...
        </p>
      </div>
    );
  }

  if (isCompleted) {
    return (
      <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-emerald-500/15 to-slate-900/90 p-6 text-center shadow-xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/20 text-4xl ring-1 ring-emerald-500/40">
          🏆
        </div>
        <h2 className="mt-4 text-xl font-extrabold text-white">
          Daily Quiz Complete!
        </h2>
        <p className="mt-1.5 text-xs text-slate-300">
          You&apos;ve answered all {dailyLimit}/{dailyLimit} questions for today
          (UTC). Come back tomorrow for a fresh set!
        </p>

        {sessionPoints > 0 && (
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-950/70 p-3 ring-1 ring-slate-800">
              <p className="text-[11px] text-slate-400">Earned This Session</p>
              <p className="mt-0.5 text-lg font-bold text-amber-300">
                +{sessionPoints} pts
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/70 p-3 ring-1 ring-slate-800">
              <p className="text-[11px] text-slate-400">Correct Answers</p>
              <p className="mt-0.5 text-lg font-bold text-emerald-400">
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
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 text-center">
        <p className="text-sm font-semibold text-white">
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
    'bg-slate-700/40 text-slate-200 ring-slate-600/40';
  const outOfEnergy = user.energy < 1 && !answerResult;

  return (
    <div className="space-y-4">
      {/* Progress Header */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-300">
            Daily Trivia Progress
          </span>
          <span className="font-bold text-sky-300">
            {questionNumber}/{dailyLimit}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-400 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Out of Energy Banner */}
      {outOfEnergy && (
        <section className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-center">
          <p className="text-sm font-bold text-amber-200">⚡ Out of Energy</p>
          <p className="mt-1 text-xs text-amber-200/80">
            Energy refills +1 every hour, or refill +2 immediately with a
            rewarded ad.
          </p>
          <button
            type="button"
            disabled={showingEnergyAd || refillingEnergy}
            onClick={() => void handleRefillEnergy()}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-md transition active:scale-[0.98] disabled:opacity-55"
          >
            <span>🎬</span>
            <span>
              {showingEnergyAd || refillingEnergy
                ? 'Loading Rewarded Ad...'
                : 'Refill Energy (Watch Ad)'}
            </span>
          </button>
        </section>
      )}

      {/* Question Card */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/85 p-5 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ring-1 ${categoryClass}`}
          >
            {currentQuestion.category}
          </span>
          <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 ring-1 ring-amber-500/30">
            +{currentQuestion.rewardPoints} pts
          </span>
        </div>

        <h2 className="mt-4 text-base font-bold leading-snug text-white">
          {currentQuestion.question}
        </h2>

        {/* Options */}
        <div className="mt-4 space-y-2.5">
          {currentQuestion.options.map((optionText, idx) => {
            const isEliminated = eliminatedIndices.includes(idx);
            const isSelected = selectedIndex === idx;
            const isCorrectChoice =
              answerResult !== null && idx === answerResult.correctIndex;
            const isWrongSelected =
              answerResult !== null && isSelected && !answerResult.isCorrect;

            let optionClasses =
              'border-slate-800 bg-slate-950/70 text-slate-100 hover:border-sky-500/50 hover:bg-slate-800/80';

            if (isEliminated && !answerResult) {
              optionClasses =
                'border-slate-800/40 bg-slate-950/30 text-slate-600 line-through opacity-45 cursor-not-allowed';
            } else if (isCorrectChoice) {
              optionClasses =
                'border-emerald-400 bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/50';
            } else if (isWrongSelected) {
              optionClasses =
                'border-rose-400 bg-rose-500/20 text-rose-100 ring-1 ring-rose-400/50';
            } else if (answerResult !== null) {
              optionClasses =
                'border-slate-800/60 bg-slate-950/40 text-slate-500 opacity-70';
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
                className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-sm font-medium transition-all active:scale-[0.99] ${optionClasses}`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800/90 text-xs font-bold text-slate-200">
                  {OPTION_LETTERS[idx] ?? idx + 1}
                </span>
                <span className="flex-1">{optionText}</span>
                {isCorrectChoice && (
                  <span className="text-sm font-bold text-emerald-300">✓</span>
                )}
                {isWrongSelected && (
                  <span className="text-sm font-bold text-rose-300">✕</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Error feedback */}
        {error && (
          <p className="mt-3 rounded-lg bg-rose-500/15 px-3 py-2 text-xs text-rose-200 ring-1 ring-rose-500/30">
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
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-violet-400/35 bg-violet-500/15 px-4 py-2.5 text-xs font-bold text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-45"
            >
              <span>💡</span>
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
                className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                  answerResult.isCorrect
                    ? 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/30'
                }`}
              >
                {answerResult.isCorrect
                  ? `🎉 Correct! +${answerResult.pointsAwarded} points earned.`
                  : 'Not quite! Check the highlighted answer above.'}
              </div>

              <button
                type="button"
                onClick={() => void handleNext()}
                className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-sky-500/20 transition active:scale-[0.98]"
              >
                {answeredTodayCount >= dailyLimit ||
                currentIndex + 1 >= questions.length
                  ? 'Finish Daily Quiz'
                  : 'Next Question →'}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
