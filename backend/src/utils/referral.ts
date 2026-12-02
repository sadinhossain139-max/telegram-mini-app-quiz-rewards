import type { PrismaClient, User } from '@prisma/client';
import { calculateLevel } from './checkin';

export const REFERRAL_INVITER_ACTIVATION_BONUS = 100;
export const REFERRAL_INVITEE_ACTIVATION_BONUS = 50;
export const REFERRAL_COMMISSION_RATE = 0.1;

export const SQUAD_MILESTONES = [
  { target: 5, rewardPoints: 500 },
  { target: 15, rewardPoints: 1500 },
] as const;

export type SquadMilestoneTarget = (typeof SQUAD_MILESTONES)[number]['target'];

export function calculateReferralCommission(earnedPoints: number): number {
  if (!Number.isFinite(earnedPoints) || earnedPoints <= 0) return 0;
  return Math.floor(earnedPoints * REFERRAL_COMMISSION_RATE);
}

export function parseClaimedMilestones(raw: string): number[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((n): n is number => typeof n === 'number');
  } catch {
    return [];
  }
}

export function buildInviteLink(
  botUsername: string,
  appShortName: string,
  telegramId: string
): string {
  const cleanBot = botUsername.replace(/^@/, '').trim();
  const cleanApp = appShortName.replace(/^\/|\/$/g, '').trim();
  return `https://t.me/${cleanBot}/${cleanApp}?startapp=ref_${telegramId}`;
}

export interface PostActivityReferralResult {
  user: User;
  referralActivated: boolean;
  commissionAwarded: number;
}

/**
 * Called whenever a user completes an earning activity (Quiz, Spin, Check-in, Task):
 * 1. Increments `user.weeklyPoints` by `earnedPoints`.
 * 2. If user was referred (`referredById`) and `referralActive === false`, checks if user has
 *    completed >= 1 QuizAttempt OR >= 1 TASK_BONUS AdRewardLog. If so, flips `referralActive = true`
 *    and awards +100 activation bonus to inviter and +50 activation bonus to invitee.
 * 3. If user was referred and `referralActive === true`, credits 10% (`Math.floor(earnedPoints * 0.10)`)
 *    from the platform pool to the inviter's `points`, `weeklyPoints`, and `referralCommissionEarned`.
 */
export async function handlePostActivityReferral(
  prismaClient: PrismaClient,
  userId: string,
  earnedPoints: number
): Promise<PostActivityReferralResult> {
  const safeEarned = Math.max(0, Math.floor(earnedPoints));

  return prismaClient.$transaction(async (tx) => {
    let user = await tx.user.findUniqueOrThrow({
      where: { id: userId },
    });

    if (safeEarned > 0) {
      user = await tx.user.update({
        where: { id: user.id },
        data: {
          weeklyPoints: { increment: safeEarned },
        },
      });
    }

    let referralActivated = false;
    let commissionAwarded = 0;

    if (user.referredById) {
      const inviterId = user.referredById;
      let isActive = user.referralActive;

      if (!isActive) {
        const [quizCount, taskCount] = await Promise.all([
          tx.quizAttempt.count({ where: { userId: user.id } }),
          tx.adRewardLog.count({
            where: { userId: user.id, placement: 'TASK_BONUS' },
          }),
        ]);

        if (quizCount >= 1 || taskCount >= 1) {
          const inviteeNewPoints =
            user.points + REFERRAL_INVITEE_ACTIVATION_BONUS;
          user = await tx.user.update({
            where: { id: user.id },
            data: {
              referralActive: true,
              points: inviteeNewPoints,
              weeklyPoints: { increment: REFERRAL_INVITEE_ACTIVATION_BONUS },
              level: calculateLevel(inviteeNewPoints),
            },
          });

          const inviter = await tx.user.findUnique({
            where: { id: inviterId },
          });
          if (inviter) {
            const inviterNewPoints =
              inviter.points + REFERRAL_INVITER_ACTIVATION_BONUS;
            await tx.user.update({
              where: { id: inviter.id },
              data: {
                points: inviterNewPoints,
                weeklyPoints: { increment: REFERRAL_INVITER_ACTIVATION_BONUS },
                level: calculateLevel(inviterNewPoints),
              },
            });
          }

          isActive = true;
          referralActivated = true;
        }
      }

      if (isActive && safeEarned > 0) {
        const commission = calculateReferralCommission(safeEarned);
        if (commission > 0) {
          const inviter = await tx.user.findUnique({
            where: { id: inviterId },
          });
          if (inviter) {
            const inviterNewPoints = inviter.points + commission;
            await tx.user.update({
              where: { id: inviter.id },
              data: {
                points: inviterNewPoints,
                weeklyPoints: { increment: commission },
                referralCommissionEarned: { increment: commission },
                level: calculateLevel(inviterNewPoints),
              },
            });
            commissionAwarded = commission;
          }
        }
      }
    }

    return {
      user,
      referralActivated,
      commissionAwarded,
    };
  });
}
