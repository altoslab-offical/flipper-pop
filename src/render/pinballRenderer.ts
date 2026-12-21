import * as THREE from 'three';
import { BALL_SKINS } from '../game/leaderboard';
import type { BallSkinId, BlockColor, FlipperState } from '../game/types';
import { createPlayfieldTexture, createStudioEnvMap } from './playfieldTex';
import { buildCabinet3D, type TableRigs, txToWx, tyToWz, WORLD_SCALE } from './tableBuilder3d';

const CRYSTAL_COLORS: Record<BlockColor, { base: number; em: number }> = {
  pink: { base: 0xff4fa3, em: 0xdb2777 },
  purple: { base: 0xa855f7, em: 0x7e22ce },
  yellow: { base: 0xfacc15, em: 0xca8a04 },
  blue: { base: 0x38bdf8, em: 0x0284c7 },
  orange: { base: 0xfb923c, em: 0xea580c },
  mint: { base: 0x34d399, em: 0x059669 },
  red: { base: 0xf43f5e, em: 0xe11d48 },
  cream: { base: 0xfff3d6, em: 0x94a3b8 },
  dark: { base: 0x334155, em: 0x0f172a },
};

export type CameraPreset = 'play' | 'dolly' | 'closeup' | 'multiball';

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class PinballRenderer {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private playfieldTex: THREE.CanvasTexture;
  private rigs: TableRigs | null = null;
  private builtKey = '';
  private blockMeshes = new Map<number, THREE.Mesh>();
  private blockGroup = new THREE.Group();
  private ballMeshes = new Map<number, THREE.Mesh>();
  private trailMeshes = new Map<number, THREE.Mesh>();
  private fireLight: THREE.PointLight;
  private sparks: SparkParticle[] = [];
  private sparkGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  private blockGeo = new THREE.BoxGeometry(1, 0.72, 1);
  private shakeAmp = 0;
  private camPreset: CameraPreset = 'play';
  private camProgress = 0;
  private lastSkin: BallSkinId = 'chrome';
  private width = 390;
  private height = 844;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const preserve = typeof window !== 'undefined' && window.location.search.includes('record=1');
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: preserve,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060d1f);
    this.scene.fog = new THREE.FogExp2(0x060d1f, 0.011);
    this.scene.environment = createStudioEnvMap(this.renderer);

    this.camera = new THREE.PerspectiveCamera(42, 390 / 844, 0.5, 140);
    this.playfieldTex = createPlayfieldTexture();

    // Arcade cabinet lighting rig
    this.scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85));
    const keyLight = new THREE.DirectionalLight(0xeef8ff, 1.55);
    keyLight.position.set(10, 28, 18);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(keyLight);

    const rimCyan = new THREE.PointLight(0x38bdf8, 1.8, 45, 1.3);
    rimCyan.position.set(-14, 11, -10);
    this.scene.add(rimCyan);

    const rimPink = new THREE.PointLight(0xf472b6, 1.45, 42, 1.3);
    rimPink.position.set(14, 10, 6);
    this.scene.add(rimPink);

    const frontFill = new THREE.PointLight(0xdbeafe, 2.2, 46, 1.15);
    frontFill.position.set(0, 14, 21);
    this.scene.add(frontFill);

    const ballGlint = new THREE.PointLight(0xffffff, 1.4, 38, 1.1);
    ballGlint.position.set(0, 18, 2);
    this.scene.add(ballGlint);

    // Subtle arcade room indigo/cyan ambient spill backdrop plane
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256; glowCanvas.height = 256;
    const gctx = glowCanvas.getContext('2d')!;
    const rg = gctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    rg.addColorStop(0, 'rgba(42, 128, 240, 0.52)');
    rg.addColorStop(0.55, 'rgba(20, 60, 130, 0.28)');
    rg.addColorStop(1, 'rgba(6, 13, 31, 0)');
    gctx.fillStyle = rg;
    gctx.fillRect(0, 0, 256, 256);
    const spill = new THREE.Mesh(
      new THREE.PlaneGeometry(66, 78),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(glowCanvas), transparent: true, depthWrite: false }),
    );
    spill.rotation.x = -Math.PI / 2;
    spill.position.y = -1.4;
    this.scene.add(spill);

    this.fireLight = new THREE.PointLight(0xfb923c, 0, 11, 1.5);
    this.scene.add(this.fireLight);
    this.scene.add(this.blockGroup);
  }

  setCameraPreset(preset: CameraPreset, progress = 0): void {
    this.camPreset = preset;
    this.camProgress = Math.max(0, Math.min(1, progress));
  }

  resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.width = w;
    this.height = h;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private ensureCabinet(state: FlipperState): void {
    const key = `${state.level}:${state.dailySeed}:${state.totalBlocks}`;
    if (this.builtKey === key && this.rigs) return;
    if (this.rigs) { this.scene.remove(this.rigs.root); this.rigs = null; }
    this.blockGroup.clear();
    this.blockMeshes.clear();

    this.rigs = buildCabinet3D(this.playfieldTex, state.bumpers, state.slingshots, state.flippers, state.helpers);
    this.scene.add(this.rigs.root);

    for (const b of state.blocks) {
      const col = CRYSTAL_COLORS[b.color] ?? CRYSTAL_COLORS.blue;
      const mat = new THREE.MeshStandardMaterial({
        color: col.base, emissive: col.em, emissiveIntensity: 0.42, metalness: 0.25, roughness: 0.2,
      });
      const mesh = new THREE.Mesh(this.blockGeo, mat);
      mesh.scale.set(b.w * WORLD_SCALE * 0.96, 1, b.h * WORLD_SCALE * 0.96);
      mesh.position.set(txToWx(b.x + b.w * 0.5), 0.36, tyToWz(b.y + b.h * 0.5));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.blockGroup.add(mesh);
      this.blockMeshes.set(b.id, mesh);
    }
    this.builtKey = key;
  }

  emitBlockBurst(tx: number, ty: number, color: BlockColor, _label?: string): void {
    const col = CRYSTAL_COLORS[color]?.base ?? 0x38bdf8;
    const wx = txToWx(tx);
    const wz = tyToWz(ty);
    for (let i = 0; i < 6; i++) {
      if (this.sparks.length > 72) {
        const old = this.sparks.shift()!;
        this.scene.remove(old.mesh);
      }
      const mesh = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? col : 0xffffff }));
      mesh.position.set(wx, 0.55, wz);
      const ang = (Math.PI * 2 * i) / 6 + Math.random() * 0.5;
      const spd = 3.5 + Math.random() * 5.2;
      this.scene.add(mesh);
      this.sparks.push({ mesh, vx: Math.cos(ang) * spd, vy: 4 + Math.random() * 4.5, vz: Math.sin(ang) * spd, life: 0.46, maxLife: 0.46 });
    }
    this.shakeAmp = Math.max(this.shakeAmp, 0.14);
  }

  emitSpark(tx: number, ty: number): void {
    this.emitBlockBurst(tx, ty, 'yellow');
    this.shakeAmp = Math.max(this.shakeAmp, 0.24);
  }

  private getSkinHex(skinId: BallSkinId): number {
    const spec = BALL_SKINS.find((s) => s.id === skinId) ?? BALL_SKINS[0];
    return new THREE.Color(spec.rim).getHex();
  }

  private syncBalls(state: FlipperState): void {
    const activeIds = new Set(state.balls.map((b) => b.id));
    for (const [id, mesh] of this.ballMeshes) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        this.ballMeshes.delete(id);
        const tr = this.trailMeshes.get(id);
        if (tr) { this.scene.remove(tr); this.trailMeshes.delete(id); }
      }
    }
    const isFire = state.fireballTimer > 0;
    const tint = this.getSkinHex(state.ballSkin);
    if (this.lastSkin !== state.ballSkin) this.lastSkin = state.ballSkin;
    this.fireLight.intensity = isFire && state.balls[0] ? 2.6 : 0;

    for (const ball of state.balls) {
      let mesh = this.ballMeshes.get(ball.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(ball.r * WORLD_SCALE * 1.08, 22, 18),
          new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xcbd5e1, emissiveIntensity: 0.48, metalness: 0.55, roughness: 0.06, toneMapped: false }),
        );
        const halo = new THREE.Mesh(
          new THREE.SphereGeometry(ball.r * WORLD_SCALE * 1.32, 18, 14),
          new THREE.MeshBasicMaterial({ color: 0x7dd3fc, side: THREE.BackSide, transparent: true, opacity: 0.72, toneMapped: false }),
        );
        halo.name = 'halo';
        mesh.add(halo);
        mesh.castShadow = true;
        this.scene.add(mesh);
        this.ballMeshes.set(ball.id, mesh);
      }
      const wx = txToWx(ball.x);
      const wz = tyToWz(ball.y);
      mesh.position.set(wx, ball.r * WORLD_SCALE * 1.08, wz);
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const haloMat = (mesh.getObjectByName('halo') as THREE.Mesh | undefined)?.material as THREE.MeshBasicMaterial | undefined;
      if (isFire) {
        mat.color.setHex(0xffd000);
        mat.emissive.setHex(0xff6a00);
        mat.emissiveIntensity = 1.0;
        mat.metalness = 0.05;
        mat.roughness = 0.15;
        mat.toneMapped = false;
        if (haloMat) { haloMat.color.setHex(0xff4500); haloMat.opacity = 0.85; }
        if (ball === state.balls[0]) this.fireLight.position.set(wx, 1.4, wz);
      } else {
        mat.color.setHex(state.ballSkin === 'chrome' ? 0xffffff : tint);
        mat.emissive.setHex(state.ballSkin === 'chrome' ? 0xcbd5e1 : tint);
        mat.emissiveIntensity = state.ballSkin === 'chrome' ? 0.48 : 0.34;
        mat.metalness = 0.55;
        mat.roughness = 0.06;
        mat.toneMapped = false;
        if (haloMat) { haloMat.color.setHex(state.ballSkin === 'chrome' ? 0x7dd3fc : tint); haloMat.opacity = 0.72; }
      }
      let trail = this.trailMeshes.get(ball.id);
      if (!trail) {
        trail = new THREE.Mesh(
          new THREE.SphereGeometry(ball.r * WORLD_SCALE * 0.78, 10, 10),
          new THREE.MeshBasicMaterial({ color: isFire ? 0xff8c00 : 0x38bdf8, transparent: true, opacity: isFire ? 0.65 : 0.42, toneMapped: false }),
        );
        this.scene.add(trail);
        this.trailMeshes.set(ball.id, trail);
      }
      const trMat = trail.material as THREE.MeshBasicMaterial;
      trMat.color.setHex(isFire ? 0xff8c00 : 0x38bdf8);
      trMat.opacity = isFire ? 0.65 : 0.42;
      const prev = ball.trail[Math.max(0, ball.trail.length - 3)];
      trail.visible = Boolean(prev && Math.hypot(ball.vx, ball.vy) > 90);
      if (prev) trail.position.set(txToWx(prev.x), 0.45, tyToWz(prev.y));
    }
  }

  private updateCamera(state: FlipperState, nowSec: number): void {
    const isMobile = this.width < 640;
    const bx = state.balls[0] ? txToWx(state.balls[0].x) * 0.14 : 0;
    const sx = (Math.random() - 0.5) * this.shakeAmp;
    const sy = (Math.random() - 0.5) * this.shakeAmp;

    if (this.camPreset === 'dolly') {
      const t = this.camProgress;
      this.camera.position.set(-4.2 + t * 8.4, 24.5 + Math.sin(t * Math.PI) * 5.0, 33.5 - t * 4.5);
      this.camera.lookAt(0, 0, 0.2);
    } else if (this.camPreset === 'closeup') {
      this.camera.position.set(3.2 + sx, 13.5 + sy, 23.2);
      this.camera.lookAt(1.8, 0.2, 10.6);
    } else if (this.camPreset === 'multiball') {
      this.camera.position.set(Math.sin(nowSec * 1.4) * 3.4 + sx, 31.0 + sy, 29.5);
      this.camera.lookAt(0, 0, 0.2);
    } else if (isMobile && state.mode === 'attract') {
      this.camera.position.set(0, 55.0, 45.0);
      this.camera.lookAt(0, 0, 5.2);
    } else {
      const distY = isMobile ? 48.5 : 43.0;
      const distZ = isMobile ? 40.0 : 35.2;
      this.camera.position.set(bx + sx, distY + sy, distZ);
      this.camera.lookAt(bx * 0.35, 0, isMobile ? -0.4 : 1.6);
    }
  }

  getFlipperScreenPos(side: 'left' | 'right'): { x: number; y: number } {
    if (!this.rigs) return { x: this.width * (side === 'left' ? 0.3 : 0.7), y: this.height * 0.78 };
    const p = new THREE.Vector3();
    this.rigs.flippers[side === 'left' ? 0 : 1].pivot.getWorldPosition(p);
    p.project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.width, y: (-p.y * 0.5 + 0.5) * this.height };
  }

  render(state: FlipperState, dt: number, nowSec: number): void {
    this.ensureCabinet(state);
    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 1.4);

    // Sync crystal blocks
    for (const b of state.blocks) {
      const m = this.blockMeshes.get(b.id);
      if (!m) continue;
      m.visible = b.alive;
      if (!b.alive) continue;
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = b.hitFlash > 0 ? 2.1 : 0.42;
      m.position.y = b.hitFlash > 0 ? 0.56 : 0.36;
    }

    if (this.rigs) {
      state.bumpers.forEach((bmp) => {
        const rig = this.rigs!.bumpers.get(bmp.id);
        if (!rig) return;
        const hot = bmp.flash > 0;
        rig.ringMat.emissiveIntensity = hot ? 4.2 : 1.35;
        rig.light.intensity = hot ? 5.2 : 0.5;
        rig.group.scale.setScalar(hot ? 1.12 : 1.0);
      });
      state.slingshots.forEach((sl, i) => {
        this.rigs!.slings[i].bandMat.emissiveIntensity = sl.flash > 0 ? 4.0 : 0.9;
      });
      state.flippers.forEach((fl, i) => {
        this.rigs!.flippers[i].pivot.rotation.y = -fl.angle;
      });
      state.rolloverLanes.forEach((lit, i) => {
        this.rigs!.rolloverMats[i].emissiveIntensity = lit ? 2.8 : 0.18;
        this.rigs!.rolloverMats[i].color.setHex(lit ? 0xfde047 : 0x334155);
      });
      state.helpers.forEach((h) => {
        const grp = this.rigs!.helpers.get(h.id);
        if (grp) { grp.rotation.y = nowSec * 1.8; grp.position.y = 0.72 + Math.sin(nowSec * 3.5 + h.id) * 0.12; }
      });
      this.rigs.plungerHead.position.z = tyToWz(588 + state.plungerRecoil * 16);
      this.rigs.shieldMesh.visible = state.shieldTimer > 0;
      if (state.shieldTimer > 0) this.rigs.shieldMat.emissiveIntensity = 1.6 + Math.sin(nowSec * 12) * 0.6;
    }

    this.syncBalls(state);

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vy -= 14 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.rotation.x += dt * 9;
      sp.mesh.scale.setScalar(Math.max(0.05, sp.life / sp.maxLife));
    }

    this.updateCamera(state, nowSec);
    this.renderer.render(this.scene, this.camera);
  }
}
