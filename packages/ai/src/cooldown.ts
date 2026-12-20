/**
 * Remembers which models recently hit a rate limit so every request doesn't
 * waste a round trip on them. The in-memory store suits tests and a single
 * process; production swaps in a Redis-backed store shared by all instances.
 */
export interface CooldownStore {
  isCoolingDown(key: string): Promise<boolean>;
  coolDown(key: string, ms: number): Promise<void>;
}

export class MemoryCooldownStore implements CooldownStore {
  private readonly until = new Map<string, number>();

  constructor(private readonly now: () => number = Date.now) {}

  async isCoolingDown(key: string): Promise<boolean> {
    const until = this.until.get(key);
    if (until === undefined) return false;
    if (until <= this.now()) {
      this.until.delete(key);
      return false;
    }
    return true;
  }

  async coolDown(key: string, ms: number): Promise<void> {
    const next = this.now() + ms;
    // Never shorten an existing, longer cooldown.
    this.until.set(key, Math.max(next, this.until.get(key) ?? 0));
  }
}
