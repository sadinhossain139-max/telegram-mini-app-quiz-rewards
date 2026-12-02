import type { User } from '@prisma/client';
import { prisma } from '../lib/prisma';

export const MAX_ENERGY = 5;
export const ENERGY_REFILL_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

export interface EnergySyncResult {
  energy: number;
  lastEnergyRefillAt: Date;
  changed: boolean;
}

/**
 * Computes regenerated energy (+1 per full hour elapsed since `lastEnergyRefillAt`, capped at MAX_ENERGY = 5).
 * Preserves partial hour progress while below MAX_ENERGY; resets timestamp to `now` when full.
 */
export function computeEnergySync(
  currentEnergy: number,
  lastEnergyRefillAt: Date,
  now: Date = new Date()
): EnergySyncResult {
  // Clamp legacy or out-of-range values above MAX_ENERGY
  if (currentEnergy > MAX_ENERGY) {
    return {
      energy: MAX_ENERGY,
      lastEnergyRefillAt: now,
      changed: true,
    };
  }

  if (currentEnergy >= MAX_ENERGY) {
    return {
      energy: MAX_ENERGY,
      lastEnergyRefillAt,
      changed: false,
    };
  }

  const elapsedMs = Math.max(0, now.getTime() - lastEnergyRefillAt.getTime());
  const fullHours = Math.floor(elapsedMs / ENERGY_REFILL_INTERVAL_MS);

  if (fullHours < 1) {
    return {
      energy: Math.max(0, currentEnergy),
      lastEnergyRefillAt,
      changed: currentEnergy < 0,
    };
  }

  const nextEnergy = Math.min(MAX_ENERGY, Math.max(0, currentEnergy) + fullHours);
  const nextRefillAt =
    nextEnergy >= MAX_ENERGY
      ? now
      : new Date(lastEnergyRefillAt.getTime() + fullHours * ENERGY_REFILL_INTERVAL_MS);

  return {
    energy: nextEnergy,
    lastEnergyRefillAt: nextRefillAt,
    changed: true,
  };
}

/**
 * Syncs a user's energy in the database if regeneration occurred, returning the up-to-date User record.
 */
export async function syncUserEnergy<
  T extends Pick<User, 'id' | 'energy' | 'lastEnergyRefillAt'>
>(user: T, now: Date = new Date()): Promise<T> {
  const result = computeEnergySync(user.energy, user.lastEnergyRefillAt, now);

  if (!result.changed) {
    return user;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      energy: result.energy,
      lastEnergyRefillAt: result.lastEnergyRefillAt,
    },
  });

  return {
    ...user,
    energy: result.energy,
    lastEnergyRefillAt: result.lastEnergyRefillAt,
  };
}

/**
 * Returns the inclusive start and exclusive end Date bounds for the current UTC calendar day.
 */
export function getUtcDayBounds(now: Date = new Date()): {
  start: Date;
  end: Date;
} {
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );
  const end = new Date(start.getTime() + 86_400_000);
  return { start, end };
}
