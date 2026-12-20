import { describe, expect, it, vi } from 'vitest';
import { defaultSavePayload, INTERSTITIAL_COOLDOWN_MS, PlaygamaAdapter, YouTubePlayablesAdapter } from '../src/platform/adapter';

function memStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
}

describe('Flipper Pop Platform Adapters', () => {
  it('Playgama Bridge v2 respects lifecycle hooks and 60s interstitial cooldown', async () => {
    const sendMessage = vi.fn();
    let now = 5_000;
    const bridge = {
      initialize: vi.fn(async () => {}),
      platform: { sendMessage, on: vi.fn() },
      game: { on: vi.fn() },
      advertisement: { showInterstitial: vi.fn(async () => {}), showRewarded: vi.fn(async () => true) },
      storage: { get: vi.fn(async () => [null]), set: vi.fn(async () => {}) },
    };
    const adapter = new PlaygamaAdapter({ win: { bridge }, storage: memStorage(), now: () => now, doc: null });
    await adapter.init();
    adapter.gameReady();
    adapter.gameplayStart();
    expect(sendMessage).toHaveBeenCalledWith('game_ready');
    expect(sendMessage).toHaveBeenCalledWith('gameplay_started');
    expect(await adapter.showRewarded('multiball_boost')).toBe(true);
    await adapter.showInterstitial();
    now += 10_000;
    await adapter.showInterstitial();
    expect(bridge.advertisement.showInterstitial).toHaveBeenCalledTimes(1);
    now += INTERSTITIAL_COOLDOWN_MS;
    await adapter.showInterstitial();
    expect(bridge.advertisement.showInterstitial).toHaveBeenCalledTimes(2);
  });

  it('YouTube Playables enforces loadData before saveData', async () => {
    const saved: string[] = [];
    const ytgame = {
      game: {
        loadData: vi.fn(async () => JSON.stringify({ ...defaultSavePayload(), currentLevel: 4, coins: 180 })),
        saveData: vi.fn(async (s: string) => { saved.push(s); }),
      },
      system: { isAudioEnabled: () => true },
    };
    const adapter = new YouTubePlayablesAdapter({ win: { ytgame }, storage: memStorage(), doc: null });
    await adapter.init();
    await adapter.saveData(defaultSavePayload());
    expect(saved).toHaveLength(0);
    const loaded = await adapter.loadSave();
    expect(loaded?.currentLevel).toBe(4);
    expect(loaded?.coins).toBe(180);
    await adapter.saveData(loaded!);
    expect(saved).toHaveLength(1);
  });
});
