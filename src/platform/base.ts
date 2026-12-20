import { detectDefaultRegion, getDailyDateKey } from '../game/leaderboard';
import type { BallSkinId } from '../game/types';

export type PlatformTarget = 'local' | 'crazygames' | 'playgama' | 'ytplayables';
export type RewardPlacement = 'revive' | 'multiball_boost' | 'fireball_boost' | 'shield_boost' | 'double_coins';

export interface FlipperSavePayload {
  version: number;
  coins: number;
  currentLevel: number;
  clearedLevels: number;
  bestScore: number;
  totalBlocksBroken: number;
  runsPlayed: number;
  regionId: string;
  activeBallSkin: BallSkinId;
  unlockedBallSkins: BallSkinId[];
  dailyDateKey: string;
  dailyAttempts: number;
  dailyClears: number;
  regionClears: Record<string, number>;
  bgmMuted: boolean;
}

export interface LifecycleHandlers {
  onPause: () => void;
  onResume: () => void;
  onAudioChange: (enabled: boolean) => void;
}

export interface PlatformAdapter {
  readonly name: PlatformTarget;
  init(): Promise<void>;
  firstFrameReady(): void;
  gameReady(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  showInterstitial(): Promise<void>;
  showRewarded(placement: RewardPlacement): Promise<boolean>;
  loadSave(): Promise<FlipperSavePayload | null>;
  saveData(payload: FlipperSavePayload): Promise<void>;
  setLifecycleHandlers(handlers: LifecycleHandlers): void;
  dispose(): void;
}

export const SAVE_STORAGE_KEY = 'flipper_pop_v1';
export const INTERSTITIAL_COOLDOWN_MS = 60_000;
export const MAX_SAVE_BYTES = 500 * 1024;
const VALID_SKINS: BallSkinId[] = ['chrome', 'sakura', 'solar', 'emerald', 'royal'];

export interface AdapterOptions {
  win?: Record<string, any>;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  now?: () => number;
  onMockAd?: (kind: 'interstitial' | 'rewarded', placement?: RewardPlacement) => Promise<boolean>;
  doc?: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'> | null;
}

export function logSdkWarning(scope: string, err: unknown): void {
  if (typeof console !== 'undefined' && typeof console.debug === 'function') {
    console.debug(`[FlipperPlatform:${scope}]`, err);
  }
}

export function defaultSavePayload(): FlipperSavePayload {
  return {
    version: 1,
    coins: 0,
    currentLevel: 1,
    clearedLevels: 0,
    bestScore: 0,
    totalBlocksBroken: 0,
    runsPlayed: 0,
    regionId: detectDefaultRegion(),
    activeBallSkin: 'chrome',
    unlockedBallSkins: ['chrome'],
    dailyDateKey: getDailyDateKey(),
    dailyAttempts: 0,
    dailyClears: 0,
    regionClears: {},
    bgmMuted: false,
  };
}

function sanitizeRegionClears(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = Math.max(0, Math.floor(Number(v ?? 0)) || 0);
    if (n > 0 && k.length <= 8) out[k] = n;
  }
  return out;
}

export function parseSavePayload(raw: string | null | undefined): FlipperSavePayload | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<FlipperSavePayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    const rawSkins: BallSkinId[] = Array.isArray(parsed.unlockedBallSkins)
      ? parsed.unlockedBallSkins.filter((s): s is BallSkinId => VALID_SKINS.includes(s as BallSkinId))
      : ['chrome'];
    if (!rawSkins.includes('chrome')) rawSkins.unshift('chrome');
    const activeBallSkin = VALID_SKINS.includes(parsed.activeBallSkin as BallSkinId) && rawSkins.includes(parsed.activeBallSkin as BallSkinId)
      ? (parsed.activeBallSkin as BallSkinId)
      : 'chrome';
    const todayKey = getDailyDateKey();
    const sameDay = parsed.dailyDateKey === todayKey;
    return {
      version: 1,
      coins: Math.max(0, Math.floor(Number(parsed.coins ?? 0)) || 0),
      currentLevel: Math.max(1, Math.floor(Number(parsed.currentLevel ?? 1)) || 1),
      clearedLevels: Math.max(0, Math.floor(Number(parsed.clearedLevels ?? 0)) || 0),
      bestScore: Math.max(0, Math.floor(Number(parsed.bestScore ?? 0)) || 0),
      totalBlocksBroken: Math.max(0, Math.floor(Number(parsed.totalBlocksBroken ?? 0)) || 0),
      runsPlayed: Math.max(0, Math.floor(Number(parsed.runsPlayed ?? 0)) || 0),
      regionId: typeof parsed.regionId === 'string' && parsed.regionId.length <= 8 ? parsed.regionId : detectDefaultRegion(),
      activeBallSkin,
      unlockedBallSkins: Array.from(new Set(rawSkins)).slice(0, 10),
      dailyDateKey: todayKey,
      dailyAttempts: sameDay ? Math.max(0, Math.floor(Number(parsed.dailyAttempts ?? 0)) || 0) : 0,
      dailyClears: sameDay ? Math.max(0, Math.floor(Number(parsed.dailyClears ?? 0)) || 0) : 0,
      regionClears: sameDay ? sanitizeRegionClears(parsed.regionClears) : {},
      bgmMuted: Boolean(parsed.bgmMuted),
    };
  } catch (err) {
    logSdkWarning('parseSave', err);
    return null;
  }
}

function mergeSaves(cloud: FlipperSavePayload | null, local: FlipperSavePayload | null): FlipperSavePayload | null {
  if (!cloud && !local) return null;
  if (cloud && !local) return cloud;
  if (!cloud && local) return local;
  const mergedClears: Record<string, number> = { ...cloud!.regionClears };
  for (const [k, v] of Object.entries(local!.regionClears)) {
    mergedClears[k] = Math.max(mergedClears[k] ?? 0, v);
  }
  const unlockedBallSkins = Array.from(new Set([...cloud!.unlockedBallSkins, ...local!.unlockedBallSkins]));
  return {
    version: 1,
    coins: Math.max(cloud!.coins, local!.coins),
    currentLevel: Math.max(cloud!.currentLevel, local!.currentLevel),
    clearedLevels: Math.max(cloud!.clearedLevels, local!.clearedLevels),
    bestScore: Math.max(cloud!.bestScore, local!.bestScore),
    totalBlocksBroken: Math.max(cloud!.totalBlocksBroken, local!.totalBlocksBroken),
    runsPlayed: Math.max(cloud!.runsPlayed, local!.runsPlayed),
    regionId: local!.regionId || cloud!.regionId || detectDefaultRegion(),
    activeBallSkin: unlockedBallSkins.includes(local!.activeBallSkin) ? local!.activeBallSkin : cloud!.activeBallSkin || 'chrome',
    unlockedBallSkins,
    dailyDateKey: getDailyDateKey(),
    dailyAttempts: Math.max(cloud!.dailyAttempts, local!.dailyAttempts),
    dailyClears: Math.max(cloud!.dailyClears, local!.dailyClears),
    regionClears: mergedClears,
    bgmMuted: local!.bgmMuted ?? cloud!.bgmMuted ?? false,
  };
}

export abstract class BasePlatformAdapter implements PlatformAdapter {
  abstract readonly name: PlatformTarget;
  protected win: Record<string, any> | undefined;
  protected storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  protected now: () => number;
  protected handlers: LifecycleHandlers = { onPause: () => {}, onResume: () => {}, onAudioChange: () => {} };
  protected hasLoadedData = false;
  protected lastInterstitialAt = -Infinity;
  protected audioAllowedBySystem = true;
  private visibilityCleanup: (() => void) | null = null;
  private doc: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'> | null;

  constructor(options: AdapterOptions = {}) {
    this.win = options.win ?? (typeof window !== 'undefined' ? (window as unknown as Record<string, any>) : undefined);
    this.storage = options.storage !== undefined ? options.storage : this.resolveLocalStorage();
    this.now = options.now ?? (() => Date.now());
    this.doc = options.doc !== undefined ? options.doc : (typeof document !== 'undefined' ? document : null);
    this.bindVisibility();
  }

  private resolveLocalStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
  }

  private bindVisibility(): void {
    if (!this.doc) return;
    const onVis = () => { if (this.doc?.hidden) this.handlers.onPause(); else this.handlers.onResume(); };
    this.doc.addEventListener('visibilitychange', onVis);
    this.visibilityCleanup = () => this.doc?.removeEventListener('visibilitychange', onVis);
  }

  async init(): Promise<void> {}
  firstFrameReady(): void {}
  gameReady(): void {}
  gameplayStart(): void {}
  gameplayStop(): void {}
  setLifecycleHandlers(handlers: LifecycleHandlers): void { this.handlers = handlers; }
  dispose(): void { this.visibilityCleanup?.(); this.visibilityCleanup = null; }

  async showInterstitial(): Promise<void> {
    const t = this.now();
    if (t - this.lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS) return;
    this.lastInterstitialAt = t;
    this.handlers.onPause();
    this.handlers.onAudioChange(false);
    try { await this.requestInterstitialInternal(); } catch (err) { logSdkWarning('int', err); }
    finally { this.handlers.onAudioChange(this.audioAllowedBySystem); this.handlers.onResume(); }
  }

  async showRewarded(placement: RewardPlacement): Promise<boolean> {
    this.handlers.onPause();
    this.handlers.onAudioChange(false);
    try { return await this.requestRewardedInternal(placement); } catch (err) { logSdkWarning('rew', err); return false; }
    finally { this.handlers.onAudioChange(this.audioAllowedBySystem); this.handlers.onResume(); }
  }

  async loadSave(): Promise<FlipperSavePayload | null> {
    let cloud: FlipperSavePayload | null = null;
    try { cloud = await this.loadCloudSaveInternal(); } catch (err) { logSdkWarning('cloudLoad', err); }
    let local: FlipperSavePayload | null = null;
    try { local = parseSavePayload(this.storage?.getItem(SAVE_STORAGE_KEY)); } catch (err) { logSdkWarning('localLoad', err); }
    this.hasLoadedData = true;
    return mergeSaves(cloud, local);
  }

  async saveData(payload: FlipperSavePayload): Promise<void> {
    if (!this.hasLoadedData) return;
    const json = JSON.stringify(payload);
    if (json.length > MAX_SAVE_BYTES) return;
    try { this.storage?.setItem(SAVE_STORAGE_KEY, json); } catch (err) { logSdkWarning('localSave', err); }
    try { await this.saveCloudDataInternal(json); } catch (err) { logSdkWarning('cloudSave', err); }
  }

  protected abstract requestInterstitialInternal(): Promise<void>;
  protected abstract requestRewardedInternal(placement: RewardPlacement): Promise<boolean>;
  protected abstract loadCloudSaveInternal(): Promise<FlipperSavePayload | null>;
  protected abstract saveCloudDataInternal(json: string): Promise<void>;
}

export class LocalMockAdapter extends BasePlatformAdapter {
  readonly name: PlatformTarget = 'local';
  private onMockAd?: AdapterOptions['onMockAd'];
  constructor(options: AdapterOptions = {}) {
    super(options);
    this.onMockAd = options.onMockAd;
  }
  protected async requestInterstitialInternal(): Promise<void> {
    if (this.onMockAd) await this.onMockAd('interstitial');
  }
  protected async requestRewardedInternal(placement: RewardPlacement): Promise<boolean> {
    return this.onMockAd ? this.onMockAd('rewarded', placement) : true;
  }
  protected async loadCloudSaveInternal(): Promise<FlipperSavePayload | null> { return null; }
  protected async saveCloudDataInternal(_json: string): Promise<void> {}
}
