import { DOME_TOP, TABLE_H, TABLE_W, WALL_LEFT, WALL_RIGHT } from '../game/levels';
import { SHIELD_LINE_Y } from '../game/physics';
import type { FlipperState, HelperNode } from '../game/types';

export function drawOuterSky(ctx: CanvasRenderingContext2D, w: number, h: number, timeSec: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#bfe7ff');
  bg.addColorStop(0.55, '#82c4f8');
  bg.addColorStop(1, '#58a3e8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Diagonal sunlit arcade rays
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  const stripeW = Math.max(68, w * 0.1);
  for (let x = -h; x < w + h; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + stripeW, 0);
    ctx.lineTo(x + stripeW - h * 0.3, h);
    ctx.lineTo(x - h * 0.3, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Gentle floating cloud puffs with soft sunlit shading
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const span = Math.max(w, 480) + 220;
    const cx = (((timeSec * (8 + (i % 3) * 2) + i * (span / 6)) % span) - 110);
    const cy = 66 + (i % 3) * 92;
    const sc = i % 2 === 0 ? 1.1 : 0.82;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52 * sc, 18 * sc, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 24 * sc, cy + 5 * sc, 30 * sc, 14 * sc, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 24 * sc, cy + 5 * sc, 28 * sc, 13 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Soft horizon meadow hills framing lower arcade backdrop
  ctx.save();
  ctx.fillStyle = 'rgba(116, 200, 245, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.quadraticCurveTo(w * 0.2, h - 110, w * 0.48, h - 46);
  ctx.quadraticCurveTo(w * 0.78, h + 10, w, h - 98);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawTableFrame(
  ctx: CanvasRenderingContext2D,
  state: FlipperState,
  timeSec: number,
  showKeyHints = true,
): void {
  // Cabinet outer shadow
  ctx.save();
  ctx.fillStyle = 'rgba(18, 52, 92, 0.28)';
  ctx.beginPath();
  ctx.roundRect(4, 14, TABLE_W - 8, TABLE_H - 12, 34);
  ctx.fill();

  // Thick glossy white outer shell
  const shellGrad = ctx.createLinearGradient(0, 8, 0, TABLE_H);
  shellGrad.addColorStop(0, '#f8fbff');
  shellGrad.addColorStop(1, '#dcebf7');
  ctx.fillStyle = shellGrad;
  ctx.strokeStyle = '#1e426d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(4, 8, TABLE_W - 8, TABLE_H - 16, 34);
  ctx.fill();
  ctx.stroke();

  // Inner sky-blue playfield with polka-dot texture
  const fieldGrad = ctx.createLinearGradient(0, DOME_TOP, 0, TABLE_H - 22);
  fieldGrad.addColorStop(0, '#b2ddff');
  fieldGrad.addColorStop(0.55, '#8ac6f7');
  fieldGrad.addColorStop(1, '#68aef0');
  ctx.fillStyle = fieldGrad;
  ctx.beginPath();
  ctx.roundRect(WALL_LEFT - 2, DOME_TOP - 2, WALL_RIGHT - WALL_LEFT + 4, TABLE_H - 54, 24);
  ctx.fill();
  ctx.clip();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  for (let y = DOME_TOP + 16; y < TABLE_H - 30; y += 26) {
    for (let x = WALL_LEFT + 14; x < WALL_RIGHT; x += 26) {
      const ox = (Math.floor(y / 26) % 2) * 13;
      ctx.beginPath();
      ctx.arc(x + ox, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle decorative chevron guides above funnel
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const offset of [0, 26]) {
    ctx.beginPath();
    ctx.moveTo(156, 444 + offset);
    ctx.lineTo(200, 418 + offset);
    ctx.lineTo(244, 444 + offset);
    ctx.stroke();
  }
  ctx.restore();

  // Recessed soft-slate static lower funnel rails (visually distinct from coral-red flippers)
  ctx.save();
  for (const [ax, ay, bx, by] of [
    [WALL_LEFT + 2, 488, 122, 574],
    [WALL_RIGHT - 2, 488, 278, 574],
  ]) {
    ctx.strokeStyle = 'rgba(20, 56, 98, 0.16)';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay + 3);
    ctx.lineTo(bx, by + 3);
    ctx.stroke();
    ctx.strokeStyle = '#476b94';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.strokeStyle = '#dbeafe';
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.restore();

  // Active cyan drain shield energy bar
  if (state.shieldTimer > 0) {
    ctx.save();
    const pulse = 0.72 + Math.sin(timeSec * 12) * 0.28;
    ctx.strokeStyle = `rgba(34, 211, 238, ${pulse})`;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(WALL_LEFT + 28, SHIELD_LINE_Y);
    ctx.lineTo(WALL_RIGHT - 28, SHIELD_LINE_Y);
    ctx.stroke();
    ctx.strokeStyle = '#ecfeff';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  // Control affordance: A/D keycaps on desktop, subtle L/R touch chevrons on mobile
  if (showKeyHints) {
    ctx.save();
    ctx.font = '900 11px "SF Pro Rounded", "Arial Rounded MT Bold", ui-rounded, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [label, kx, ky] of [['A', 110, 535], ['D', 290, 535]] as const) {
      ctx.fillStyle = 'rgba(255, 250, 240, 0.92)';
      ctx.strokeStyle = '#265082';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(kx - 11, ky - 11, 22, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e3a5f';
      ctx.fillText(label, kx, ky + 0.5);
    }
    ctx.restore();
  } else if (state.mode === 'playing') {
    ctx.save();
    ctx.font = '900 10px "SF Pro Rounded", "Arial Rounded MT Bold", ui-rounded, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [label, kx, ky] of [['◀ TAP', 76, 622], ['TAP ▶', 324, 622]] as const) {
      ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
      ctx.strokeStyle = 'rgba(38, 80, 130, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(kx - 28, ky - 11, 56, 22, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1a2f4a';
      ctx.fillText(label, kx, ky + 0.5);
    }
    ctx.restore();
  }
}

export function drawHelperNode(ctx: CanvasRenderingContext2D, h: HelperNode, timeSec: number): void {
  const pulse = h.cooldown > 0 ? 0.55 : 1 + Math.sin(timeSec * 4 + h.id) * 0.06;
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.scale(pulse, pulse);

  // 3D Toy bonus medallion drop shadow & extruded gold bevel rim
  ctx.fillStyle = 'rgba(15, 42, 78, 0.3)';
  ctx.beginPath();
  ctx.arc(0, 5, h.r + 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = h.cooldown > 0 ? '#64748b' : '#b45309';
  ctx.beginPath();
  ctx.arc(0, 2.5, h.r + 2, 0, Math.PI * 2);
  ctx.fill();
  const rimGrad = ctx.createRadialGradient(-4, -5, 2, 0, 0, h.r + 2);
  rimGrad.addColorStop(0, h.flash > 0 ? '#ffffff' : '#fef08a');
  rimGrad.addColorStop(1, h.cooldown > 0 ? '#94a3b8' : '#f59e0b');
  ctx.fillStyle = rimGrad;
  ctx.strokeStyle = h.cooldown > 0 ? '#475569' : '#78350f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, h.r + 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = h.flash > 0 ? '#fef9c3' : '#fffdf7';
  ctx.beginPath();
  ctx.arc(0, 0, h.r - 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.ellipse(-4, -7, 6.5, 3, -0.4, 0, Math.PI * 2);
  ctx.fill();

  if (h.kind === 'flower') {
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.fillStyle = '#ff6b9d';
      ctx.beginPath();
      ctx.ellipse(0, -7, 4.5, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (h.kind === 'mushroom') {
    ctx.fillStyle = '#fff5e0';
    ctx.fillRect(-4.5, 0, 9, 9);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 1, 10, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-4, -4, 2.2, 0, Math.PI * 2);
    ctx.arc(4, -3, 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(-4.5, -5.5, 4.8, 3.2, -0.45, 0, Math.PI * 2);
    ctx.ellipse(4.5, -5.5, 4.8, 3.2, 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#3c2612';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 9, 6.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3c2612';
    ctx.fillRect(-3.6, -4.2, 2.5, 11.4);
    ctx.fillRect(1.2, -4.4, 2.5, 11.8);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(5.4, 0.5, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
