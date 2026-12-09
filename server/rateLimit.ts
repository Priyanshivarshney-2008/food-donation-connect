const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 10;

const buckets = new Map<string, number[]>();

export function checkSlidingRateLimit(key: string, nowMs = Date.now()): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const cutoff = nowMs - WINDOW_MS;
  const timestamps = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = timestamps[0];
    const retryAfterMs = Math.max(1000, oldest + WINDOW_MS - nowMs);
    buckets.set(key, timestamps);
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  timestamps.push(nowMs);
  buckets.set(key, timestamps);
  return { allowed: true, retryAfterSeconds: 0 };
}

// Per-reservation in-process lock so concurrent verify requests serialize strictly
const reservationQueues = new Map<string, Promise<unknown>>();

export async function withReservationLock<T>(
  reservationId: string,
  fn: () => Promise<T> | T,
): Promise<T> {
  const prior = reservationQueues.get(reservationId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prior.then(() => current);
  reservationQueues.set(reservationId, chained);

  try {
    await prior;
    return await fn();
  } finally {
    release();
    if (reservationQueues.get(reservationId) === chained) {
      reservationQueues.delete(reservationId);
    }
  }
}
