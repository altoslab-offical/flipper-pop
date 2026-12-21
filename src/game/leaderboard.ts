import type { BallSkinId } from './types';

export interface RegionSpec {
  id: string;
  code: string;
  name: string;
  baseWeight: number;
}

export interface LeaderboardEntry {
  region: RegionSpec;
  clears: number;
  rank: number;
  isPlayerRegion: boolean;
  sharePct: number;
}

export interface DailyLeaderboardSnapshot {
  dateKey: string;
  clearRateLabel: string;
  totalClears: number;
  playerRegionRank: number;
  entries: LeaderboardEntry[];
}

export interface BallSkinSpec {
  id: BallSkinId;
  name: string;
  cost: number;
  minClears: number;
  core: string;
  rim: string;
  trail: string;
  desc: string;
}

export const REGIONS: RegionSpec[] = [
  { id: 'TW', code: 'TW', name: 'Taiwan', baseWeight: 1.0 },
  { id: 'JP', code: 'JP', name: 'Tokyo', baseWeight: 1.24 },
  { id: 'US-CA', code: 'US', name: 'California', baseWeight: 1.15 },
  { id: 'KR', code: 'KR', name: 'Seoul', baseWeight: 1.08 },
  { id: 'US-NY', code: 'US', name: 'New York', baseWeight: 0.94 },
  { id: 'HK', code: 'HK', name: 'Hong Kong', baseWeight: 0.89 },
  { id: 'SG', code: 'SG', name: 'Singapore', baseWeight: 0.82 },
  { id: 'GB', code: 'GB', name: 'London', baseWeight: 0.78 },
  { id: 'CA', code: 'CA', name: 'Toronto', baseWeight: 0.71 },
  { id: 'AU', code: 'AU', name: 'Sydney', baseWeight: 0.65 },
  { id: 'FR', code: 'FR', name: 'Paris', baseWeight: 0.61 },
  { id: 'DE', code: 'DE', name: 'Berlin', baseWeight: 0.56 },
];

export const BALL_SKINS: BallSkinSpec[] = [
  { id: 'chrome', name: 'Pearl Chrome', cost: 0, minClears: 0, core: '#ffffff', rim: '#7b93ad', trail: '#ffae33', desc: 'Classic glossy pinball' },
  { id: 'sakura', name: 'Sakura Pop', cost: 40, minClears: 0, core: '#ffe4ef', rim: '#ec4899', trail: '#f472b6', desc: 'Blossom comet glow' },
  { id: 'solar', name: 'Solar Spark', cost: 90, minClears: 0, core: '#fef9c3', rim: '#f59e0b', trail: '#fb923c', desc: 'Golden flame streak' },
  { id: 'emerald', name: 'Mint Marble', cost: 150, minClears: 0, core: '#dcfce7', rim: '#16a34a', trail: '#4ade80', desc: 'Meadow speed sphere' },
  { id: 'royal', name: 'Royal Star', cost: 240, minClears: 1, core: '#e0e7ff', rim: '#4f46e5', trail: '#fde047', desc: 'Arcade champion orb' },
];

export function getRegionSpec(id: string): RegionSpec {
  return REGIONS.find((r) => r.id === id) ?? REGIONS[0];
}

export function getBallSkinSpec(id: BallSkinId): BallSkinSpec {
  return BALL_SKINS.find((s) => s.id === id) ?? BALL_SKINS[0];
}

export function detectDefaultRegion(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Taipei')) return 'TW';
    if (tz.includes('Tokyo')) return 'JP';
    if (tz.includes('Seoul')) return 'KR';
    if (tz.includes('Hong_Kong')) return 'HK';
    if (tz.includes('Singapore')) return 'SG';
    if (tz.includes('London')) return 'GB';
    if (tz.includes('Paris')) return 'FR';
    if (tz.includes('Berlin')) return 'DE';
    if (tz.includes('Sydney') || tz.includes('Melbourne')) return 'AU';
    if (tz.includes('Toronto') || tz.includes('Vancouver')) return 'CA';
    if (tz.includes('Los_Angeles')) return 'US-CA';
    if (tz.includes('New_York') || tz.includes('Chicago')) return 'US-NY';
  } catch {
    return 'TW';
  }
  return 'US-CA';
}

export function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seedStr: string): () => number {
  let a = hashSeed(seedStr) || 0x9e3779b9;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailyDateKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDailyResetCountdown(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const nextUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0);
  const remSec = Math.max(0, Math.floor((nextUtc - nowMs) / 1000));
  const hh = String(Math.floor(remSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((remSec % 3600) / 60)).padStart(2, '0');
  const ss = String(remSec % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function getDailyClearRateLabel(dateKey: string): string {
  const rng = createSeededRng(`flipper-rate:${dateKey}`);
  const rate = 2.4 + rng() * 1.8;
  return `${rate.toFixed(1)}%`;
}

export function computeDailyLeaderboard(
  dateKey: string,
  playerRegionId: string,
  playerRegionClears: Record<string, number>,
  nowMs: number = Date.now(),
): DailyLeaderboardSnapshot {
  const d = new Date(nowMs);
  const dayProgress = Math.max(0.24, (d.getUTCHours() * 60 + d.getUTCMinutes()) / 1440);
  const rng = createSeededRng(`flipper-lb:${dateKey}`);

  const raw = REGIONS.map((region) => {
    const jitter = 0.72 + rng() * 0.56;
    const base = Math.round(480 * region.baseWeight * jitter * dayProgress);
    const bonus = Math.max(0, Math.floor(playerRegionClears[region.id] ?? 0));
    return { region, clears: Math.max(18, base + bonus) };
  });

  raw.sort((a, b) => b.clears - a.clears);
  for (let i = 1; i < raw.length; i++) {
    if (raw[i].clears >= raw[i - 1].clears) {
      raw[i].clears = Math.max(10, raw[i - 1].clears - 1);
    }
  }
  const topClears = Math.max(1, raw[0].clears);
  const totalClears = raw.reduce((acc, item) => acc + item.clears, 0);

  const entries: LeaderboardEntry[] = raw.map((item, idx) => ({
    region: item.region,
    clears: item.clears,
    rank: idx + 1,
    isPlayerRegion: item.region.id === playerRegionId,
    sharePct: Math.max(10, Math.round((item.clears / topClears) * 100)),
  }));

  const mine = entries.find((e) => e.isPlayerRegion) ?? entries[0];
  return {
    dateKey,
    clearRateLabel: getDailyClearRateLabel(dateKey),
    totalClears,
    playerRegionRank: mine.rank,
    entries,
  };
}

export function computePercentileBeat(clearPct: number): number {
  const clamped = Math.max(0, Math.min(100, clearPct));
  if (clamped >= 100) return 99;
  return Math.max(10, Math.min(98, Math.round(10 + Math.pow(clamped / 100, 0.55) * 88)));
}
