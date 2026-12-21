import { finalizeSummary } from './boosters';
import { getDailyDateKey } from './leaderboard';
import { buildLevelGeometry, DOME_TOP, getLevelSpec, TABLE_H, TABLE_W, WALL_LEFT, WALL_RIGHT } from './levels';
import { collideSlingshots, createSlingshots, decaySpaceCadetTimers, stepRolloverLanes } from './spaceCadet';
import type { BallSkinId, Flipper, FlipperInput, FlipperState, GameMode, HelperNode, Pinball } from './types';

export { getMissionRank, ROLLOVER_X, ROLLOVER_Y } from './spaceCadet';

export {
  applyFireball,
  applyMultiball,
  applyReviveRescue,
  applyShield,
  declineRevive,
  doubleEarnedCoins,
  finalizeSummary,
} from './boosters';

export const GRAVITY = 520;
export const MAX_BALL_SPEED = 760;
export const SHIELD_LINE_Y = 636;
export const DRAIN_Y = TABLE_H + 14;
export const BALL_RADIUS = 10;

export interface CreateFlipperOptions {
  ballSkin?: BallSkinId;
  dailySeed?: string;
  attemptNumber?: number;
}

function makeFlippers(): [Flipper, Flipper] {
  return [
    { side: 'left', pivotX: 126, pivotY: 576, length: 64, radius: 9.5, angle: 0.46, restAngle: 0.46, activeAngle: -0.52, angularVel: 0 },
    { side: 'right', pivotX: 274, pivotY: 576, length: 64, radius: 9.5, angle: Math.PI - 0.46, restAngle: Math.PI - 0.46, activeAngle: Math.PI + 0.52, angularVel: 0 },
  ];
}

export function makeMainBall(id: number): Pinball {
  return { id, x: TABLE_W / 2, y: 518, vx: 0, vy: 0, r: BALL_RADIUS, isMini: false, trail: [], alive: true };
}

export function createFlipperState(
  mode: GameMode = 'attract',
  level = 1,
  options: CreateFlipperOptions = {},
): FlipperState {
  const dailySeed = options.dailySeed ?? getDailyDateKey();
  const spec = getLevelSpec(level, dailySeed);
  const { blocks, bumpers, helpers } = buildLevelGeometry(spec.level, dailySeed);
  return {
    mode,
    level: spec.level,
    levelName: spec.name,
    levelTag: spec.tag,
    dailySeed,
    isDailyChallenge: Boolean(spec.isDailyChallenge),
    attemptNumber: Math.max(1, options.attemptNumber ?? 1),
    blocks,
    totalBlocks: blocks.length,
    brokenBlocks: 0,
    bumpers,
    slingshots: createSlingshots(),
    rolloverLanes: [false, false, false],
    rolloverCooldowns: [0, 0, 0],
    scoreMultiplier: 1,
    plungerRecoil: 0,
    helpers,
    balls: [makeMainBall(1)],
    darts: [],
    bees: [],
    flippers: makeFlippers(),
    ballsLeft: 3,
    awaitingLaunch: true,
    aimAngle: -Math.PI / 2,
    fireballTimer: 0,
    shieldTimer: mode === 'playing' && spec.level <= 2 ? 6 : 0,
    idleSinceHit: 0,
    nextEntityId: 10,
    score: 0,
    combo: 0,
    maxCombo: 0,
    coinsEarned: 0,
    coinsDoubled: false,
    reviveUsed: false,
    freeMultiball: spec.freeMultiball,
    freeFireball: spec.freeFireball,
    freeShield: spec.freeShield,
    paused: false,
    ballSkin: options.ballSkin ?? 'chrome',
    feedbackText: '',
    feedbackKind: '',
    feedbackTimer: 0,
    events: [],
  };
}

export function getClearPercent(state: FlipperState): number {
  if (state.totalBlocks <= 0) return 0;
  return Math.min(100, Math.round((state.brokenBlocks / state.totalBlocks) * 100));
}

export function getRemainingBlocks(state: FlipperState): number {
  return Math.max(0, state.totalBlocks - state.brokenBlocks);
}

export function launchBall(state: FlipperState): boolean {
  if (state.mode !== 'playing' || !state.awaitingLaunch || state.paused) return false;
  const ball = state.balls[0];
  if (!ball) return false;
  const spd = 610;
  const angle = state.aimAngle;
  ball.vx = Math.cos(angle) * spd + (Math.random() - 0.5) * 28;
  ball.vy = Math.sin(angle) * spd;
  ball.alive = true;
  state.awaitingLaunch = false;
  state.idleSinceHit = 0;
  state.plungerRecoil = 1;
  state.events.push({ kind: 'launch' });
  return true;
}

function clampSpeed(ball: Pinball): void {
  const spd = Math.hypot(ball.vx, ball.vy);
  if (spd > MAX_BALL_SPEED) {
    const k = MAX_BALL_SPEED / spd;
    ball.vx *= k;
    ball.vy *= k;
  } else if (spd > 60 && Math.abs(ball.vy) < 95) {
    ball.vy = ball.vy >= 0 ? 115 : -115;
  }
}

function collideSegment(
  ball: Pinball,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  segRadius: number,
  restitution: number,
  extraImpulseX = 0,
  extraImpulseY = 0,
): boolean {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby || 1;
  const t = Math.max(0, Math.min(1, ((ball.x - ax) * abx + (ball.y - ay) * aby) / lenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const dist = Math.hypot(dx, dy);
  const minD = ball.r + segRadius;
  if (dist >= minD || dist === 0) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  ball.x += nx * (minD - dist);
  ball.y += ny * (minD - dist);
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
  }
  ball.vx += extraImpulseX;
  ball.vy += extraImpulseY;
  return true;
}

function damageBlock(state: FlipperState, blockIdx: number, dmg: number): void {
  const b = state.blocks[blockIdx];
  if (!b || !b.alive) return;
  b.hp -= dmg;
  b.hitFlash = 0.14;
  state.idleSinceHit = 0;
  const broken = b.hp <= 0;
  if (broken) {
    b.alive = false;
    state.brokenBlocks += 1;
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    state.score += 10 * Math.min(6, state.combo) * state.scoreMultiplier;
    if (state.combo >= 5 && state.combo % 5 === 0) {
      state.feedbackText = `Combo ×${state.combo}`;
      state.feedbackKind = 'match';
      state.feedbackTimer = 0.85;
    }
    if (state.combo === 15 && state.ballsLeft < 3) {
      state.ballsLeft += 1;
      state.feedbackText = '+1 Bonus Ball!';
      state.feedbackKind = 'boost';
      state.feedbackTimer = 1.25;
    }
  }
  state.events.push({ kind: 'block_hit', x: b.x + b.w / 2, y: b.y + b.h / 2, color: b.color, combo: state.combo, broken });
  if (getRemainingBlocks(state) === 0 && state.mode === 'playing') {
    const spec = getLevelSpec(state.level, state.dailySeed);
    state.coinsEarned = spec.rewardCoins + state.maxCombo * 4;
    state.mode = 'level_clear';
    state.feedbackText = `Level ${state.level} Clear`;
    state.feedbackKind = 'clear';
    state.feedbackTimer = 1.4;
    state.events.push({ kind: 'level_clear', level: state.level, rewardCoins: state.coinsEarned });
  }
}

function collideWallsAndDome(state: FlipperState, ball: Pinball): void {
  if (ball.x - ball.r < WALL_LEFT) { ball.x = WALL_LEFT + ball.r; ball.vx = Math.abs(ball.vx) * 0.88; }
  if (ball.x + ball.r > WALL_RIGHT) { ball.x = WALL_RIGHT - ball.r; ball.vx = -Math.abs(ball.vx) * 0.88; }
  if (ball.y - ball.r < DOME_TOP) { ball.y = DOME_TOP + ball.r; ball.vy = Math.abs(ball.vy) * 0.88; }
  // Smooth corner bevel arches at top left & top right
  collideSegment(ball, WALL_LEFT, 96, 86, DOME_TOP, 3, 0.86);
  collideSegment(ball, WALL_RIGHT, 96, 314, DOME_TOP, 3, 0.86);
  // Lower angled funnel rails toward flippers
  collideSegment(ball, WALL_LEFT, 488, 122, 574, 5, 0.72);
  collideSegment(ball, WALL_RIGHT, 488, 278, 574, 5, 0.72);
  // Active bottom shield barrier
  if (state.shieldTimer > 0 && ball.y + ball.r > SHIELD_LINE_Y && ball.vy > 0) {
    ball.y = SHIELD_LINE_Y - ball.r;
    ball.vy = -Math.max(460, Math.abs(ball.vy) * 0.95);
    state.events.push({ kind: 'shield_bounce', x: ball.x, y: SHIELD_LINE_Y });
  }
}

function collideFlippers(state: FlipperState, ball: Pinball): void {
  for (const f of state.flippers) {
    const ex = f.pivotX + Math.cos(f.angle) * f.length;
    const ey = f.pivotY + Math.sin(f.angle) * f.length;
    const isSwingingUp = f.side === 'left' ? f.angularVel < -1.5 : f.angularVel > 1.5;
    const distFromPivot = Math.hypot(ball.x - f.pivotX, ball.y - f.pivotY);
    const powerRatio = Math.max(0.45, Math.min(1.25, distFromPivot / f.length));
    const kickY = isSwingingUp ? -560 * powerRatio : 0;
    const kickX = isSwingingUp ? (f.side === 'left' ? 1 : -1) * 140 * powerRatio : 0;
    const hit = collideSegment(ball, f.pivotX, f.pivotY, ex, ey, f.radius, isSwingingUp ? 0.8 : 0.42, kickX, kickY);
    if (hit && isSwingingUp) {
      ball.vy = Math.min(ball.vy, -510 * powerRatio);
      state.combo = 0;
    }
  }
}

function collideBlocksAndBumpers(state: FlipperState, ball: Pinball): void {
  const isFire = state.fireballTimer > 0;
  for (let i = 0; i < state.blocks.length; i++) {
    const b = state.blocks[i];
    if (!b.alive) continue;
    const cx = Math.max(b.x, Math.min(ball.x, b.x + b.w));
    const cy = Math.max(b.y, Math.min(ball.y, b.y + b.h));
    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const distSq = dx * dx + dy * dy;
    if (distSq >= ball.r * ball.r) continue;
    damageBlock(state, i, isFire ? 2 : 1);
    if (!isFire) {
      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x += nx * (ball.r - dist);
      ball.y += ny * (ball.r - dist);
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        ball.vx -= 1.94 * vn * nx;
        ball.vy -= 1.94 * vn * ny;
      }
      break;
    }
  }

  for (const bmp of state.bumpers) {
    const dx = ball.x - bmp.x;
    const dy = ball.y - bmp.y;
    const dist = Math.hypot(dx, dy);
    const minD = ball.r + bmp.r;
    if (dist < minD && dist > 0) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = bmp.x + nx * minD;
      ball.y = bmp.y + ny * minD;
      const outSpd = Math.max(490, Math.hypot(ball.vx, ball.vy) * 1.06);
      ball.vx = nx * outSpd;
      ball.vy = ny * outSpd;
      bmp.flash = 0.22;
      state.score += 15 * state.scoreMultiplier;
      state.events.push({ kind: 'bumper_hit', x: bmp.x, y: bmp.y });
    }
  }
}

function triggerHelper(state: FlipperState, h: HelperNode): void {
  h.cooldown = 2.6;
  h.flash = 0.35;
  state.events.push({ kind: 'helper_hit', kindType: h.kind, x: h.x, y: h.y });
  if (h.kind === 'flower') {
    for (const ang of [-2.4, -1.85, -1.28, -0.74]) {
      state.darts.push({ x: h.x, y: h.y, vx: Math.cos(ang) * 440, vy: Math.sin(ang) * 440, life: 1.4 });
    }
  } else if (h.kind === 'mushroom') {
    state.balls.push({
      id: state.nextEntityId++,
      x: h.x,
      y: h.y - 16,
      vx: (Math.random() - 0.5) * 260,
      vy: -490,
      r: 8,
      isMini: true,
      trail: [],
      alive: true,
    });
  } else {
    spawnHomingBee(state, h.x, h.y);
  }
}

function spawnHomingBee(state: FlipperState, x: number, y: number): void {
  const target = state.blocks.find((b) => b.alive);
  if (!target) return;
  state.bees.push({ x, y, targetId: target.id, life: 3.5, wingPhase: Math.random() * 6 });
}

function stepHelpersAndProjectiles(state: FlipperState, dt: number): void {
  for (const h of state.helpers) {
    h.cooldown = Math.max(0, h.cooldown - dt);
    h.flash = Math.max(0, h.flash - dt);
    if (h.cooldown > 0) continue;
    for (const ball of state.balls) {
      if (Math.hypot(ball.x - h.x, ball.y - h.y) < ball.r + h.r) {
        triggerHelper(state, h);
        break;
      }
    }
  }
  state.darts = state.darts.filter((d) => {
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.life -= dt;
    if (d.life <= 0 || d.x < WALL_LEFT || d.x > WALL_RIGHT || d.y < DOME_TOP) return false;
    const hitIdx = state.blocks.findIndex((b) => b.alive && d.x >= b.x && d.x <= b.x + b.w && d.y >= b.y && d.y <= b.y + b.h);
    if (hitIdx >= 0) { damageBlock(state, hitIdx, 1); return false; }
    return true;
  });
  state.bees = state.bees.filter((bee) => {
    bee.wingPhase += dt * 28;
    bee.life -= dt;
    let target = state.blocks.find((b) => b.id === bee.targetId && b.alive);
    if (!target) { target = state.blocks.find((b) => b.alive); if (target) bee.targetId = target.id; }
    if (!target || bee.life <= 0) return false;
    const tx = target.x + target.w / 2;
    const ty = target.y + target.h / 2;
    const dx = tx - bee.x;
    const dy = ty - bee.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < 14) { damageBlock(state, state.blocks.indexOf(target), 1); return false; }
    bee.x += (dx / dist) * 280 * dt;
    bee.y += (dy / dist) * 280 * dt;
    return true;
  });
}

function stepFlippers(state: FlipperState, dt: number, input: FlipperInput): void {
  const swingSpd = 21;
  for (const f of state.flippers) {
    const held = f.side === 'left' ? input.leftHeld : input.rightHeld;
    const target = held ? f.activeAngle : f.restAngle;
    const prev = f.angle;
    const diff = target - f.angle;
    const maxStep = swingSpd * dt;
    f.angle = Math.abs(diff) <= maxStep ? target : f.angle + Math.sign(diff) * maxStep;
    f.angularVel = (f.angle - prev) / Math.max(0.0001, dt);
    if (held && Math.abs(prev - f.restAngle) < 0.05) state.events.push({ kind: 'flip', side: f.side });
  }
}

export function stepPhysics(state: FlipperState, dt: number, input: FlipperInput, timeSec = 0): void {
  if (state.paused || state.mode !== 'playing') return;
  const clamped = Math.min(0.04, Math.max(0, dt));
  state.fireballTimer = Math.max(0, state.fireballTimer - clamped);
  state.shieldTimer = Math.max(0, state.shieldTimer - clamped);
  state.feedbackTimer = Math.max(0, state.feedbackTimer - clamped);
  state.idleSinceHit += clamped;
  for (const b of state.blocks) if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - clamped);
  for (const bmp of state.bumpers) if (bmp.flash > 0) bmp.flash = Math.max(0, bmp.flash - clamped);
  decaySpaceCadetTimers(state, clamped);

  stepFlippers(state, clamped, input);
  if (state.awaitingLaunch) {
    state.aimAngle = -Math.PI / 2 + Math.sin(timeSec * 2.4) * 0.42;
    return;
  }

  const subSteps = 4;
  const subDt = clamped / subSteps;
  for (let s = 0; s < subSteps; s++) {
    for (const ball of state.balls) {
      if (!ball.alive) continue;
      ball.vy += GRAVITY * subDt;
      ball.x += ball.vx * subDt;
      ball.y += ball.vy * subDt;
      collideWallsAndDome(state, ball);
      collideSlingshots(state, ball);
      collideFlippers(state, ball);
      collideBlocksAndBumpers(state, ball);
      clampSpeed(ball);
      if (ball.y > DRAIN_Y) ball.alive = false;
    }
    stepRolloverLanes(state);
  }

  for (const ball of state.balls) {
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 9) ball.trail.shift();
  }
  stepHelpersAndProjectiles(state, clamped);
  // Anti-frustration helper bee if <= 4 straggler blocks remain after 7s
  if (state.idleSinceHit > 7 && getRemainingBlocks(state) > 0 && getRemainingBlocks(state) <= 4 && state.bees.length === 0) {
    state.idleSinceHit = 0;
    spawnHomingBee(state, TABLE_W / 2, 390);
  }

  state.balls = state.balls.filter((b) => b.alive);
  if (state.balls.length === 0 && state.mode === 'playing') {
    state.ballsLeft -= 1;
    state.combo = 0;
    state.events.push({ kind: 'drain', ballsLeft: state.ballsLeft });
    if (state.ballsLeft > 0) {
      state.balls = [makeMainBall(state.nextEntityId++)];
      state.awaitingLaunch = true;
    } else if (!state.reviveUsed) {
      state.mode = 'revive_offer';
    } else {
      finalizeSummary(state);
    }
  }
}
