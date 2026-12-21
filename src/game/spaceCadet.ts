import type { FlipperState, Pinball, Slingshot } from './types';

export const ROLLOVER_X: [number, number, number] = [148, 200, 252];
export const ROLLOVER_Y = 78;
export const ROLLOVER_RADIUS = 16;

const RANKS: Array<{ min: number; label: string }> = [
  { min: 8000, label: 'Admiral' },
  { min: 4500, label: 'Commander' },
  { min: 2400, label: 'Captain' },
  { min: 1100, label: 'Lieutenant' },
  { min: 400, label: 'Ensign' },
  { min: 0, label: 'Cadet' },
];

export function getMissionRank(score: number): string {
  for (const r of RANKS) {
    if (score >= r.min) return r.label;
  }
  return 'Cadet';
}

export function createSlingshots(): [Slingshot, Slingshot] {
  return [
    { side: 'left', ax: 62, ay: 472, bx: 108, by: 536, kickX: 340, kickY: -470, flash: 0 },
    { side: 'right', ax: 338, ay: 472, bx: 292, by: 536, kickX: -340, kickY: -470, flash: 0 },
  ];
}

export function decaySpaceCadetTimers(state: FlipperState, dt: number): void {
  for (const s of state.slingshots) {
    if (s.flash > 0) s.flash = Math.max(0, s.flash - dt);
  }
  for (let i = 0; i < 3; i++) {
    if (state.rolloverCooldowns[i] > 0) {
      state.rolloverCooldowns[i] = Math.max(0, state.rolloverCooldowns[i] - dt);
    }
  }
  if (state.plungerRecoil > 0) {
    state.plungerRecoil = Math.max(0, state.plungerRecoil - dt * 3.8);
  }
}

export function collideSlingshots(state: FlipperState, ball: Pinball): void {
  for (const s of state.slingshots) {
    const abx = s.bx - s.ax;
    const aby = s.by - s.ay;
    const lenSq = abx * abx + aby * aby || 1;
    const t = Math.max(0, Math.min(1, ((ball.x - s.ax) * abx + (ball.y - s.ay) * aby) / lenSq));
    const cx = s.ax + abx * t;
    const cy = s.ay + aby * t;
    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const dist = Math.hypot(dx, dy);
    const minD = ball.r + 6.5;
    if (dist >= minD || dist === 0) continue;
    const nx = dx / dist;
    const ny = dy / dist;
    ball.x += nx * (minD - dist);
    ball.y += ny * (minD - dist);
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= 1.85 * vn * nx;
      ball.vy -= 1.85 * vn * ny;
    }
    ball.vx += s.kickX;
    ball.vy += s.kickY;
    s.flash = 0.25;
    state.score += 25 * state.scoreMultiplier;
    state.events.push({ kind: 'slingshot_hit', x: cx, y: cy, side: s.side });
  }
}

export function stepRolloverLanes(state: FlipperState): void {
  for (const ball of state.balls) {
    if (!ball.alive) continue;
    for (let i = 0; i < 3; i++) {
      if (state.rolloverCooldowns[i] > 0) continue;
      const dx = ball.x - ROLLOVER_X[i];
      const dy = ball.y - ROLLOVER_Y;
      if (dx * dx + dy * dy > (ball.r + ROLLOVER_RADIUS) * (ball.r + ROLLOVER_RADIUS)) continue;
      state.rolloverCooldowns[i] = 0.7;
      if (!state.rolloverLanes[i]) {
        state.rolloverLanes[i] = true;
        state.score += 40 * state.scoreMultiplier;
        state.events.push({ kind: 'rollover_hit', index: i, x: ROLLOVER_X[i], y: ROLLOVER_Y });
      }
      if (state.rolloverLanes[0] && state.rolloverLanes[1] && state.rolloverLanes[2]) {
        const nextMult = Math.min(8, state.scoreMultiplier * 2) as 1 | 2 | 4 | 8;
        state.scoreMultiplier = nextMult;
        state.rolloverLanes = [false, false, false];
        state.score += 250;
        state.feedbackText = `MULTIPLIER ×${nextMult}!`;
        state.feedbackKind = 'boost';
        state.feedbackTimer = 1.3;
        state.events.push({ kind: 'multiplier_up', mult: nextMult });
      }
    }
  }
}
