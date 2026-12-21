import { describe, expect, it } from 'vitest';
import {
  applyFireball,
  applyMultiball,
  applyReviveRescue,
  applyShield,
  createFlipperState,
  declineRevive,
  doubleEarnedCoins,
  getMissionRank,
  getRemainingBlocks,
  launchBall,
  ROLLOVER_X,
  ROLLOVER_Y,
  SHIELD_LINE_Y,
  stepPhysics,
} from '../src/game/physics';
import { buildLevelGeometry, TABLE_H } from '../src/game/levels';

describe('Flipper Pop Physics & Arcade Mechanics', () => {
  it('builds 10 distinct handcrafted mosaics plus endless procedural levels', () => {
    for (let lvl = 1; lvl <= 12; lvl++) {
      const geo = buildLevelGeometry(lvl, '2026-12-20');
      expect(geo.blocks.length).toBeGreaterThanOrEqual(40);
      expect(geo.bumpers.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('launches ball cleanly, shatters pixel blocks, and never tunnels out of walls', () => {
    const state = createFlipperState('playing', 1);
    expect(state.awaitingLaunch).toBe(true);
    expect(launchBall(state)).toBe(true);
    expect(state.awaitingLaunch).toBe(false);

    for (let i = 0; i < 120; i++) {
      stepPhysics(state, 1 / 60, { leftHeld: i % 18 < 6, rightHeld: i % 18 < 6 }, i / 60);
      for (const b of state.balls) {
        expect(Number.isFinite(b.x) && Number.isFinite(b.y)).toBe(true);
        expect(b.x).toBeGreaterThanOrEqual(20);
        expect(b.x).toBeLessThanOrEqual(380);
      }
    }
    expect(state.brokenBlocks).toBeGreaterThan(0);
    expect(state.score).toBeGreaterThan(0);
  });

  it('applies Multiball, Fireball pierce, Drain Shield, Revive, and 2x Coins', () => {
    const state = createFlipperState('playing', 3);
    expect(applyMultiball(state)).toBe(true);
    expect(state.balls.length).toBe(3);
    expect(applyFireball(state)).toBe(true);
    expect(state.fireballTimer).toBe(8);
    expect(applyShield(state)).toBe(true);
    expect(state.shieldTimer).toBe(10);

    // Shield bounces falling ball cleanly above drain
    const ball = state.balls[0];
    ball.y = SHIELD_LINE_Y + 4;
    ball.vy = 420;
    stepPhysics(state, 1 / 60, { leftHeld: false, rightHeld: false }, 1);
    expect(ball.vy).toBeLessThan(0);

    // Disable shield & drain all balls to trigger revive offer
    state.shieldTimer = 0;
    state.ballsLeft = 1;
    state.balls = [{ id: 99, x: 200, y: TABLE_H + 30, vx: 0, vy: 500, r: 10, isMini: false, trail: [], alive: true }];
    stepPhysics(state, 1 / 60, { leftHeld: false, rightHeld: false }, 2);
    expect(state.mode).toBe('revive_offer');
    expect(applyReviveRescue(state)).toBe(true);
    expect(state.mode).toBe('playing');
    expect(state.ballsLeft).toBe(2);
    expect(state.shieldTimer).toBe(8);

    // Declining revive produces summary and 2x coins works once
    state.mode = 'revive_offer';
    state.brokenBlocks = 40;
    declineRevive(state);
    expect(state.mode).toBe('summary');
    const baseCoins = state.coinsEarned;
    expect(doubleEarnedCoins(state)).toBe(true);
    expect(state.coinsEarned).toBe(baseCoins * 2);
    expect(doubleEarnedCoins(state)).toBe(false);
    expect(getRemainingBlocks(state)).toBe(state.totalBlocks - 40);
  });

  it('triggers Space Cadet slingshots, rollover multipliers up to 8x, and mission ranks', () => {
    const state = createFlipperState('playing', 1);
    state.awaitingLaunch = false;
    // Left slingshot kick
    state.balls = [{ id: 10, x: 85, y: 506, vx: -120, vy: 180, r: 10, isMini: false, trail: [], alive: true }];
    stepPhysics(state, 1 / 60, { leftHeld: false, rightHeld: false }, 0.1);
    expect(state.slingshots[0].flash).toBeGreaterThan(0);
    expect(state.score).toBeGreaterThan(0);

    // 3 rollover lanes double multiplier 1 -> 2 -> 4 -> 8
    const expectMults = [2, 4, 8];
    for (const target of expectMults) {
      for (let i = 0; i < 3; i++) {
        state.rolloverCooldowns = [0, 0, 0];
        state.balls = [{ id: 20 + i, x: ROLLOVER_X[i], y: ROLLOVER_Y, vx: 0, vy: -20, r: 10, isMini: false, trail: [], alive: true }];
        stepPhysics(state, 1 / 60, { leftHeld: false, rightHeld: false }, 0.2);
      }
      expect(state.scoreMultiplier).toBe(target);
    }
    expect(getMissionRank(0)).toBe('Cadet');
    expect(getMissionRank(2600)).toBe('Captain');
    expect(getMissionRank(9000)).toBe('Admiral');
  });
});
