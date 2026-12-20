import { BALL_RADIUS, launchBall, makeMainBall } from './physics';
import type { FlipperState } from './types';

export function applyMultiball(state: FlipperState): boolean {
  const src = state.balls[0] ?? makeMainBall(state.nextEntityId++);
  for (const vx of [-210, 210]) {
    state.balls.push({
      id: state.nextEntityId++,
      x: src.x,
      y: Math.min(src.y, 490),
      vx,
      vy: -510,
      r: BALL_RADIUS,
      isMini: false,
      trail: [],
      alive: true,
    });
  }
  if (state.awaitingLaunch) launchBall(state);
  state.feedbackText = 'Multiball x3';
  state.feedbackKind = 'boost';
  state.feedbackTimer = 1.1;
  state.events.push({ kind: 'boost', boost: 'multiball' });
  return true;
}

export function applyFireball(state: FlipperState): boolean {
  state.fireballTimer = 8;
  state.feedbackText = 'Fireball 8s';
  state.feedbackKind = 'boost';
  state.feedbackTimer = 1.1;
  state.events.push({ kind: 'boost', boost: 'fireball' });
  return true;
}

export function applyShield(state: FlipperState): boolean {
  state.shieldTimer = 10;
  state.feedbackText = 'Drain Shield 10s';
  state.feedbackKind = 'boost';
  state.feedbackTimer = 1.1;
  state.events.push({ kind: 'boost', boost: 'shield' });
  return true;
}

export function applyReviveRescue(state: FlipperState): boolean {
  if (state.mode !== 'revive_offer') return false;
  state.reviveUsed = true;
  state.ballsLeft = 2;
  state.shieldTimer = 8;
  state.balls = [makeMainBall(state.nextEntityId++)];
  state.awaitingLaunch = true;
  state.mode = 'playing';
  state.feedbackText = '+2 Balls & Shield';
  state.feedbackKind = 'boost';
  state.feedbackTimer = 1.3;
  state.events.push({ kind: 'revive' });
  return true;
}

export function finalizeSummary(state: FlipperState): void {
  state.coinsEarned = Math.max(10, Math.floor(state.brokenBlocks / 2));
  state.mode = 'summary';
}

export function declineRevive(state: FlipperState): void {
  if (state.mode === 'revive_offer') finalizeSummary(state);
}

export function doubleEarnedCoins(state: FlipperState): boolean {
  if (state.coinsDoubled || state.coinsEarned <= 0) return false;
  state.coinsEarned *= 2;
  state.coinsDoubled = true;
  return true;
}
