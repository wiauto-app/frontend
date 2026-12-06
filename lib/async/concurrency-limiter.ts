/**
 * Limits how many async tasks run at the same time. Extra tasks wait in FIFO
 * order and start as soon as a running one settles (success or failure).
 */
export type ConcurrencyLimiter = <T>(task: () => Promise<T>) => Promise<T>;

export function createConcurrencyLimiter(max_concurrent: number): ConcurrencyLimiter {
  const limit = Math.max(1, Math.floor(max_concurrent));
  const queue: (() => void)[] = [];
  let active = 0;

  const release = () => {
    active -= 1;
    queue.shift()?.();
  };

  return <T>(task: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const start = () => {
        active += 1;
        task().then(resolve, reject).finally(release);
      };

      if (active < limit) {
        start();
      } else {
        queue.push(start);
      }
    });
}
