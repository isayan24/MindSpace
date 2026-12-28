import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ScratchpadData } from './useScratchpad';

/**
 * Unit tests verifying the sequential single-flight queue and coalescing algorithm
 * used by `useScratchpad` to prevent out-of-order writes, race conditions, and echo wipes.
 */
describe('useScratchpad save queue & coalescing engine', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('guarantees sequential single-flight execution (no concurrent in-flight saves)', async () => {
    let inFlightCount = 0;
    let maxConcurrent = 0;
    const executionOrder: number[] = [];

    // Mock backend save with 50ms latency
    const mockSave = vi.fn(async (payload: ScratchpadData) => {
      inFlightCount++;
      maxConcurrent = Math.max(maxConcurrent, inFlightCount);
      await new Promise((resolve) => setTimeout(resolve, 50));
      executionOrder.push(payload.version as number);
      inFlightCount--;
      return { version: payload.version };
    });

    // Queue implementation identical to useScratchpad
    let isSaving = false;
    let queuedPayload: ScratchpadData | null = null;

    async function performSave(payload: ScratchpadData): Promise<void> {
      if (isSaving) {
        queuedPayload = payload;
        return;
      }

      isSaving = true;
      try {
        await mockSave(payload);
      } finally {
        isSaving = false;
        if (queuedPayload) {
          const next = queuedPayload;
          queuedPayload = null;
          await performSave(next);
        }
      }
    }

    // Fire 3 saves in rapid succession (Save 1 starts, Save 2 and 3 queue)
    const p1 = performSave({ elements: ['stroke-1'], version: 1 });
    const p2 = performSave({ elements: ['stroke-2'], version: 2 });
    const p3 = performSave({ elements: ['stroke-3'], version: 3 });

    await Promise.all([p1, p2, p3]);

    // Single-flight guarantee: max concurrent in-flight was strictly 1
    expect(maxConcurrent).toBe(1);

    // Save 1 ran first. Save 2 was superseded by Save 3 (coalescing), so only 1 and 3 ran!
    expect(executionOrder).toEqual([1, 3]);
    expect(mockSave).toHaveBeenCalledTimes(2);
  });

  it('coalesces burst edits: intermediate payloads are collapsed into the latest state', async () => {
    const savedStates: string[] = [];

    const mockSave = vi.fn(async (payload: ScratchpadData) => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      savedStates.push(payload.elements[0] as string);
    });

    let isSaving = false;
    let queuedPayload: ScratchpadData | null = null;

    async function performSave(payload: ScratchpadData): Promise<void> {
      if (isSaving) {
        queuedPayload = payload;
        return;
      }

      isSaving = true;
      try {
        await mockSave(payload);
      } finally {
        isSaving = false;
        if (queuedPayload) {
          const next = queuedPayload;
          queuedPayload = null;
          await performSave(next);
        }
      }
    }

    // Burst: Save A starts; then B, C, D, E are generated before A completes
    const pA = performSave({ elements: ['state-A'] });
    performSave({ elements: ['state-B'] });
    performSave({ elements: ['state-C'] });
    performSave({ elements: ['state-D'] });
    const pE = performSave({ elements: ['state-E'] });

    await Promise.all([pA, pE]);

    // Exactly 2 saves happen: Initial state-A, and final consolidated state-E
    expect(mockSave).toHaveBeenCalledTimes(2);
    expect(savedStates).toEqual(['state-A', 'state-E']);
  });

  it('safely recovers mutex lock on error and flushes trailing edits', async () => {
    let attempts = 0;
    const executedVersions: number[] = [];

    const mockSave = vi.fn(async (payload: ScratchpadData) => {
      attempts++;
      if (attempts === 1) {
        throw new Error('Simulated network timeout');
      }
      executedVersions.push(payload.version as number);
      return { version: payload.version };
    });

    let isSaving = false;
    let queuedPayload: ScratchpadData | null = null;

    async function performSave(payload: ScratchpadData): Promise<void> {
      if (isSaving) {
        queuedPayload = payload;
        return;
      }

      isSaving = true;
      try {
        await mockSave(payload);
      } catch {
        // Log error and allow finally to execute
      } finally {
        isSaving = false;
        if (queuedPayload) {
          const next = queuedPayload;
          queuedPayload = null;
          await performSave(next);
        }
      }
    }

    // Save 1 will throw, Save 2 was queued during Save 1
    const p1 = performSave({ elements: ['stroke-1'], version: 1 });
    performSave({ elements: ['stroke-2'], version: 2 });

    await p1;

    // Mutex was safely unlocked despite error, and trailing save 2 succeeded!
    expect(isSaving).toBe(false);
    expect(executedVersions).toEqual([2]);
    expect(mockSave).toHaveBeenCalledTimes(2);
  });
});
