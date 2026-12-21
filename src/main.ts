import './ui/styles.css';
import { PinballAudio } from './game/audio';
import { formatDailyResetCountdown, getDailyDateKey } from './game/leaderboard';
import {
  applyFireball,
  applyMultiball,
  applyReviveRescue,
  applyShield,
  createFlipperState,
  declineRevive,
  doubleEarnedCoins,
  getMissionRank,
  launchBall,
  stepPhysics,
} from './game/physics';
import type { BallSkinId, BoostKind, FlipperInput, FlipperState } from './game/types';
import { createPlatformAdapter, defaultSavePayload, type FlipperSavePayload, type RewardPlacement } from './platform/adapter';
import { type CameraPreset, PinballRenderer } from './render/pinballRenderer';
import { queryHudElements, renderBallSkinsList, renderFullLeaderboard, syncHud, syncLeaderboardWidgets } from './ui/hud';
import { populateClearOverlay, populateReviveOverlay, populateSummaryOverlay, runMockAdOverlay, showOverlayCard } from './ui/overlays';

const el = queryHudElements();
const ALL_CARDS = [el.cardRevive, el.cardLevelClear, el.cardSummary, el.cardLeaderboard, el.cardSkins, el.cardMockAd];
const REVIVE_DURATION_MS = 6000;

let saveData: FlipperSavePayload = defaultSavePayload();
let state: FlipperState = createFlipperState('attract', saveData.currentLevel, { ballSkin: saveData.activeBallSkin, dailySeed: getDailyDateKey() });
const audio = new PinballAudio();
const renderer = new PinballRenderer(el.canvas);
const input: FlipperInput = { leftHeld: false, rightHeld: false };

let leaderboardOpen = false;
let skinsOpen = false;
let clearCommitted = false;
let summaryCommitted = false;
let adLock = false;
let reviveCountdownMs = 0;
let reviveHovered = false;
let lastClockTick = 0;
let recordMode = false;

const platform = createPlatformAdapter(undefined, {
  onMockAd: (_kind, placement) => runMockAdOverlay(el, ALL_CARDS, placement, refreshOverlays),
});

function showCard(card: HTMLElement | null): void { showOverlayCard(el, ALL_CARDS, card); }

function commitLevelClear(): void {
  if (clearCommitted) return;
  clearCommitted = true;
  saveData.coins += state.coinsEarned;
  saveData.clearedLevels = Math.max(saveData.clearedLevels, state.level);
  saveData.currentLevel = Math.max(saveData.currentLevel, state.level + 1);
  saveData.bestScore = Math.max(saveData.bestScore, state.score);
  saveData.totalBlocksBroken += state.brokenBlocks;
  saveData.runsPlayed += 1;
  saveData.dailyClears += 1;
  saveData.regionClears[saveData.regionId] = (saveData.regionClears[saveData.regionId] ?? 0) + 1;
  void platform.saveData(saveData);
  platform.gameplayStop();
  syncLeaderboardWidgets(el, saveData, getDailyDateKey());
}

function commitSummary(): void {
  if (summaryCommitted) return;
  summaryCommitted = true;
  saveData.coins += state.coinsEarned;
  saveData.bestScore = Math.max(saveData.bestScore, state.score);
  saveData.totalBlocksBroken += state.brokenBlocks;
  saveData.runsPlayed += 1;
  void platform.saveData(saveData);
  platform.gameplayStop();
  if (saveData.runsPlayed >= 1) void platform.showInterstitial();
}

function refreshOverlays(): void {
  const dateKey = getDailyDateKey();
  if (leaderboardOpen) { renderFullLeaderboard(el, saveData, dateKey); showCard(el.cardLeaderboard); return; }
  if (skinsOpen) { renderBallSkinsList(el, saveData, handlePickSkin); showCard(el.cardSkins); return; }
  if (state.mode === 'revive_offer') { populateReviveOverlay(el, state); reviveCountdownMs = REVIVE_DURATION_MS; showCard(el.cardRevive); return; }
  if (state.mode === 'level_clear') { commitLevelClear(); populateClearOverlay(el, state, saveData, dateKey, adLock); showCard(el.cardLevelClear); return; }
  if (state.mode === 'summary') { commitSummary(); populateSummaryOverlay(el, state, saveData, adLock); showCard(el.cardSummary); return; }
  showCard(null);
}

function handlePickSkin(skinId: BallSkinId, owned: boolean, cost: number): void {
  audio.unlock();
  if (!owned) {
    if (saveData.coins < cost) return;
    saveData.coins -= cost;
    saveData.unlockedBallSkins.push(skinId);
  }
  saveData.activeBallSkin = skinId;
  state.ballSkin = skinId;
  void platform.saveData(saveData);
  renderBallSkinsList(el, saveData, handlePickSkin);
}

function startLevel(levelNum: number): void {
  audio.unlock();
  clearCommitted = false;
  summaryCommitted = false;
  leaderboardOpen = false;
  skinsOpen = false;
  input.leftHeld = false;
  input.rightHeld = false;
  const dateKey = getDailyDateKey();
  saveData.dailyAttempts += 1;
  state = createFlipperState('playing', levelNum, { ballSkin: saveData.activeBallSkin, dailySeed: dateKey, attemptNumber: saveData.dailyAttempts });
  void platform.saveData(saveData);
  refreshOverlays();
  syncHud(el, state, saveData, audio.isUserMuted(), adLock);
  platform.gameplayStart();
}

async function triggerBooster(kind: BoostKind): Promise<void> {
  if (adLock || state.mode !== 'playing') return;
  audio.unlock();
  const freeKey = kind === 'multiball' ? 'freeMultiball' : kind === 'fireball' ? 'freeFireball' : 'freeShield';
  const apply = () => {
    if (kind === 'multiball') applyMultiball(state);
    else if (kind === 'fireball') applyFireball(state);
    else applyShield(state);
  };
  if (state[freeKey] > 0) {
    state[freeKey] -= 1;
    apply();
    syncHud(el, state, saveData, audio.isUserMuted(), adLock);
    return;
  }
  adLock = true;
  syncHud(el, state, saveData, audio.isUserMuted(), adLock);
  const placement: RewardPlacement = kind === 'multiball' ? 'multiball_boost' : kind === 'fireball' ? 'fireball_boost' : 'shield_boost';
  if (await platform.showRewarded(placement)) apply();
  adLock = false;
  syncHud(el, state, saveData, audio.isUserMuted(), adLock);
}

async function handleDoubleCoins(): Promise<void> {
  if (adLock || state.coinsDoubled || state.coinsEarned <= 0) return;
  audio.unlock();
  adLock = true;
  const before = state.coinsEarned;
  if (await platform.showRewarded('double_coins')) {
    doubleEarnedCoins(state);
    saveData.coins += state.coinsEarned - before;
    void platform.saveData(saveData);
  }
  adLock = false;
  refreshOverlays();
}

function bindControls(): void {
  const activeSide = new Map<number, 'left' | 'right'>();
  const syncHeld = () => {
    const vals = Array.from(activeSide.values());
    input.leftHeld = vals.includes('left');
    input.rightHeld = vals.includes('right');
  };
  el.canvas.addEventListener('pointerdown', (ev) => {
    if (state.mode === 'attract' && !leaderboardOpen && !skinsOpen && !adLock) {
      audio.unlock();
      startLevel(saveData.currentLevel);
      launchBall(state);
      return;
    }
    if (state.mode !== 'playing' || state.paused || leaderboardOpen || skinsOpen || adLock) return;
    audio.unlock();
    if (state.awaitingLaunch) { launchBall(state); return; }
    const side: 'left' | 'right' = ev.clientX < window.innerWidth / 2 ? 'left' : 'right';
    activeSide.set(ev.pointerId, side);
    syncHeld();
  });
  const endPtr = (ev: PointerEvent) => { activeSide.delete(ev.pointerId); syncHeld(); };
  window.addEventListener('pointerup', endPtr);
  window.addEventListener('pointercancel', endPtr);

  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'a' || ev.key === 'A' || ev.key === 'ArrowLeft') input.leftHeld = true;
    else if (ev.key === 'd' || ev.key === 'D' || ev.key === 'ArrowRight') input.rightHeld = true;
    else if (ev.key === '1') void triggerBooster('multiball');
    else if (ev.key === '2') void triggerBooster('fireball');
    else if (ev.key === '3') void triggerBooster('shield');
    else if (ev.key === ' ' || ev.key === 'Enter') {
      if (state.mode === 'attract' && !leaderboardOpen && !skinsOpen) { ev.preventDefault(); startLevel(saveData.currentLevel); }
      else if (state.mode === 'playing' && state.awaitingLaunch) { ev.preventDefault(); launchBall(state); }
    }
  });
  window.addEventListener('keyup', (ev) => {
    if (ev.key === 'a' || ev.key === 'A' || ev.key === 'ArrowLeft') input.leftHeld = false;
    else if (ev.key === 'd' || ev.key === 'D' || ev.key === 'ArrowRight') input.rightHeld = false;
  });
}

function bindButtons(): void {
  const openLb = () => { audio.unlock(); skinsOpen = false; leaderboardOpen = true; refreshOverlays(); };
  const closeLb = () => { leaderboardOpen = false; refreshOverlays(); };
  const openSkins = () => { audio.unlock(); leaderboardOpen = false; skinsOpen = true; refreshOverlays(); };
  const closeSkins = () => { skinsOpen = false; refreshOverlays(); };

  el.btnPlay.addEventListener('click', () => startLevel(saveData.currentLevel));
  el.btnMultiball.addEventListener('click', () => void triggerBooster('multiball'));
  el.btnFireball.addEventListener('click', () => void triggerBooster('fireball'));
  el.btnShield.addEventListener('click', () => void triggerBooster('shield'));
  el.btnNextLevel.addEventListener('click', async () => {
    if (adLock) return;
    const nextLvl = state.level + 1;
    adLock = true;
    await platform.showInterstitial();
    adLock = false;
    startLevel(nextLvl);
  });
  el.btnRetry.addEventListener('click', async () => {
    if (adLock) return;
    const curLvl = state.level;
    adLock = true;
    await platform.showInterstitial();
    adLock = false;
    startLevel(curLvl);
  });
  el.btnClearDouble.addEventListener('click', () => void handleDoubleCoins());
  el.btnSumDouble.addEventListener('click', () => void handleDoubleCoins());
  el.btnReviveAd.addEventListener('click', async () => {
    if (adLock) return;
    audio.unlock();
    adLock = true;
    const ok = await platform.showRewarded('revive');
    if (ok) applyReviveRescue(state); else declineRevive(state);
    adLock = false;
    refreshOverlays();
    syncHud(el, state, saveData, audio.isUserMuted(), adLock);
  });
  el.btnReviveSkip.addEventListener('click', () => { declineRevive(state); refreshOverlays(); });
  el.cardRevive.addEventListener('pointerenter', () => { reviveHovered = true; });
  el.cardRevive.addEventListener('pointerleave', () => { reviveHovered = false; });
  el.btnLeaderboard.addEventListener('click', openLb);
  el.btnAttractRanks.addEventListener('click', openLb);
  el.btnAttractRegion.addEventListener('click', openLb);
  el.btnSumRanks.addEventListener('click', openLb);
  el.btnLbClose.addEventListener('click', closeLb);
  el.btnLbX.addEventListener('click', closeLb);
  el.selectRegion.addEventListener('change', () => {
    saveData.regionId = el.selectRegion.value;
    void platform.saveData(saveData);
    syncLeaderboardWidgets(el, saveData, getDailyDateKey());
    renderFullLeaderboard(el, saveData, getDailyDateKey());
  });
  el.btnSkins.addEventListener('click', openSkins);
  el.btnSkinsClose.addEventListener('click', closeSkins);
  el.btnSkinsX.addEventListener('click', closeSkins);
  el.btnMute.addEventListener('click', () => {
    audio.unlock();
    const muted = !audio.isUserMuted();
    audio.setUserMuted(muted);
    saveData.bgmMuted = muted;
    void platform.saveData(saveData);
    syncHud(el, state, saveData, muted, adLock);
  });
}

let lastTs = 0;
function loop(ts: number): void {
  if (recordMode) return;
  const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
  lastTs = ts;
  if (ts - lastClockTick >= 1000) {
    lastClockTick = ts;
    syncLeaderboardWidgets(el, saveData, getDailyDateKey());
    if (leaderboardOpen) el.lbResetClock.textContent = formatDailyResetCountdown();
  }
  const prevMode = state.mode;
  if (!leaderboardOpen && !skinsOpen && !adLock) stepPhysics(state, dt, input, ts / 1000);
  if (state.events.length > 0) {
    const batch = state.events.splice(0, state.events.length);
    audio.processEvents(batch);
    for (const ev of batch) {
      if (ev.kind === 'block_hit' && ev.broken) {
        const lbl = ev.combo > 1 && ev.combo % 3 === 0 ? `+${10 * Math.min(6, ev.combo)} x${ev.combo}` : undefined;
        renderer.emitBlockBurst(ev.x, ev.y, ev.color, lbl);
      } else if (ev.kind === 'bumper_hit' || ev.kind === 'helper_hit') {
        renderer.emitSpark(ev.x, ev.y);
      }
    }
    syncHud(el, state, saveData, audio.isUserMuted(), adLock);
  }
  if (prevMode !== state.mode) refreshOverlays();
  if (state.mode === 'revive_offer' && !adLock && !reviveHovered && !leaderboardOpen && !skinsOpen) {
    reviveCountdownMs = Math.max(0, reviveCountdownMs - dt * 1000);
    el.reviveTimerFill.style.width = `${(reviveCountdownMs / REVIVE_DURATION_MS) * 100}%`;
    el.reviveTimerSec.textContent = `${Math.ceil(reviveCountdownMs / 1000)}s`;
    if (reviveCountdownMs <= 0) { declineRevive(state); refreshOverlays(); }
  }
  renderer.render(state, dt, ts / 1000);
  window.requestAnimationFrame(loop);
}

async function boot(): Promise<void> {
  bindControls();
  bindButtons();
  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());
  platform.setLifecycleHandlers({
    onPause: () => { state.paused = true; audio.setPaused(true); },
    onResume: () => { state.paused = false; audio.setPaused(false); },
    onAudioChange: (enabled) => audio.setSystemAudioEnabled(enabled),
  });
  await platform.init();
  const loaded = await platform.loadSave();
  if (loaded) {
    saveData = loaded;
    audio.setUserMuted(saveData.bgmMuted);
    state = createFlipperState('attract', saveData.currentLevel, { ballSkin: saveData.activeBallSkin, dailySeed: getDailyDateKey() });
  }
  syncLeaderboardWidgets(el, saveData, getDailyDateKey());
  syncHud(el, state, saveData, audio.isUserMuted(), adLock);
  platform.firstFrameReady();
  platform.gameReady();
  window.requestAnimationFrame(loop);
}

(window as unknown as { __FLIPPER_DEBUG__: unknown }).__FLIPPER_DEBUG__ = {
  previewLevel(n: number) {
    leaderboardOpen = false; skinsOpen = false;
    state = createFlipperState('playing', n, { ballSkin: saveData.activeBallSkin });
    refreshOverlays(); syncLeaderboardWidgets(el, saveData, getDailyDateKey()); syncHud(el, state, saveData, audio.isUserMuted(), adLock);
  },
  openLeaderboard() { leaderboardOpen = true; skinsOpen = false; refreshOverlays(); },
  triggerClear(n = 1) {
    clearCommitted = false; leaderboardOpen = false; skinsOpen = false;
    state = createFlipperState('playing', n, { ballSkin: saveData.activeBallSkin });
    state.blocks.forEach((b) => { b.alive = false; });
    state.brokenBlocks = state.totalBlocks; state.maxCombo = 9; state.score = state.totalBlocks * 20; state.coinsEarned = 90; state.mode = 'level_clear';
    refreshOverlays(); syncHud(el, state, saveData, audio.isUserMuted(), adLock);
  },
  triggerRevive() {
    leaderboardOpen = false; skinsOpen = false;
    state = createFlipperState('playing', 1, { ballSkin: saveData.activeBallSkin });
    const cut = Math.floor(state.blocks.length * 0.84);
    state.blocks.slice(0, cut).forEach((b) => { b.alive = false; });
    state.brokenBlocks = cut; state.score = cut * 18; state.ballsLeft = 0; state.mode = 'revive_offer';
    refreshOverlays(); syncHud(el, state, saveData, audio.isUserMuted(), adLock);
  },
  setAttract() {
    leaderboardOpen = false; skinsOpen = false;
    state = createFlipperState('attract', saveData.currentLevel, { ballSkin: saveData.activeBallSkin });
    refreshOverlays(); syncLeaderboardWidgets(el, saveData, getDailyDateKey()); syncHud(el, state, saveData, audio.isUserMuted(), adLock);
  },
  setCamera(preset: CameraPreset, progress = 0) {
    renderer.setCameraPreset(preset, progress);
    renderer.render(state, 0.016, 1.0);
  },
};

(window as unknown as { __FLIPPER_DIRECTOR__: unknown }).__FLIPPER_DIRECTOR__ = {
  enableRecordMode() { recordMode = true; },
  startDemo(level = 1) {
    leaderboardOpen = false; skinsOpen = false; adLock = false;
    state = createFlipperState('playing', level, { ballSkin: 'chrome' });
    state.shieldTimer = 0;
    refreshOverlays(); syncHud(el, state, saveData, true, false);
    renderer.render(state, 0.016, 0);
  },
  launchNow() { launchBall(state); },
  triggerBoost(kind: BoostKind) {
    if (kind === 'multiball') applyMultiball(state);
    else if (kind === 'fireball') applyFireball(state);
    else applyShield(state);
  },
  setBallState(idx: number, x: number, y: number, vx: number, vy: number) {
    const b = state.balls[idx];
    if (!b) return;
    b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.alive = true;
    state.awaitingLaunch = false;
  },
  stepFrame(dt: number, leftHeld: boolean, rightHeld: boolean, preset: CameraPreset, camT: number, nowSec: number) {
    stepPhysics(state, dt, { leftHeld, rightHeld }, nowSec);
    const batch = state.events.splice(0, state.events.length);
    for (const ev of batch) {
      if (ev.kind === 'block_hit' && ev.broken) renderer.emitBlockBurst(ev.x, ev.y, ev.color);
      else if (ev.kind === 'bumper_hit' || ev.kind === 'slingshot_hit' || ev.kind === 'helper_hit') renderer.emitSpark(ev.x, ev.y);
    }
    renderer.setCameraPreset(preset, camT);
    renderer.render(state, dt, nowSec);
    syncHud(el, state, saveData, true, false);
    return {
      events: batch,
      score: state.score,
      combo: state.maxCombo,
      balls: state.balls.length,
      brokenBlocks: state.brokenBlocks,
      totalBlocks: state.totalBlocks,
      multiplier: state.scoreMultiplier,
      rank: getMissionRank(state.score),
      rightFlipper: renderer.getFlipperScreenPos('right'),
    };
  },
};

void boot();
