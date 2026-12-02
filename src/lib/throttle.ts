/**
 * Slows down password guessing: after `maxFailures` wrong passwords within
 * `windowMs`, logins are refused for `lockMs`. One counter for the whole app
 * (there is a single owner account). It lives in memory, so each server
 * instance keeps its own count.
 */
export class LoginThrottle {
  private failures: number[] = [];
  private lockedUntil = 0;

  constructor(
    private readonly maxFailures = 5,
    private readonly windowMs = 10 * 60_000,
    private readonly lockMs = 10 * 60_000,
  ) {}

  /** Milliseconds to wait before the next attempt, or 0 when attempts are allowed. */
  retryAfterMs(now: number): number {
    return Math.max(0, this.lockedUntil - now);
  }

  recordFailure(now: number): void {
    this.failures = this.failures.filter((t) => now - t < this.windowMs);
    this.failures.push(now);
    if (this.failures.length >= this.maxFailures) {
      this.lockedUntil = now + this.lockMs;
      this.failures = [];
    }
  }

  recordSuccess(): void {
    this.failures = [];
    this.lockedUntil = 0;
  }
}
