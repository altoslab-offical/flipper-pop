import {
  type AdapterOptions,
  BasePlatformAdapter,
  type FlipperSavePayload,
  LocalMockAdapter,
  logSdkWarning,
  parseSavePayload,
  type PlatformAdapter,
  type PlatformTarget,
  type RewardPlacement,
  SAVE_STORAGE_KEY,
} from './base';

export class CrazyGamesAdapter extends BasePlatformAdapter {
  readonly name: PlatformTarget = 'crazygames';
  private initialized = false;
  private get sdk() { return this.win?.CrazyGames?.SDK; }

  async init(): Promise<void> {
    if (!this.sdk?.init) return;
    try { await this.sdk.init(); this.initialized = true; } catch (err) { logSdkWarning('cgInit', err); }
  }
  gameplayStart(): void {
    try { if (this.initialized) this.sdk?.game?.gameplayStart?.(); } catch (err) { logSdkWarning('cgStart', err); }
  }
  gameplayStop(): void {
    try { if (this.initialized) this.sdk?.game?.gameplayStop?.(); } catch (err) { logSdkWarning('cgStop', err); }
  }
  protected requestInterstitialInternal(): Promise<void> {
    const req = this.sdk?.ad?.requestAd;
    if (!this.initialized || !req) return Promise.resolve();
    return new Promise((resolve) => {
      try { req.call(this.sdk.ad, 'midgame', { adStarted: () => {}, adFinished: resolve, adError: resolve }); }
      catch (err) { logSdkWarning('cgMid', err); resolve(); }
    });
  }
  protected requestRewardedInternal(_placement: RewardPlacement): Promise<boolean> {
    const req = this.sdk?.ad?.requestAd;
    if (!this.initialized || !req) return Promise.resolve(false);
    return new Promise((resolve) => {
      try {
        req.call(this.sdk.ad, 'rewarded', { adStarted: () => {}, adFinished: () => resolve(true), adError: () => resolve(false) });
      } catch (err) { logSdkWarning('cgRew', err); resolve(false); }
    });
  }
  protected async loadCloudSaveInternal(): Promise<FlipperSavePayload | null> {
    if (!this.initialized || !this.sdk?.data?.getItem) return null;
    return parseSavePayload(await this.sdk.data.getItem(SAVE_STORAGE_KEY));
  }
  protected async saveCloudDataInternal(json: string): Promise<void> {
    if (this.initialized && this.sdk?.data?.setItem) await this.sdk.data.setItem(SAVE_STORAGE_KEY, json);
  }
}

export class PlaygamaAdapter extends BasePlatformAdapter {
  readonly name: PlatformTarget = 'playgama';
  private initialized = false;
  private readySent = false;
  private get bridge() { return this.win?.bridge; }

  async init(): Promise<void> {
    if (!this.bridge?.initialize) return;
    try {
      await this.bridge.initialize();
      this.initialized = true;
      this.bindBridgeEvents();
    } catch (err) { logSdkWarning('pgInit', err); }
  }
  private bindBridgeEvents(): void {
    try {
      this.bridge?.game?.on?.('visibility_state_changed', (s: string) => {
        if (s === 'hidden') this.handlers.onPause(); else this.handlers.onResume();
      });
      this.bridge?.platform?.on?.('audio_state_changed', (enabled: boolean) => {
        this.audioAllowedBySystem = Boolean(enabled);
        this.handlers.onAudioChange(this.audioAllowedBySystem);
      });
      this.bridge?.platform?.on?.('pause_state_changed', (paused: boolean) => {
        if (paused) this.handlers.onPause(); else this.handlers.onResume();
      });
    } catch (err) { logSdkWarning('pgEvents', err); }
  }
  gameReady(): void {
    if (this.readySent || !this.initialized) return;
    this.readySent = true;
    try { this.bridge?.platform?.sendMessage?.('game_ready'); } catch (err) { logSdkWarning('pgReady', err); }
  }
  gameplayStart(): void {
    try { if (this.initialized) this.bridge?.platform?.sendMessage?.('gameplay_started'); } catch (err) { logSdkWarning('pgStart', err); }
  }
  gameplayStop(): void {
    try { if (this.initialized) this.bridge?.platform?.sendMessage?.('gameplay_stopped'); } catch (err) { logSdkWarning('pgStop', err); }
  }
  private attachAdListener(adv: Record<string, any>, ev: string, fn: (st: string) => void, cleanup: Array<() => void>): void {
    if (typeof adv.on !== 'function') return;
    try {
      adv.on(ev, fn);
      cleanup.push(() => { try { adv.off?.(ev, fn); } catch (err) { logSdkWarning('pgOff', err); } });
    } catch (err) { logSdkWarning('pgOn', err); }
  }
  protected requestInterstitialInternal(): Promise<void> {
    const adv = this.bridge?.advertisement;
    if (!this.initialized || !adv?.showInterstitial) return Promise.resolve();
    return new Promise((resolve) => {
      let settled = false;
      const cleanup: Array<() => void> = [];
      const done = () => { if (settled) return; settled = true; while (cleanup.length) cleanup.pop()?.(); resolve(); };
      this.attachAdListener(adv, 'interstitial_state_changed', (st) => { if (st === 'closed' || st === 'failed') done(); }, cleanup);
      const timer = setTimeout(done, 15_000);
      cleanup.push(() => clearTimeout(timer));
      try {
        const res = adv.showInterstitial();
        if (res && typeof res.then === 'function') res.then(done).catch(() => done());
        else if (typeof adv.on !== 'function') done();
      } catch (err) { logSdkWarning('pgInt', err); done(); }
    });
  }
  protected requestRewardedInternal(_placement: RewardPlacement): Promise<boolean> {
    const adv = this.bridge?.advertisement;
    if (!this.initialized || !adv?.showRewarded) return Promise.resolve(false);
    return new Promise((resolve) => {
      let earned = false;
      let settled = false;
      const cleanup: Array<() => void> = [];
      const done = (v: boolean) => { if (settled) return; settled = true; while (cleanup.length) cleanup.pop()?.(); resolve(v); };
      this.attachAdListener(adv, 'rewarded_state_changed', (st) => {
        if (st === 'rewarded') earned = true;
        else if (st === 'closed' || st === 'failed') done(st === 'closed' ? earned : false);
      }, cleanup);
      const timer = setTimeout(() => done(earned), 60_000);
      cleanup.push(() => clearTimeout(timer));
      try {
        const res = adv.showRewarded({ onRewarded: () => { earned = true; }, onClose: (r?: boolean) => done(Boolean(r ?? earned)), onError: () => done(false) });
        if (res && typeof res.then === 'function') res.then((v: unknown) => { if (typeof v === 'boolean') done(v || earned); }).catch(() => done(false));
      } catch (err) { logSdkWarning('pgRew', err); done(false); }
    });
  }
  protected async loadCloudSaveInternal(): Promise<FlipperSavePayload | null> {
    if (!this.initialized || !this.bridge?.storage?.get) return null;
    const data = await this.bridge.storage.get([SAVE_STORAGE_KEY]);
    const raw = Array.isArray(data) ? data[0] : data;
    return parseSavePayload(typeof raw === 'string' ? raw : raw ? JSON.stringify(raw) : null);
  }
  protected async saveCloudDataInternal(json: string): Promise<void> {
    if (this.initialized && this.bridge?.storage?.set) await this.bridge.storage.set([SAVE_STORAGE_KEY], [json]);
  }
}

export class YouTubePlayablesAdapter extends BasePlatformAdapter {
  readonly name: PlatformTarget = 'ytplayables';
  private firstFrameSent = false;
  private readySent = false;
  private get yt() { return this.win?.ytgame; }

  async init(): Promise<void> {
    const sys = this.yt?.system;
    if (!sys) return;
    try {
      sys.onPause?.(() => this.handlers.onPause());
      sys.onResume?.(() => { this.handlers.onAudioChange(this.audioAllowedBySystem); this.handlers.onResume(); });
      sys.onAudioEnabledChange?.((e: boolean) => { this.audioAllowedBySystem = Boolean(e); this.handlers.onAudioChange(this.audioAllowedBySystem); });
      if (typeof sys.isAudioEnabled === 'function') {
        this.audioAllowedBySystem = Boolean(sys.isAudioEnabled());
        this.handlers.onAudioChange(this.audioAllowedBySystem);
      }
    } catch (err) { logSdkWarning('ytInit', err); }
  }
  firstFrameReady(): void {
    if (this.firstFrameSent) return;
    this.firstFrameSent = true;
    try { this.yt?.game?.firstFrameReady?.(); } catch (err) { logSdkWarning('ytFF', err); }
  }
  gameReady(): void {
    if (this.readySent) return;
    this.readySent = true;
    try { this.yt?.game?.gameReady?.(); } catch (err) { logSdkWarning('ytGR', err); }
  }
  protected async requestInterstitialInternal(): Promise<void> {
    if (typeof this.yt?.ads?.requestInterstitialAd === 'function') await this.yt.ads.requestInterstitialAd();
  }
  protected async requestRewardedInternal(placement: RewardPlacement): Promise<boolean> {
    const fn = this.yt?.ads?.requestRewardedAd;
    if (typeof fn !== 'function') return false;
    try {
      const res = await fn.call(this.yt.ads, placement);
      if (typeof res === 'boolean') return res;
      if (res && typeof res === 'object' && 'rewarded' in res) return Boolean((res as { rewarded?: unknown }).rewarded);
      return true;
    } catch (err) { logSdkWarning('ytRew', err); return false; }
  }
  protected async loadCloudSaveInternal(): Promise<FlipperSavePayload | null> {
    if (typeof this.yt?.game?.loadData !== 'function') return null;
    return parseSavePayload(await this.yt.game.loadData());
  }
  protected async saveCloudDataInternal(json: string): Promise<void> {
    if (typeof this.yt?.game?.saveData === 'function') await this.yt.game.saveData(json);
  }
}

export function createPlatformAdapter(target?: PlatformTarget, options: AdapterOptions = {}): PlatformAdapter {
  const envTarget = target ?? ((typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_PLATFORM) || 'local');
  const win = options.win ?? (typeof window !== 'undefined' ? (window as unknown as Record<string, any>) : undefined);
  if (envTarget === 'crazygames' && win?.CrazyGames?.SDK) return new CrazyGamesAdapter(options);
  if (envTarget === 'playgama' && win?.bridge) return new PlaygamaAdapter(options);
  if (envTarget === 'ytplayables' && win?.ytgame) return new YouTubePlayablesAdapter(options);
  return new LocalMockAdapter(options);
}
