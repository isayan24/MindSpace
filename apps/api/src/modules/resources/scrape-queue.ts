export interface BoundedQueueOptions {
  concurrency?: number;
  maxQueueSize?: number;
  onError?: (err: unknown) => void;
}

/**
 * Lightweight bounded concurrency pool to prevent unbounded `setImmediate` fan-out
 * (e.g. during large sync batches creating hundreds of URL bookmarks simultaneously).
 */
export function createBoundedTaskQueue(options: BoundedQueueOptions = {}) {
  const concurrency = Math.max(1, options.concurrency ?? 6);
  const maxQueueSize = Math.max(concurrency, options.maxQueueSize ?? 200);
  const queue: Array<() => Promise<void>> = [];
  let active = 0;

  const pump = () => {
    while (active < concurrency && queue.length > 0) {
      const task = queue.shift();
      if (!task) break;
      active += 1;
      Promise.resolve()
        .then(task)
        .catch((err) => {
          options.onError?.(err);
        })
        .finally(() => {
          active -= 1;
          pump();
        });
    }
  };

  return {
    enqueue(task: () => Promise<void>): boolean {
      if (queue.length >= maxQueueSize) {
        return false;
      }
      queue.push(task);
      setImmediate(pump);
      return true;
    },
    stats() {
      return { active, queued: queue.length, maxQueueSize, concurrency };
    },
  };
}

export const urlScrapeQueue = createBoundedTaskQueue({
  concurrency: 6,
  maxQueueSize: 200,
  onError: (err) => {
    console.warn('[ScrapeQueue] Task failed:', err);
  },
});
