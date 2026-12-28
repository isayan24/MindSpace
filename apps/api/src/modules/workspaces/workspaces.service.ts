import { prisma } from '@mindspace/db';
import { ADMIN_ERROR_CODES } from '@mindspace/shared';
import type { CreateWorkspaceInput, UpdateWorkspaceInput } from '@mindspace/validation';
import { AppError, NotFoundError } from '../../core/errors/index.js';
import { acquireUserAdvisoryLock, checkWorkspaceLimit } from '../auth/access-enforcement.js';
import * as repo from './workspaces.repository.js';

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'workspace'
  );
}

async function isUniqueSlugViolation(err: unknown): Promise<boolean> {
  return Boolean(
    err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: string }).code === 'P2002',
  );
}

async function resolveUniqueSlug(
  userId: string,
  baseName: string,
  currentWorkspaceId?: string,
  attemptOffset = 0,
): Promise<string> {
  const baseSlug = slugify(baseName);
  let uniqueSlug = attemptOffset === 0 ? baseSlug : `${baseSlug}-${attemptOffset}`;
  let counter = attemptOffset + 1;

  for (let i = 0; i < 50; i++) {
    const found = await repo.findWorkspaceBySlug(userId, uniqueSlug);
    if (!found || (currentWorkspaceId && found.id === currentWorkspaceId)) {
      return uniqueSlug;
    }
    uniqueSlug = `${baseSlug}-${counter}`;
    counter++;
  }

  return `${baseSlug}-${Date.now().toString(36)}`;
}

export async function listWorkspaces(userId: string) {
  return repo.findWorkspacesByUserId(userId);
}

export async function getWorkspaceById(userId: string, workspaceId: string) {
  const workspace = await repo.findWorkspaceById(userId, workspaceId);
  if (!workspace) {
    throw new NotFoundError('Workspace not found', 'WORKSPACE_NOT_FOUND');
  }
  return workspace;
}

export async function createWorkspace(
  userId: string,
  input: CreateWorkspaceInput,
  workspaceLimit?: number | null,
) {
  const MAX_SLUG_RETRIES = 5;
  for (let attempt = 0; attempt < MAX_SLUG_RETRIES; attempt++) {
    const uniqueSlug = await resolveUniqueSlug(userId, input.name, undefined, attempt);

    try {
      if (workspaceLimit === null || workspaceLimit === undefined) {
        return await repo.createWorkspaceRecord(userId, {
          name: input.name,
          slug: uniqueSlug,
          icon: input.icon,
          color: input.color,
        });
      }

      return await prisma.$transaction(async (tx) => {
        await acquireUserAdvisoryLock(tx, 'workspace', userId);
        const currentCount = await tx.workspace.count({ where: { userId } });
        if (!checkWorkspaceLimit(currentCount, workspaceLimit)) {
          throw new AppError(
            `Workspace limit reached (${workspaceLimit}).`,
            403,
            ADMIN_ERROR_CODES.WORKSPACE_LIMIT_REACHED,
            { currentCount, workspaceLimit },
          );
        }
        return tx.workspace.create({
          data: {
            userId,
            name: input.name,
            slug: uniqueSlug,
            icon: input.icon ?? 'folder',
            color: input.color ?? '#525252',
          },
        });
      });
    } catch (err) {
      if ((await isUniqueSlugViolation(err)) && attempt < MAX_SLUG_RETRIES - 1) {
        continue;
      }
      throw err;
    }
  }

  throw new AppError('Could not allocate a unique workspace slug.', 409, 'SLUG_CONFLICT');
}

export async function updateWorkspace(
  userId: string,
  workspaceId: string,
  input: UpdateWorkspaceInput,
) {
  const existing = await repo.findWorkspaceById(userId, workspaceId);
  if (!existing) {
    throw new NotFoundError('Workspace not found', 'WORKSPACE_NOT_FOUND');
  }

  const uniqueSlug =
    input.name !== undefined ? await resolveUniqueSlug(userId, input.name, workspaceId) : undefined;
  return repo.updateWorkspaceRecord(workspaceId, {
    name: input.name,
    slug: uniqueSlug,
    icon: input.icon,
    color: input.color,
  });
}

export async function deleteWorkspace(userId: string, workspaceId: string) {
  const existing = await repo.findWorkspaceById(userId, workspaceId);
  if (!existing) {
    throw new NotFoundError('Workspace not found', 'WORKSPACE_NOT_FOUND');
  }

  await repo.deleteWorkspaceRecord(workspaceId, userId);
  return { success: true };
}

export async function getScratchpad(userId: string, workspaceId: string) {
  const workspace = await repo.findWorkspaceById(userId, workspaceId);
  if (!workspace) {
    throw new NotFoundError('Workspace not found', 'WORKSPACE_NOT_FOUND');
  }
  return repo.findScratchpadByWorkspaceId(userId, workspaceId);
}

export async function saveScratchpad(
  userId: string,
  workspaceId: string,
  data: { elements: any[]; appState?: any; files?: any; version?: number }
) {
  const workspace = await repo.findWorkspaceById(userId, workspaceId);
  if (!workspace) {
    throw new NotFoundError('Workspace not found', 'WORKSPACE_NOT_FOUND');
  }
  return repo.upsertScratchpadRecord(userId, workspaceId, data);
}
