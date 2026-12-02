import { describe, expect, it } from "vitest";
import { LoginThrottle } from "./throttle";

const MIN = 60_000;

describe("LoginThrottle", () => {
  it("allows attempts until the failure limit is reached, then locks", () => {
    const t = new LoginThrottle(3, 10 * MIN, 10 * MIN);
    for (let i = 0; i < 2; i++) t.recordFailure(i * 1000);
    expect(t.retryAfterMs(5000)).toBe(0);
    t.recordFailure(5000);
    expect(t.retryAfterMs(6000)).toBeGreaterThan(0);
    expect(t.retryAfterMs(5000 + 10 * MIN)).toBe(0);
  });

  it("forgets old failures outside the window", () => {
    const t = new LoginThrottle(3, 10 * MIN, 10 * MIN);
    t.recordFailure(0);
    t.recordFailure(1000);
    t.recordFailure(20 * MIN); // the first two are too old to count
    expect(t.retryAfterMs(20 * MIN)).toBe(0);
  });

  it("resets after a successful login", () => {
    const t = new LoginThrottle(3, 10 * MIN, 10 * MIN);
    t.recordFailure(0);
    t.recordFailure(1);
    t.recordSuccess();
    t.recordFailure(2);
    expect(t.retryAfterMs(3)).toBe(0);
  });
});
