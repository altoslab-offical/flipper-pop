import { describe, expect, it } from 'vitest';
import {
  computeDailyLeaderboard,
  computePercentileBeat,
  formatDailyResetCountdown,
  getDailyClearRateLabel,
} from '../src/game/leaderboard';

describe('Flipper Pop Daily Region Race', () => {
  it('ranks 12 regions monotonically and boosts player region score', () => {
    const now = Date.UTC(2026, 11, 20, 12, 0, 0);
    const before = computeDailyLeaderboard('2026-12-20', 'TW', {}, now);
    const after = computeDailyLeaderboard('2026-12-20', 'TW', { TW: 900 }, now);
    expect(before.entries).toHaveLength(12);
    for (let i = 1; i < before.entries.length; i++) {
      expect(before.entries[i - 1].clears).toBeGreaterThanOrEqual(before.entries[i].clears);
    }
    expect(after.playerRegionRank).toBe(1);
    expect(getDailyClearRateLabel('2026-12-20')).toMatch(/^\d\.\d%$/);
    expect(formatDailyResetCountdown(Date.UTC(2026, 11, 20, 20, 15, 30))).toBe('03:44:30');
    expect(computePercentileBeat(0)).toBe(10);
    expect(computePercentileBeat(100)).toBe(99);
  });
});
