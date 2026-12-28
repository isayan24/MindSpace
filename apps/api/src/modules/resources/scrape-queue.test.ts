import { describe, it, expect } from 'vitest';
import { createBoundedTaskQueue } from './scrape-queue.js';

describe('createBoundedTaskQueue', () => {
  it('limits concurrent executions and enforces maxQueueSize', async () => {
    let active = 0;
    let maxObserved = 0;
    let completed = 0;
    const queue = createBoundedTaskQueue({ concurrency: 2, maxQueueSize: 4 });

    const tasks = Array.from({ length: 6 }, () =>
      queue.enqueue(async () => {
        active += 1;
        maxObserved = Math.max(maxObserved, active);
        await new Promise((r) => setTimeout(r, 15));
        active -= 1;
        completed += 1;
      }),
    );

    expect(tasks.slice(0, 4)).toEqual([true, true, true, true]);
    expect(tasks.slice(4)).toEqual([false, false]);

    await new Promise((r) => setTimeout(r, 100));
    expect(maxObserved).toBeLessThanOrEqual(2);
    expect(completed).toBe(4);
  });
});
