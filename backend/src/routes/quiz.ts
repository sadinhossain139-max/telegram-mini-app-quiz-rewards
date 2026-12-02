import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { telegramAuthMiddleware } from '../middleware/telegramAuth';
import { calculateLevel } from '../utils/checkin';
import { getUtcDayBounds, MAX_ENERGY, syncUserEnergy } from '../utils/energy';
import {
  DAILY_QUIZ_LIMIT,
  pickEliminatedIndices,
  validateQuizAnswer,
} from '../utils/quiz';
import { handlePostActivityReferral } from '../utils/referral';

const router = Router();

/**
 * GET /api/quiz/daily
 * Returns up to 5 unanswered questions for today (UTC), strictly omitting `correctIndex`,
 * along with `answeredTodayCount`, `dailyLimit: 5`, and synced `user`.
 */
router.get(
  '/daily',
  telegramAuthMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = req.telegramAuth!;
      const user = await prisma.user.findUnique({
        where: { telegramId: auth.telegramId },
      });

      if (!user) {
        res.status(404).json({
          error: 'Not Found',
          message:
            'User not found. Authenticate first via POST /api/auth/telegram.',
        });
        return;
      }

      const syncedUser = await syncUserEnergy(user);
      const { start, end } = getUtcDayBounds();

      const attemptsToday = await prisma.quizAttempt.findMany({
        where: {
          userId: syncedUser.id,
          createdAt: { gte: start, lt: end },
        },
        select: { questionId: true },
      });

      const answeredTodayCount = attemptsToday.length;
      const answeredIds = attemptsToday.map((a) => a.questionId);
      const remaining = Math.max(0, DAILY_QUIZ_LIMIT - answeredTodayCount);

      const rawQuestions =
        remaining > 0
          ? await prisma.quizQuestion.findMany({
              where:
                answeredIds.length > 0
                  ? { id: { notIn: answeredIds } }
                  : undefined,
              select: {
                id: true,
                category: true,
                question: true,
                optionsJson: true,
                rewardPoints: true,
              },
              take: remaining,
            })
          : [];

      const questions = rawQuestions.map((q) => ({
        id: q.id,
        category: q.category,
        question: q.question,
        options: JSON.parse(q.optionsJson) as string[],
        rewardPoints: q.rewardPoints,
      }));

      res.status(200).json({
        questions,
        answeredTodayCount,
        dailyLimit: DAILY_QUIZ_LIMIT,
        user: syncedUser,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/quiz/answer
 * Validates a quiz answer on the server, deducts 1 energy, awards points & recalculates level if correct.
 */
router.post(
  '/answer',
  telegramAuthMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const auth = req.telegramAuth!;
      const { questionId, selectedIndex } = req.body ?? {};

      if (typeof questionId !== 'string' || !questionId.trim()) {
        res.status(400).json({ error: 'Missing questionId' });
        return;
      }

      const user = await prisma.user.findUnique({
        where: { telegramId: auth.telegramId },
      });

      if (!user) {
        res.status(404).json({
          error: 'Not Found',
          message:
            'User not found. Authenticate first via POST /api/auth/telegram.',
        });
        return;
      }

      const now = new Date();
      const syncedUser = await syncUserEnergy(user, now);

      const question = await prisma.quizQuestion.findUnique({
        where: { id: questionId.trim() },
      });

      if (!question) {
        res.status(404).json({ error: 'Quiz question not found' });
        return;
      }

      const options = JSON.parse(question.optionsJson) as string[];
      const { start, end } = getUtcDayBounds(now);

      const attemptsToday = await prisma.quizAttempt.findMany({
        where: {
          userId: syncedUser.id,
          createdAt: { gte: start, lt: end },
        },
        select: { questionId: true },
      });

      const alreadyAnsweredQuestionToday = attemptsToday.some(
        (a) => a.questionId === question.id
      );

      const validation = validateQuizAnswer({
        energy: syncedUser.energy,
        answeredTodayCount: attemptsToday.length,
        alreadyAnsweredQuestionToday,
        selectedIndex: Number(selectedIndex),
        optionsCount: options.length,
        correctIndex: question.correctIndex,
        rewardPoints: question.rewardPoints,
      });

      if (!validation.ok) {
        res.status(validation.status).json({ error: validation.error });
        return;
      }

      const newPoints = syncedUser.points + validation.pointsAwarded;
      const newLevel = calculateLevel(newPoints);
      const newEnergy = syncedUser.energy - 1;
      // Start the 1-hour refill timer when dropping below MAX_ENERGY
      const nextRefillAt =
        syncedUser.energy >= MAX_ENERGY ? now : syncedUser.lastEnergyRefillAt;

      const updatedUser = await prisma.$transaction(async (tx) => {
        await tx.quizAttempt.create({
          data: {
            userId: syncedUser.id,
            questionId: question.id,
            isCorrect: validation.isCorrect,
          },
        });

        return tx.user.update({
          where: { id: syncedUser.id },
          data: {
            energy: newEnergy,
            lastEnergyRefillAt: nextRefillAt,
            points: newPoints,
            level: newLevel,
          },
        });
      });

      const postActivity = await handlePostActivityReferral(
        prisma,
        updatedUser.id,
        validation.pointsAwarded
      );

      res.status(200).json({
        isCorrect: validation.isCorrect,
        correctIndex: question.correctIndex,
        pointsAwarded: validation.pointsAwarded,
        user: postActivity.user,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/quiz/hint
 * Returns 2 random wrong option indices for a 50-50 hint.
 */
router.post(
  '/hint',
  telegramAuthMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { questionId } = req.body ?? {};
      if (typeof questionId !== 'string' || !questionId.trim()) {
        res.status(400).json({ error: 'Missing questionId' });
        return;
      }

      // TODO(Step 4): Enforce AdsGram rewarded ad verification before issuing a 50-50 hint.

      const question = await prisma.quizQuestion.findUnique({
        where: { id: questionId.trim() },
      });

      if (!question) {
        res.status(404).json({ error: 'Quiz question not found' });
        return;
      }

      const options = JSON.parse(question.optionsJson) as string[];
      const eliminatedIndices = pickEliminatedIndices(
        options.length,
        question.correctIndex
      );

      res.status(200).json({ eliminatedIndices });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
