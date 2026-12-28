import { prisma, type Prisma } from '@mindspace/db';

export async function findUserProfileData(userId: string) {
  const [user, accounts, sessions, workspacesCount, containersCount, resourcesCount] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          emailVerified: true,
          image: true,
          preferences: true,
          createdAt: true,
        },
      }),
      prisma.account.findMany({
        where: { userId },
        select: {
          id: true,
          providerId: true,
          accountId: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.session.findMany({
        where: {
          userId,
          expiresAt: { gt: new Date() },
        },
        select: {
          id: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
          updatedAt: true,
          expiresAt: true,
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.workspace.count({ where: { userId } }),
      prisma.node.count({ where: { userId } }),
      prisma.resource.count({ where: { userId } }),
    ]);

  return {
    user,
    accounts,
    sessions,
    stats: {
      workspaces: workspacesCount,
      containers: containersCount,
      resources: resourcesCount,
    },
  };
}

export async function findSessionOwnedByUser(userId: string, sessionId: string) {
  return prisma.session.findFirst({
    where: { id: sessionId, userId },
    select: { id: true },
  });
}

export async function deleteSessionById(sessionId: string) {
  return prisma.session.delete({
    where: { id: sessionId },
  });
}

export async function deleteOtherUserSessions(userId: string, currentSessionId: string) {
  return prisma.session.deleteMany({
    where: {
      userId,
      id: { not: currentSessionId },
    },
  });
}

export async function findUserPreferencesRaw(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { preferences: true },
  });
}

export async function updateUserPreferencesRaw(
  userId: string,
  preferences: Prisma.InputJsonValue,
) {
  return prisma.user.update({
    where: { id: userId },
    data: { preferences },
    select: { preferences: true },
  });
}
