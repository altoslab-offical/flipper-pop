import { getBallSkinSpec } from '../game/leaderboard';
import { TABLE_H, TABLE_W } from '../game/levels';
import type { BlockColor, Bumper, Flipper, FlipperState, Pinball } from '../game/types';
import { drawHelperNode, drawOuterSky, drawTableFrame } from './tableBackdrop';

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  maxLife: number;
}

const CUBE_PALETTE: Record<BlockColor, { top: string; face: string; lip: string; edge: string }> = {
  pink: { top: '#ffd1e8', face: '#ff70b8', lip: '#c4327e', edge: '#6d1643' },
  purple: { top: '#ead6ff', face: '#b56bff', lip: '#7b2fd1', edge: '#441678' },
  yellow: { top: '#fff6a6', face: '#ffd229', lip: '#d48d06', edge: '#6e4500' },
  blue: { top: '#c4e6ff', face: '#3a9bff', lip: '#1663c7', edge: '#0e356d' },
  orange: { top: '#ffdec2', face: '#ff8a2b', lip: '#cc5208', edge: '#6b2800' },
  mint: { top: '#c9ffe2', face: '#32d985', lip: '#129958', edge: '#09522e' },
  red: { top: '#ffc9d1', face: '#f5425c', lip: '#b31b32', edge: '#610c19' },
  cream: { top: '#ffffff', face: '#fff2d9', lip: '#d4b88e', edge: '#6e5230' },
  dark: { top: '#7890ab', face: '#3a4f69', lip: '#1e2c3d', edge: '#101924' },
};

export class PinballRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private w = 1280;
  private h = 720;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private shards: Shard[] = [];
  private floats: FloatText[] = [];
  private shakeTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(280, Math.round(rect.width));
    this.h = Math.max(380, Math.round(rect.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);

    const isMobile = this.w < 640;
    const topSafe = isMobile ? 104 : 68;
    const bottomSafe = isMobile ? 124 : 92;
    const availW = this.w - (isMobile ? 16 : 80);
    const availH = Math.max(260, this.h - topSafe - bottomSafe);
    this.scale = Math.min(availW / TABLE_W, availH / TABLE_H);
    this.offsetX = Math.round((this.w - TABLE_W * this.scale) / 2);
    this.offsetY = Math.round(topSafe + (availH - TABLE_H * this.scale) / 2);
  }

  emitBlockBurst(x: number, y: number, color: BlockColor, label?: string): void {
    const pal = CUBE_PALETTE[color];
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 165;
      this.shards.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 65,
        size: 3.5 + Math.random() * 3.5,
        life: 0.45,
        maxLife: 0.45,
        color: i % 3 === 0 ? '#fef08a' : pal.face,
      });
    }
    this.shakeTimer = Math.max(this.shakeTimer, 0.08);
    if (label) this.floats.push({ x, y: y - 8, text: label, life: 0.72, maxLife: 0.72 });
  }

  emitSpark(x: number, y: number): void {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      this.shards.push({
        x, y,
        vx: Math.cos(a) * 140,
        vy: Math.sin(a) * 140,
        size: 4,
        life: 0.34,
        maxLife: 0.34,
        color: i % 2 === 0 ? '#fde047' : '#ffffff',
      });
    }
    this.shakeTimer = 0.11;
  }

  render(state: FlipperState, dt: number, timeSec: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    drawOuterSky(ctx, this.w, this.h, timeSec);

    const isMobile = this.w < 640;
    const isAttract = state.mode === 'attract';
    const topSafe = isMobile ? (isAttract ? 186 : 184) : 66;
    const bottomSafe = isMobile ? (isAttract ? 222 : 122) : 98;
    const availW = this.w - (isMobile ? 20 : 80);
    const availH = Math.max(260, this.h - topSafe - bottomSafe);
    this.scale = Math.min(availW / TABLE_W, availH / TABLE_H);
    this.offsetX = Math.round((this.w - TABLE_W * this.scale) / 2);
    this.offsetY = Math.round(topSafe + (availH - TABLE_H * this.scale) / 2);

    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const m = (this.shakeTimer / 0.11) * 3.2;
      ctx.translate((Math.random() - 0.5) * m * 2, (Math.random() - 0.5) * m * 2);
    }

    drawTableFrame(ctx, state, timeSec, !isMobile && !isAttract);
    this.drawBlocks(ctx, state);
    for (const bmp of state.bumpers) this.drawBumper(ctx, bmp);
    for (const h of state.helpers) drawHelperNode(ctx, h, timeSec);
    for (const d of state.darts) {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    for (const bee of state.bees) this.drawBee(ctx, bee.x, bee.y, bee.wingPhase);
    for (const f of state.flippers) this.drawFlipper(ctx, f);
    if (state.mode === 'playing' && state.awaitingLaunch) this.drawAimGuide(ctx, state, timeSec);
    for (const ball of state.balls) this.drawBall(ctx, ball, state);
    this.drawEffects(ctx, dt);
    ctx.restore();
  }

  private drawBlocks(ctx: CanvasRenderingContext2D, state: FlipperState): void {
    for (const b of state.blocks) {
      if (!b.alive) continue;
      const p = CUBE_PALETTE[b.color];
      ctx.fillStyle = 'rgba(20, 56, 98, 0.2)';
      ctx.beginPath();
      ctx.roundRect(b.x + 1, b.y + 4.5, b.w, b.h, 4.5);
      ctx.fill();

      ctx.fillStyle = p.lip;
      ctx.strokeStyle = p.edge;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y + 2.5, b.w, b.h - 1, 4.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : p.face;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h - 3.5, 4.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : p.top;
      ctx.beginPath();
      ctx.roundRect(b.x + 2.5, b.y + 2, b.w - 5, 4.2, 2);
      ctx.fill();

      if (b.hp >= 2) {
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath();
        ctx.arc(b.x + b.w - 5.5, b.y + b.h - 7.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawBumper(ctx: CanvasRenderingContext2D, bmp: Bumper): void {
    const s = bmp.flash > 0 ? 1.18 : 1;
    ctx.save();
    ctx.translate(bmp.x, bmp.y);
    ctx.scale(s, s);
    // Drop shadow & extruded 3D rim lip
    ctx.fillStyle = 'rgba(15, 42, 78, 0.34)';
    ctx.beginPath();
    ctx.arc(0, 5.5, bmp.r + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e3a8a';
    ctx.strokeStyle = '#0f2544';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 2.5, bmp.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Main blue bumper skirt
    const skirtGrad = ctx.createRadialGradient(-4, -5, 2, 0, 0, bmp.r);
    skirtGrad.addColorStop(0, bmp.flash > 0 ? '#fef08a' : '#60a5fa');
    skirtGrad.addColorStop(1, bmp.flash > 0 ? '#f59e0b' : '#1d4ed8');
    ctx.fillStyle = skirtGrad;
    ctx.beginPath();
    ctx.arc(0, 0, bmp.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Crisp white dashed bumper stripe
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, bmp.r - 4.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Glossy radial 3D dome cap
    const capR = bmp.r * 0.54;
    const capGrad = ctx.createRadialGradient(-capR * 0.35, -capR * 0.38, 1, 0, 0, capR);
    capGrad.addColorStop(0, bmp.flash > 0 ? '#ffffff' : '#ff99aa');
    capGrad.addColorStop(0.55, bmp.flash > 0 ? '#fde047' : '#ef4444');
    capGrad.addColorStop(1, bmp.flash > 0 ? '#d97706' : '#991b1b');
    ctx.fillStyle = capGrad;
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -0.5, capR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.beginPath();
    ctx.ellipse(-capR * 0.3, -capR * 0.38, capR * 0.3, capR * 0.18, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawFlipper(ctx: CanvasRenderingContext2D, f: Flipper): void {
    ctx.save();
    ctx.translate(f.pivotX, f.pivotY);
    ctx.rotate(f.angle);
    // Cast shadow
    ctx.fillStyle = 'rgba(15, 42, 78, 0.3)';
    ctx.beginPath();
    ctx.roundRect(-f.radius, -f.radius + 5, f.length + f.radius * 1.85, f.radius * 2, f.radius);
    ctx.fill();
    // Extruded dark-crimson underside lip
    ctx.fillStyle = '#9f1239';
    ctx.strokeStyle = '#6b0f26';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-f.radius, -f.radius + 2.2, f.length + f.radius * 1.8, f.radius * 1.95, f.radius);
    ctx.fill();
    ctx.stroke();
    // Glossy coral-red Toy-3D flipper body
    const fg = ctx.createLinearGradient(0, -f.radius, 0, f.radius);
    fg.addColorStop(0, '#ff85a1');
    fg.addColorStop(0.45, '#f43f5e');
    fg.addColorStop(1, '#be123c');
    ctx.fillStyle = fg;
    ctx.strokeStyle = '#881337';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-f.radius, -f.radius, f.length + f.radius * 1.8, f.radius * 1.85, f.radius);
    ctx.fill();
    ctx.stroke();
    // Crisp top specular highlight strip
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.beginPath();
    ctx.roundRect(-f.radius * 0.2, -f.radius + 2.6, f.length + f.radius * 0.85, 3.6, 2);
    ctx.fill();
    // Cream-gold metallic pivot bolt
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -0.5, f.radius * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e3a5f';
    ctx.beginPath();
    ctx.arc(0, -0.5, f.radius * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawAimGuide(ctx: CanvasRenderingContext2D, state: FlipperState, timeSec: number): void {
    const b = state.balls[0];
    if (!b) return;
    const bob = Math.sin(timeSec * 5) * 4;
    const pillTop = 444 + bob;
    const pillBot = pillTop + 28;
    const dirX = Math.cos(state.aimAngle);
    const dirY = Math.sin(state.aimAngle);
    const tToBot = (pillBot + 3 - b.y) / dirY;
    const tToTop = (pillTop - 3 - b.y) / dirY;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 250, 210, 0.9)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([7, 7]);
    if (tToBot > 0) {
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + dirX * Math.min(tToBot, 105), b.y + dirY * Math.min(tToBot, 105));
      ctx.stroke();
    }
    if (tToTop < 105 && tToTop > 0) {
      ctx.beginPath();
      ctx.moveTo(b.x + dirX * tToTop, b.y + dirY * tToTop);
      ctx.lineTo(b.x + dirX * 105, b.y + dirY * 105);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = '#265082';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(130, pillTop, 140, 28, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e3a5f';
    ctx.font = '900 12px "SF Pro Rounded", "Arial Rounded MT Bold", ui-rounded, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TAP TO SHOOT', 200, pillTop + 14.5);
    ctx.restore();
  }

  private drawBall(ctx: CanvasRenderingContext2D, ball: Pinball, state: FlipperState): void {
    const skin = getBallSkinSpec(state.ballSkin);
    const isFire = state.fireballTimer > 0;
    for (let i = 0; i < ball.trail.length; i++) {
      const pt = ball.trail[i];
      const frac = (i + 1) / ball.trail.length;
      ctx.fillStyle = isFire ? `rgba(255, 110, 20, ${frac * 0.65})` : skin.trail;
      ctx.globalAlpha = isFire ? 1 : frac * 0.42;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, ball.r * frac * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const bg = ctx.createRadialGradient(ball.x - 3, ball.y - 3, 1.5, ball.x, ball.y, ball.r);
    bg.addColorStop(0, isFire ? '#fff3a1' : skin.core);
    bg.addColorStop(1, isFire ? '#ea580c' : skin.rim);
    ctx.fillStyle = bg;
    ctx.strokeStyle = isFire ? '#7c2d12' : '#1e3a5f';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(ball.x - 3, ball.y - 3.2, ball.r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawBee(ctx: CanvasRenderingContext2D, x: number, y: number, phase: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.ellipse(-4, -5 + Math.sin(phase) * 2, 5, 3.2, -0.4, 0, Math.PI * 2);
    ctx.ellipse(4, -5 - Math.sin(phase) * 2, 5, 3.2, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#3c2612';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3c2612';
    ctx.fillRect(-1.5, -4, 2.2, 8);
    ctx.restore();
  }

  private drawEffects(ctx: CanvasRenderingContext2D, dt: number): void {
    this.shards = this.shards.filter((s) => {
      s.life -= dt;
      if (s.life <= 0) return false;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 320 * dt;
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
      return true;
    });
    ctx.textAlign = 'center';
    this.floats = this.floats.filter((f) => {
      f.life -= dt;
      if (f.life <= 0) return false;
      f.y -= 36 * dt;
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.font = '900 15px "SF Pro Rounded", "Arial Rounded MT Bold", ui-rounded, sans-serif';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#1e3a5f';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(f.text, f.x, f.y);
      return true;
    });
    ctx.globalAlpha = 1;
  }
}
