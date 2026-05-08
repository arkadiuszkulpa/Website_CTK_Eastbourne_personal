export const FRESH_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

export function isFreshPost(date: Date, now: number = Date.now()): boolean {
  return now - date.valueOf() < FRESH_WINDOW_MS;
}
