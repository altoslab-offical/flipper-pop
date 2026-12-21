import {
  BALL_SKINS,
  computeDailyLeaderboard,
  formatDailyResetCountdown,
  getDailyClearRateLabel,
  getRegionSpec,
  REGIONS,
} from '../game/leaderboard';
import { getClearPercent, getMissionRank } from '../game/physics';
import type { BallSkinId, FlipperState } from '../game/types';
import type { FlipperSavePayload } from '../platform/adapter';

export const AD_CHIP_HTML =
  '<span class="ad-chip-high"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>AD</span>';

const ICON_SOUND_ON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9 9 0 0 1 0 14"/></svg>';
const ICON_SOUND_OFF =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

export interface HudElements {
  canvas: HTMLCanvasElement;
  hudCoins: HTMLElement;
  ballsPill: HTMLElement;
  ballPips: HTMLElement[];
  progressPill: HTMLElement;
  hudStageName: HTMLElement;
  hudMobScore: HTMLElement;
  hudMobRace: HTMLElement;
  hudPct: HTMLElement;
  hudProgressFill: HTMLElement;
  btnLeaderboard: HTMLButtonElement;
  btnSkins: HTMLButtonElement;
  skinsDot: HTMLElement;
  btnMute: HTMLButtonElement;
  feedbackToast: HTMLElement;
  sideControls: HTMLElement;
  sideRank: HTMLElement;
  sideMult: HTMLElement;
  sideScore: HTMLElement;
  sideCombo: HTMLElement;
  sideLb: HTMLElement;
  sideLbRate: HTMLElement;
  sideLbRows: HTMLElement;
  sideLbReset: HTMLElement;
  attractTop: HTMLElement;
  attractBottom: HTMLElement;
  attractRatePill: HTMLElement;
  attractResetTimer: HTMLElement;
  btnAttractRegion: HTMLButtonElement;
  attractLbRows: HTMLElement;
  btnPlay: HTMLButtonElement;
  btnPlayLabel: HTMLElement;
  btnAttractRanks: HTMLButtonElement;
  boosterDock: HTMLElement;
  btnMultiball: HTMLButtonElement;
  btnFireball: HTMLButtonElement;
  btnShield: HTMLButtonElement;
  badgeMultiball: HTMLElement;
  badgeFireball: HTMLElement;
  badgeShield: HTMLElement;
  overlayLayer: HTMLElement;
  cardRevive: HTMLElement;
  reviveTag: HTMLElement;
  reviveTitle: HTMLElement;
  reviveSocial: HTMLElement;
  revivePctStat: HTMLElement;
  reviveScore: HTMLElement;
  reviveLeft: HTMLElement;
  reviveTimerFill: HTMLElement;
  reviveTimerSec: HTMLElement;
  btnReviveAd: HTMLButtonElement;
  btnReviveSkip: HTMLButtonElement;
  cardLevelClear: HTMLElement;
  clearTitle: HTMLElement;
  clearHook: HTMLElement;
  clearRegionBadge: HTMLElement;
  clearPixels: HTMLElement;
  clearCombo: HTMLElement;
  clearScore: HTMLElement;
  clearCoins: HTMLElement;
  btnClearDouble: HTMLButtonElement;
  btnNextLevel: HTMLButtonElement;
  cardSummary: HTMLElement;
  sumTitle: HTMLElement;
  sumSocial: HTMLElement;
  sumPct: HTMLElement;
  sumBest: HTMLElement;
  sumPixels: HTMLElement;
  sumCoins: HTMLElement;
  btnSumDouble: HTMLButtonElement;
  btnRetry: HTMLButtonElement;
  btnSumRanks: HTMLButtonElement;
  cardLeaderboard: HTMLElement;
  lbResetClock: HTMLElement;
  lbRateText: HTMLElement;
  selectRegion: HTMLSelectElement;
  lbFullList: HTMLElement;
  btnLbClose: HTMLButtonElement;
  btnLbX: HTMLButtonElement;
  cardSkins: HTMLElement;
  skinsCoins: HTMLElement;
  skinsList: HTMLElement;
  btnSkinsClose: HTMLButtonElement;
  btnSkinsX: HTMLButtonElement;
  cardMockAd: HTMLElement;
  mockAdLabel: HTMLElement;
  mockAdFill: HTMLElement;
}

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element: #${id}`);
  return el as T;
}

export function queryHudElements(): HudElements {
  return {
    canvas: getEl<HTMLCanvasElement>('game-canvas'),
    hudCoins: getEl('hud-coins'),
    ballsPill: getEl('balls-pill'),
    ballPips: [getEl('ball-pip-1'), getEl('ball-pip-2'), getEl('ball-pip-3')],
    progressPill: getEl('progress-pill'),
    hudStageName: getEl('hud-stage-name'),
    hudMobScore: getEl('hud-mob-score'),
    hudMobRace: getEl('hud-mob-race'),
    hudPct: getEl('hud-pct'),
    hudProgressFill: getEl('hud-progress-fill'),
    btnLeaderboard: getEl<HTMLButtonElement>('btn-leaderboard'),
    btnSkins: getEl<HTMLButtonElement>('btn-skins'),
    skinsDot: getEl('skins-dot'),
    btnMute: getEl<HTMLButtonElement>('btn-mute'),
    feedbackToast: getEl('feedback-toast'),
    sideControls: getEl('desktop-side-controls'),
    sideRank: getEl('side-rank'),
    sideMult: getEl('side-mult'),
    sideScore: getEl('side-score'),
    sideCombo: getEl('side-combo'),
    sideLb: getEl('desktop-side-lb'),
    sideLbRate: getEl('side-lb-rate'),
    sideLbRows: getEl('side-lb-rows'),
    sideLbReset: getEl('side-lb-reset'),
    attractTop: getEl('attract-top'),
    attractBottom: getEl('attract-bottom'),
    attractRatePill: getEl('attract-rate-pill'),
    attractResetTimer: getEl('attract-reset-timer'),
    btnAttractRegion: getEl<HTMLButtonElement>('btn-attract-region'),
    attractLbRows: getEl('attract-lb-rows'),
    btnPlay: getEl<HTMLButtonElement>('btn-play'),
    btnPlayLabel: getEl('btn-play-label'),
    btnAttractRanks: getEl<HTMLButtonElement>('btn-attract-ranks'),
    boosterDock: getEl('booster-dock'),
    btnMultiball: getEl<HTMLButtonElement>('btn-multiball'),
    btnFireball: getEl<HTMLButtonElement>('btn-fireball'),
    btnShield: getEl<HTMLButtonElement>('btn-shield'),
    badgeMultiball: getEl('badge-multiball'),
    badgeFireball: getEl('badge-fireball'),
    badgeShield: getEl('badge-shield'),
    overlayLayer: getEl('overlay-layer'),
    cardRevive: getEl('card-revive'),
    reviveTag: getEl('revive-tag'),
    reviveTitle: getEl('revive-title'),
    reviveSocial: getEl('revive-social'),
    revivePctStat: getEl('revive-pct-stat'),
    reviveScore: getEl('revive-score'),
    reviveLeft: getEl('revive-left'),
    reviveTimerFill: getEl('revive-timer-fill'),
    reviveTimerSec: getEl('revive-timer-sec'),
    btnReviveAd: getEl<HTMLButtonElement>('btn-revive-ad'),
    btnReviveSkip: getEl<HTMLButtonElement>('btn-revive-skip'),
    cardLevelClear: getEl('card-level-clear'),
    clearTitle: getEl('clear-title'),
    clearHook: getEl('clear-hook'),
    clearRegionBadge: getEl('clear-region-badge'),
    clearPixels: getEl('clear-pixels'),
    clearCombo: getEl('clear-combo'),
    clearScore: getEl('clear-score'),
    clearCoins: getEl('clear-coins'),
    btnClearDouble: getEl<HTMLButtonElement>('btn-clear-double'),
    btnNextLevel: getEl<HTMLButtonElement>('btn-next-level'),
    cardSummary: getEl('card-summary'),
    sumTitle: getEl('sum-title'),
    sumSocial: getEl('sum-social'),
    sumPct: getEl('sum-pct'),
    sumBest: getEl('sum-best'),
    sumPixels: getEl('sum-pixels'),
    sumCoins: getEl('sum-coins'),
    btnSumDouble: getEl<HTMLButtonElement>('btn-sum-double'),
    btnRetry: getEl<HTMLButtonElement>('btn-retry'),
    btnSumRanks: getEl<HTMLButtonElement>('btn-sum-ranks'),
    cardLeaderboard: getEl('card-leaderboard'),
    lbResetClock: getEl('lb-reset-clock'),
    lbRateText: getEl('lb-rate-text'),
    selectRegion: getEl<HTMLSelectElement>('select-region'),
    lbFullList: getEl('lb-full-list'),
    btnLbClose: getEl<HTMLButtonElement>('btn-lb-close'),
    btnLbX: getEl<HTMLButtonElement>('btn-lb-x'),
    cardSkins: getEl('card-skins'),
    skinsCoins: getEl('skins-coins'),
    skinsList: getEl('skins-list'),
    btnSkinsClose: getEl<HTMLButtonElement>('btn-skins-close'),
    btnSkinsX: getEl<HTMLButtonElement>('btn-skins-x'),
    cardMockAd: getEl('card-mock-ad'),
    mockAdLabel: getEl('mock-ad-label'),
    mockAdFill: getEl('mock-ad-fill'),
  };
}

function setBadge(badge: HTMLElement, freeCount: number): void {
  if (freeCount > 0) {
    badge.className = 'booster-badge is-free';
    badge.textContent = `${freeCount} free`;
  } else {
    badge.className = 'booster-badge is-ad';
    badge.innerHTML = '<svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg><span>AD</span>';
  }
}

export function syncLeaderboardWidgets(el: HudElements, saveData: FlipperSavePayload, dateKey: string): void {
  const lb = computeDailyLeaderboard(dateKey, saveData.regionId, saveData.regionClears);
  const myRegion = getRegionSpec(saveData.regionId);
  el.attractRatePill.textContent = `${lb.clearRateLabel} CLEAR TODAY`;
  el.attractResetTimer.textContent = `Resets ${formatDailyResetCountdown()}`;
  el.btnAttractRegion.textContent = `${myRegion.code} · ${myRegion.name} ▾`;
  const myEntry = lb.entries.find((e) => e.isPlayerRegion);
  const above = myEntry && myEntry.rank > 1 ? lb.entries[myEntry.rank - 2] : null;
  el.hudMobRace.textContent = above
    ? `#${lb.playerRegionRank} ${myRegion.code} · ${Math.max(1, above.clears - (myEntry?.clears ?? 0))} behind #${above.rank}`
    : `#1 ${myRegion.code} · Leading!`;
  el.attractLbRows.innerHTML = '';
  lb.entries.slice(0, 3).forEach((entry) => {
    const pill = document.createElement('div');
    pill.className = `mini-rank-pill${entry.isPlayerRegion ? ' is-mine' : ''}`;
    pill.innerHTML = `<span class="mini-rank-pos mini-rank-pos--${entry.rank}">#${entry.rank}</span><strong class="mini-rank-name">${entry.region.name}</strong><span class="mini-rank-score">${entry.clears} clears</span>`;
    el.attractLbRows.appendChild(pill);
  });
  el.sideLbRate.textContent = `${lb.clearRateLabel} clear`;
  el.sideLbReset.textContent = `Resets ${formatDailyResetCountdown()}`;
  el.sideLbRows.innerHTML = '';
  lb.entries.slice(0, 5).forEach((entry) => {
    const row = document.createElement('div');
    row.className = `side-lb-row${entry.isPlayerRegion ? ' is-mine' : ''}`;
    row.innerHTML = `<span>#${entry.rank}</span><span>${entry.region.code} · ${entry.region.name}</span><strong>${entry.clears} clears</strong>`;
    el.sideLbRows.appendChild(row);
  });
}

export function renderFullLeaderboard(el: HudElements, saveData: FlipperSavePayload, dateKey: string): void {
  const lb = computeDailyLeaderboard(dateKey, saveData.regionId, saveData.regionClears);
  el.lbResetClock.textContent = formatDailyResetCountdown();
  el.lbRateText.textContent = `Clear Rate Today: ${getDailyClearRateLabel(dateKey)}`;
  if (el.selectRegion.options.length === 0) {
    for (const r of REGIONS) {
      const opt = document.createElement('option');
      opt.value = r.id;
      opt.textContent = `${r.code} · ${r.name}`;
      el.selectRegion.appendChild(opt);
    }
  }
  el.selectRegion.value = saveData.regionId;
  el.lbFullList.innerHTML = '';
  for (const entry of lb.entries) {
    const row = document.createElement('div');
    row.className = `lb-row${entry.isPlayerRegion ? ' is-mine' : ''}`;
    const topCls = entry.rank === 1 ? ' is-top1' : entry.rank === 2 ? ' is-top2' : entry.rank === 3 ? ' is-top3' : '';
    row.innerHTML = `<span class="lb-rank-badge${topCls}">${entry.rank}</span><div class="lb-region-info"><span class="lb-region-name">${entry.region.code} · ${entry.region.name}${entry.isPlayerRegion ? ' · YOU' : ''}</span><div class="lb-bar-track"><div class="lb-bar-fill" style="width:${entry.sharePct}%"></div></div></div><strong class="lb-score-val">${entry.clears} clears</strong>`;
    el.lbFullList.appendChild(row);
  }
}

export function syncHud(el: HudElements, state: FlipperState, saveData: FlipperSavePayload, muted: boolean, adLock: boolean): void {
  const isAttract = state.mode === 'attract';
  const isPlaying = state.mode === 'playing';
  el.attractTop.classList.toggle('hidden', !isAttract);
  el.attractBottom.classList.toggle('hidden', !isAttract);
  el.ballsPill.classList.toggle('hidden', isAttract);
  el.progressPill.classList.toggle('hidden', isAttract);
  el.boosterDock.classList.toggle('hidden', !isPlaying);
  el.sideControls.classList.toggle('hidden', !isPlaying);
  el.sideLb.classList.toggle('hidden', !isPlaying);

  el.hudCoins.textContent = String(saveData.coins);
  el.ballPips.forEach((pip, i) => pip.classList.toggle('is-on', i < state.ballsLeft));
  el.btnPlayLabel.textContent = `Play Level ${saveData.currentLevel}`;

  const pct = getClearPercent(state);
  const rank = getMissionRank(state.score);
  el.hudStageName.textContent = `Lv ${state.level} · ${rank} · Table ×${state.scoreMultiplier}`;
  el.hudMobScore.textContent = `Score ${state.score.toLocaleString('en-US')}`;
  el.hudPct.textContent = `${pct}%`;
  el.hudProgressFill.style.width = `${pct}%`;
  el.sideRank.textContent = rank;
  el.sideMult.textContent = `×${state.scoreMultiplier}`;
  el.sideScore.textContent = state.score.toLocaleString('en-US');
  el.sideCombo.textContent = `×${Math.max(1, state.maxCombo)}`;

  el.btnMute.classList.toggle('is-muted', muted);
  el.btnMute.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;

  const canBuy = BALL_SKINS.some((s) => !saveData.unlockedBallSkins.includes(s.id) && saveData.coins >= s.cost && saveData.dailyClears >= s.minClears);
  el.skinsDot.classList.toggle('hidden', !canBuy);

  setBadge(el.badgeMultiball, state.freeMultiball);
  setBadge(el.badgeFireball, state.freeFireball);
  setBadge(el.badgeShield, state.freeShield);
  el.btnMultiball.disabled = adLock;
  el.btnFireball.disabled = adLock;
  el.btnShield.disabled = adLock;

  if (state.feedbackTimer > 0 && state.feedbackText) {
    el.feedbackToast.textContent = state.feedbackText;
    el.feedbackToast.classList.remove('hidden');
  } else {
    el.feedbackToast.classList.add('hidden');
  }
}

export function renderBallSkinsList(
  el: HudElements,
  saveData: FlipperSavePayload,
  onPickSkin: (skinId: BallSkinId, owned: boolean, cost: number) => void,
): void {
  el.skinsCoins.textContent = String(saveData.coins);
  el.skinsList.innerHTML = '';
  for (const skin of BALL_SKINS) {
    const owned = saveData.unlockedBallSkins.includes(skin.id);
    const active = saveData.activeBallSkin === skin.id;
    const lockedByClear = !owned && saveData.dailyClears < skin.minClears;
    const canAfford = !owned && !lockedByClear && saveData.coins >= skin.cost;
    const row = document.createElement('div');
    row.className = 'skin-row';
    const meta = document.createElement('div');
    meta.className = 'skin-meta';
    const swatch = document.createElement('span');
    swatch.className = 'skin-swatch';
    swatch.style.background = `radial-gradient(circle at 35% 30%, ${skin.core}, ${skin.rim})`;
    const txt = document.createElement('div');
    txt.innerHTML = `<div class="row-title">${skin.name}</div><div class="row-sub">${skin.desc}</div>`;
    meta.append(swatch, txt);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = active ? 'toy-btn toy-btn--gold' : 'toy-btn toy-btn--emerald';
    btn.style.minHeight = '40px';
    btn.style.padding = '0 14px';
    btn.style.fontSize = '13px';
    btn.textContent = active ? 'Active' : owned ? 'Use' : lockedByClear ? '1 Clear' : `${skin.cost}c`;
    btn.disabled = active || lockedByClear || (!owned && !canAfford);
    btn.addEventListener('click', () => onPickSkin(skin.id, owned, skin.cost));
    row.append(meta, btn);
    el.skinsList.appendChild(row);
  }
}
