import { httpRepository } from './http-repository';
import type { NodeItem, ResourceItem } from './types';

let hydratingUserId: string | null = null;

export interface HydrationResult {
  hydrated: boolean;
  reason?: 'not-desktop' | 'already-hydrated' | 'in-progress' | 'error';
  workspacesCount?: number;
  nodesCount?: number;
  resourcesCount?: number;
}

export async function checkAndHydrate(userId: string): Promise<HydrationResult> {
  if (typeof window === 'undefined' || !window.mindSpaceDesktop?.db) {
    return { hydrated: false, reason: 'not-desktop' };
  }

  if (hydratingUserId !== null) {
    return { hydrated: false, reason: 'in-progress' };
  }

  const db = window.mindSpaceDesktop.db;

  try {
    hydratingUserId = userId;

    // Ensure desktop DB is switched to this specific user's database
    if (window.mindSpaceDesktop.auth?.switchUser) {
      await window.mindSpaceDesktop.auth.switchUser(userId);
    } else {
      await db.setActiveUser(userId);
    }

    // Check if local database already has workspaces for this user
    const existingWorkspaces = await db.workspaces.list();
    if (existingWorkspaces.length > 0) {
      return { hydrated: false, reason: 'already-hydrated' };
    }

    console.log(`[MindSpace Hydration] Initializing SQLite bootstrap for user ${userId}...`);

    // 1. Fetch all cloud workspaces
    const workspaces = await httpRepository.workspaces.list();

    const allNodes: NodeItem[] = [];
    const allResources: ResourceItem[] = [];

    // 2. Fetch all nodes and resources for each workspace (fail closed to avoid latching partial state)
    for (const ws of workspaces) {
      const [wsNodes, wsResources] = await Promise.all([
        httpRepository.nodes.list(ws.id, { all: true }),
        httpRepository.resources.list({ workspaceId: ws.id }),
      ]);
      allNodes.push(...wsNodes);
      allResources.push(...wsResources);
    }

    // 3. Fetch root (unassigned) resources
    const rootResources = await httpRepository.resources.list({ parentNodeId: null });
    for (const res of rootResources) {
      if (!allResources.some((r) => r.id === res.id)) {
        allResources.push(res);
      }
    }

    // Ensure the active desktop user did not switch while HTTP fetches were in flight
    if (window.mindSpaceDesktop.auth?.getActiveUser) {
      const currentActiveUser = await window.mindSpaceDesktop.auth.getActiveUser();
      if (currentActiveUser !== userId) {
        return { hydrated: false, reason: 'error' };
      }
    }

    // 4. Seed into local SQLite inside a single atomic transaction
    const seedResult = await db.seed({
      userId,
      workspaces,
      nodes: allNodes,
      resources: allResources,
    });

    console.log(
      `[MindSpace Hydration] Successfully seeded ${seedResult.workspacesCount} workspaces, ${seedResult.nodesCount} nodes, ${seedResult.resourcesCount} resources into local SQLite.`
    );

    return {
      hydrated: true,
      ...seedResult,
    };
  } catch (error) {
    console.error('[MindSpace Hydration] Error during initial hydration:', error);
    return { hydrated: false, reason: 'error' };
  } finally {
    if (hydratingUserId === userId) {
      hydratingUserId = null;
    }
  }
}
