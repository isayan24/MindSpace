import type { Prisma } from '@mindspace/db';
import {
  UserPreferencesSchema,
  type UpdateUserPreferencesInput,
  type UserPreferencesInput,
} from '@mindspace/validation';
import { BadRequestError, NotFoundError } from '../../core/errors/index.js';
import * as repo from './users.repository.js';

function normalizePreferences(raw: unknown): UserPreferencesInput {
  const parsed = UserPreferencesSchema.safeParse(raw && typeof raw === 'object' ? raw : {});
  if (parsed.success) {
    return parsed.data;
  }
  return UserPreferencesSchema.parse({});
}

export async function getProfile(userId: string, currentSessionId: string) {
  const { user, accounts, sessions, stats } = await repo.findUserProfileData(userId);
  if (!user) {
    throw new NotFoundError('User not found', 'USER_NOT_FOUND');
  }

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      image: user.image,
      createdAt: user.createdAt,
    },
    accounts,
    sessions: sessions.map((s) => ({
      ...s,
      isCurrent: s.id === currentSessionId,
    })),
    stats,
    preferences: normalizePreferences(user.preferences),
  };
}

export async function revokeSession(
  userId: string,
  sessionId: string,
  currentSessionId: string,
) {
  if (sessionId === currentSessionId) {
    throw new BadRequestError(
      'Cannot revoke the active session. Use Sign Out instead.',
      'CANNOT_REVOKE_CURRENT_SESSION',
    );
  }

  const existing = await repo.findSessionOwnedByUser(userId, sessionId);
  if (!existing) {
    throw new NotFoundError('Session not found', 'SESSION_NOT_FOUND');
  }

  await repo.deleteSessionById(sessionId);
  return { success: true };
}

export async function revokeOtherSessions(userId: string, currentSessionId: string) {
  const result = await repo.deleteOtherUserSessions(userId, currentSessionId);
  return { revokedCount: result.count };
}

export async function getPreferences(userId: string): Promise<UserPreferencesInput> {
  const record = await repo.findUserPreferencesRaw(userId);
  if (!record) {
    throw new NotFoundError('User not found', 'USER_NOT_FOUND');
  }
  return normalizePreferences(record.preferences);
}

export async function updatePreferences(
  userId: string,
  patch: UpdateUserPreferencesInput,
): Promise<UserPreferencesInput> {
  const existing = await repo.findUserPreferencesRaw(userId);
  if (!existing) {
    throw new NotFoundError('User not found', 'USER_NOT_FOUND');
  }

  const current = normalizePreferences(existing.preferences);
  const merged = UserPreferencesSchema.parse({
    ...current,
    ...patch,
  });

  const updated = await repo.updateUserPreferencesRaw(
    userId,
    merged as unknown as Prisma.InputJsonValue,
  );

  return normalizePreferences(updated.preferences);
}
