import { computeDailyLeaderboard, computePercentileBeat, getRegionSpec } from '../game/leaderboard';
import { getLevelSpec } from '../game/levels';
import { getClearPercent, getRemainingBlocks } from '../game/physics';
import type { FlipperState } from '../game/types';
import type { FlipperSavePayload, RewardPlacement } from '../platform/adapter';
import { AD_CHIP_HTML, type HudElements } from './hud';

const MOCK_AD_LABELS: Record<RewardPlacement, string> = {
  revive: 'Restoring 2 balls & drain shield...',
  multiball_boost: 'Spawning 2 extra balls...',
  fireball_boost: 'Igniting Fireball for 8s...',
  shield_boost: 'Activating Drain Shield...',
  double_coins: 'Doubling earned coins...',
};

export function showOverlayCard(el: HudElements, allCards: HTMLElement[], card: HTMLElement | null): void {
  allCards.forEach((c) => c.classList.add('hidden'));
  if (card) {
    card.classList.remove('hidden');
    el.overlayLayer.classList.remove('hidden');
  } else {
    el.overlayLayer.classList.add('hidden');
  }
}

export function runMockAdOverlay(
  el: HudElements,
  allCards: HTMLElement[],
  placement: RewardPlacement | undefined,
  onDone: () => void,
): Promise<boolean> {
  return new Promise((resolve) => {
    el.mockAdLabel.textContent = placement ? MOCK_AD_LABELS[placement] : 'Sponsored break...';
    showOverlayCard(el, allCards, el.cardMockAd);
    el.mockAdFill.style.width = '0%';
    let elapsed = 0;
    const t = window.setInterval(() => {
      elapsed += 90;
      el.mockAdFill.style.width = `${Math.min(100, Math.round((elapsed / 850) * 100))}%`;
      if (elapsed >= 850) { window.clearInterval(t); onDone(); resolve(true); }
    }, 90);
  });
}

export function populateReviveOverlay(el: HudElements, state: FlipperState): void {
  const pct = getClearPercent(state);
  const left = getRemainingBlocks(state);
  const beat = computePercentileBeat(pct);
  const near = pct >= 55 && left <= 18;
  el.reviveTag.textContent = near ? 'Near Miss' : 'Out of Balls';
  el.reviveTitle.textContent = near ? `Only ${left} Pixels Left` : 'Keep This Run Alive';
  el.reviveSocial.textContent = `You beat ${beat}% of today's players`;
  el.revivePctStat.textContent = `${pct}%`;
  el.reviveScore.textContent = state.score.toLocaleString('en-US');
  el.reviveLeft.textContent = String(left);
  el.reviveTimerFill.style.width = '100%';
  el.reviveTimerSec.textContent = '6s';
}

export function populateClearOverlay(
  el: HudElements,
  state: FlipperState,
  saveData: FlipperSavePayload,
  dateKey: string,
  adLock: boolean,
): void {
  const nextSpec = getLevelSpec(state.level + 1, dateKey);
  const lb = computeDailyLeaderboard(dateKey, saveData.regionId, saveData.regionClears);
  const myRegion = getRegionSpec(saveData.regionId);
  const myEntry = lb.entries.find((e) => e.isPlayerRegion);
  const above = myEntry && myEntry.rank > 1 ? lb.entries[myEntry.rank - 2] : null;
  const gap = above ? `${Math.max(1, above.clears - (myEntry?.clears ?? 0))} clears behind #${above.rank} ${above.region.name}` : 'Leading today!';
  el.clearTitle.textContent = `Level ${state.level} Clear`;
  el.clearHook.textContent = `Next: ${nextSpec.name} · ${nextSpec.tag}`;
  el.clearRegionBadge.textContent = `+1 for ${myRegion.name} (#${lb.playerRegionRank}) · ${gap}`;
  el.clearPixels.textContent = String(state.brokenBlocks);
  el.clearCombo.textContent = `x${Math.max(1, state.maxCombo)}`;
  el.clearScore.textContent = state.score.toLocaleString('en-US');
  el.clearCoins.textContent = `+${state.coinsEarned}`;
  el.btnClearDouble.disabled = state.coinsDoubled || adLock;
  el.btnClearDouble.innerHTML = state.coinsDoubled ? '<span>2x Coins Claimed</span>' : `${AD_CHIP_HTML}<span>2x Coins Bonus</span>`;
}

export function populateSummaryOverlay(
  el: HudElements,
  state: FlipperState,
  saveData: FlipperSavePayload,
  adLock: boolean,
): void {
  const pct = getClearPercent(state);
  el.sumTitle.textContent = pct >= 60 ? 'So Close' : 'Try Again';
  el.sumSocial.textContent = `You beat ${computePercentileBeat(pct)}% of today's players`;
  el.sumPct.textContent = `${pct}%`;
  el.sumBest.textContent = saveData.bestScore.toLocaleString('en-US');
  el.sumPixels.textContent = String(state.brokenBlocks);
  el.sumCoins.textContent = `+${state.coinsEarned}`;
  el.btnSumDouble.disabled = state.coinsDoubled || adLock;
  el.btnSumDouble.innerHTML = state.coinsDoubled ? '<span>2x Coins Claimed</span>' : `${AD_CHIP_HTML}<span>2x Coins Bonus</span>`;
}
