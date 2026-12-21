import * as THREE from 'three';

export function createStudioEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b1630);

  const strips: Array<{ pos: [number, number, number]; size: [number, number, number]; color: number; intensity?: number }> = [
    { pos: [0, 12, 2], size: [18, 0.5, 4], color: 0xe6f6ff },
    { pos: [-11, 8, -4], size: [1.5, 6, 16], color: 0x38bdf8 },
    { pos: [11, 8, -4], size: [1.5, 6, 16], color: 0xf472b6 },
    { pos: [0, 9, -13], size: [14, 3, 1], color: 0xfbbf24 },
    { pos: [0, 8, 13], size: [12, 2, 1], color: 0x93c5fd },
  ];
  for (const s of strips) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(s.size[0], s.size[1], s.size[2]),
      new THREE.MeshBasicMaterial({ color: s.color }),
    );
    mesh.position.set(s.pos[0], s.pos[1], s.pos[2]);
    envScene.add(mesh);
  }
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

function drawChevronArrow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  fill: string,
  stroke: string,
  rot = 0,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.5);
  ctx.lineTo(w * 0.5, h * 0.5);
  ctx.lineTo(0, h * 0.2);
  ctx.lineTo(-w * 0.5, h * 0.5);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

export function createPlayfieldTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 1740;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Deep Space Cadet cobalt brushed metallic base
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#071226');
  bg.addColorStop(0.32, '#0d2247');
  bg.addColorStop(0.68, '#0a1936');
  bg.addColorStop(1, '#050c1d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle nebula glow pools behind bumpers & mosaic center
  const neb1 = ctx.createRadialGradient(W * 0.5, H * 0.36, 40, W * 0.5, H * 0.36, 420);
  neb1.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
  neb1.addColorStop(0.55, 'rgba(139, 92, 246, 0.14)');
  neb1.addColorStop(1, 'rgba(7, 18, 38, 0)');
  ctx.fillStyle = neb1;
  ctx.fillRect(0, 0, W, H);

  const neb2 = ctx.createRadialGradient(W * 0.5, H * 0.72, 20, W * 0.5, H * 0.72, 290);
  neb2.addColorStop(0, 'rgba(244, 114, 182, 0.18)');
  neb2.addColorStop(1, 'rgba(7, 18, 38, 0)');
  ctx.fillStyle = neb2;
  ctx.fillRect(0, 0, W, H);

  // Starfield specks & brushed deck lines
  for (let i = 0; i < 160; i++) {
    const sx = (i * 197 + 41) % W;
    const sy = (i * 353 + 17) % H;
    const sr = i % 5 === 0 ? 2.4 : 1.2;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(186,230,253,0.42)' : 'rgba(255,255,255,0.26)';
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(148, 197, 255, 0.06)';
  ctx.lineWidth = 2;
  for (let y = 0; y < H; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Orbital radar targeting rings around mosaic center
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 4;
  for (const r of [140, 235, 340]) {
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.36, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)';
  ctx.setLineDash([18, 16]);
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.36, 288, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Outer perimeter titanium guide lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 8;
  ctx.strokeRect(58, 78, W - 116, H - 180);

  // Mission rank chevron medallions in lower center (classic Space Cadet silhouette!)
  const chevY = [H * 0.65, H * 0.70, H * 0.75];
  const chevColors = ['rgba(56,189,248,0.68)', 'rgba(244,114,182,0.68)', 'rgba(251,191,36,0.75)'];
  chevY.forEach((cy, i) => drawChevronArrow(ctx, W * 0.5, cy, 94 - i * 12, 48, chevColors[i], '#e0f2fe', 0));

  // Side lane shot arrows aiming upward
  drawChevronArrow(ctx, W * 0.22, H * 0.59, 64, 54, 'rgba(52,211,153,0.62)', '#d1fae5', -0.22);
  drawChevronArrow(ctx, W * 0.78, H * 0.59, 64, 54, 'rgba(52,211,153,0.62)', '#d1fae5', 0.22);

  // Subtle Space Cadet emblem text in open center zone
  ctx.font = '900 32px "SF Pro Rounded", "Arial Rounded MT Bold", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(186, 230, 253, 0.42)';
  ctx.fillText('ORBITAL SECTOR 01', W * 0.5, H * 0.595);

  // Top rollover multiplier labels
  ctx.font = '900 36px "SF Pro Rounded", "Arial Rounded MT Bold", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(253, 224, 71, 0.72)';
  [379, 512, 645].forEach((rx) => {
    ctx.beginPath();
    ctx.arc(rx, 200, 34, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(56,189,248,0.75)';
    ctx.lineWidth = 6;
    ctx.stroke();
  });

  // Lower apron hazard chevrons flanking drain
  ctx.save();
  ctx.beginPath();
  ctx.rect(56, H - 178, W - 112, 178);
  ctx.clip();
  ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
  for (let x = -100; x < W + 160; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, H);
    ctx.lineTo(x + 28, H);
    ctx.lineTo(x + 92, H - 178);
    ctx.lineTo(x + 64, H - 178);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
