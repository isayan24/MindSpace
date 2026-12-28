import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockListWorkspaces = vi.fn();
const mockListNodes = vi.fn();
const mockListResources = vi.fn();

vi.mock('./http-repository', () => ({
  httpRepository: {
    workspaces: { list: (...args: unknown[]) => mockListWorkspaces(...args) },
    nodes: { list: (...args: unknown[]) => mockListNodes(...args) },
    resources: { list: (...args: unknown[]) => mockListResources(...args) },
  },
}));

import { checkAndHydrate } from './hydration';

describe('checkAndHydrate', () => {
  const mockSeed = vi.fn();
  const mockListLocalWorkspaces = vi.fn();
  const mockSwitchUser = vi.fn();
  const mockGetActiveUser = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockSwitchUser.mockResolvedValue(true);
    mockGetActiveUser.mockResolvedValue('user-a');
    mockListLocalWorkspaces.mockResolvedValue([]);
    mockSeed.mockResolvedValue({ workspacesCount: 1, nodesCount: 1, resourcesCount: 1 });

    (globalThis as any).window = {
      mindSpaceDesktop: {
        auth: {
          switchUser: mockSwitchUser,
          getActiveUser: mockGetActiveUser,
        },
        db: {
          workspaces: { list: mockListLocalWorkspaces },
          seed: mockSeed,
          setActiveUser: vi.fn().mockResolvedValue(true),
        },
      },
    };
  });

  it('aborts without calling db.seed if any workspace fetch fails', async () => {
    mockListWorkspaces.mockResolvedValue([
      { id: 'ws-1', name: 'One' },
      { id: 'ws-2', name: 'Two' },
    ]);
    mockListNodes
      .mockResolvedValueOnce([{ id: 'n-1' }])
      .mockRejectedValueOnce(new Error('500 Internal Server Error'));
    mockListResources.mockResolvedValue([]);

    const result = await checkAndHydrate('user-a');

    expect(result).toEqual({ hydrated: false, reason: 'error' });
    expect(mockSeed).not.toHaveBeenCalled();
  });

  it('blocks concurrent hydration across different users', async () => {
    let resolveWorkspaces!: (val: unknown[]) => void;
    mockListWorkspaces.mockReturnValue(
      new Promise((resolve) => {
        resolveWorkspaces = resolve;
      })
    );
    mockListResources.mockResolvedValue([]);

    const first = checkAndHydrate('user-a');
    await Promise.resolve();
    const second = await checkAndHydrate('user-b');

    expect(second).toEqual({ hydrated: false, reason: 'in-progress' });

    resolveWorkspaces([]);
    await first;
  });
});
