import * as THREE from 'three';
import { DOME_TOP, TABLE_H, TABLE_W, WALL_LEFT, WALL_RIGHT } from '../game/levels';
import { ROLLOVER_X, ROLLOVER_Y } from '../game/spaceCadet';
import { SHIELD_LINE_Y } from '../game/physics';
import type { Bumper, Flipper, HelperNode, Slingshot } from '../game/types';

export const WORLD_SCALE = 0.05;
export function txToWx(tx: number): number { return (tx - TABLE_W * 0.5) * WORLD_SCALE; }
export function tyToWz(ty: number): number { return (ty - TABLE_H * 0.5) * WORLD_SCALE; }

export interface BumperRig {
  group: THREE.Group;
  ringMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
}

export interface SlingRig {
  bandMat: THREE.MeshStandardMaterial;
}

export interface FlipperRig {
  pivot: THREE.Group;
}

export interface TableRigs {
  root: THREE.Group;
  bumpers: Map<number, BumperRig>;
  slings: [SlingRig, SlingRig];
  flippers: [FlipperRig, FlipperRig];
  rolloverMats: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  helpers: Map<number, THREE.Group>;
  plungerHead: THREE.Mesh;
  plungerSpring: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  shieldMat: THREE.MeshStandardMaterial;
}

function addWallRail(
  parent: THREE.Group,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  height: number,
  thick: number,
  mat: THREE.Material,
): void {
  const dx = bx - ax;
  const dz = by - ay;
  const len = Math.hypot(dx, dz) * WORLD_SCALE;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, height, thick), mat);
  mesh.position.set(txToWx((ax + bx) * 0.5), height * 0.5, tyToWz((ay + by) * 0.5));
  mesh.rotation.y = -Math.atan2(dz, dx);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function buildWireRamp(parent: THREE.Group, chromeMat: THREE.Material): void {
  const pts = [
    new THREE.Vector3(txToWx(48), 0.7, tyToWz(465)),
    new THREE.Vector3(txToWx(34), 2.1, tyToWz(285)),
    new THREE.Vector3(txToWx(52), 2.55, tyToWz(130)),
    new THREE.Vector3(txToWx(124), 2.15, tyToWz(44)),
    new THREE.Vector3(txToWx(212), 1.45, tyToWz(44)),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const railOffsets = [-0.28, 0.28];
  for (const off of railOffsets) {
    const shifted = pts.map((p) => new THREE.Vector3(p.x + off, p.y, p.z + off * 0.2));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(shifted), 32, 0.08, 8, false), chromeMat);
    mesh.castShadow = true;
    parent.add(mesh);
  }
  const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.9, roughness: 0.25 });
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.4 });
  [0.2, 0.5, 0.8].forEach((t) => {
    const p = curve.getPoint(t);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, p.y, 10), postMat);
    post.position.set(p.x, p.y * 0.5, p.z);
    parent.add(post);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), beaconMat);
    cap.position.set(p.x, p.y + 0.12, p.z);
    parent.add(cap);
  // Grounded entry mounting bracket & funnel post at lower-left wire ramp start
  const entryP = new THREE.Vector3(txToWx(48), 0.7, tyToWz(465));
  const entryPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.72, 12), postMat);
  entryPost.position.set(entryP.x, 0.36, entryP.z);
  parent.add(entryPost);
  const entryLip = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.24, 0.42),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.85, metalness: 0.65, roughness: 0.22 }),
  );
  entryLip.position.set(entryP.x, 0.14, entryP.z + 0.14);
  parent.add(entryLip);
  // Descending catch funnel + anchor post so wire ramp connects cleanly to deck
  });
  const exitP = new THREE.Vector3(txToWx(212), 1.45, tyToWz(44));
  const dropPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, exitP.y, 12), postMat);
  dropPost.position.set(exitP.x, exitP.y * 0.5, exitP.z);
  parent.add(dropPost);
  const catchCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.36, 0.42, 16),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.75, metalness: 0.7, roughness: 0.2 }),
  );
  catchCup.position.set(exitP.x, 0.21, exitP.z);
  parent.add(catchCup);
  const endArch = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 8, 16, Math.PI), chromeMat);
  endArch.position.set(exitP.x, exitP.y, exitP.z);
  parent.add(endArch);
}

function buildSlingshotMesh(parent: THREE.Group, s: Slingshot, chromeMat: THREE.Material): SlingRig {
  const shiftY = -46;
  const ax = s.ax;
  const ay = s.ay + shiftY;
  const bx = s.bx;
  const by = s.by + shiftY;
  const outerX = s.side === 'left' ? 48 : 352;
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 1.85, roughness: 0.2, metalness: 0.2 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, emissive: 0x0c2340, emissiveIntensity: 0.65, metalness: 0.72, roughness: 0.28 });

  const shape = new THREE.Shape();
  shape.moveTo(txToWx(ax), -tyToWz(ay));
  shape.lineTo(txToWx(bx), -tyToWz(by));
  shape.lineTo(txToWx(outerX), -tyToWz(by));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.68, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 });
  geo.rotateX(-Math.PI / 2);
  const body = new THREE.Mesh(geo, baseMat);
  body.position.y = 0.08;
  body.castShadow = true;
  parent.add(body);

  addWallRail(parent, ax, ay, bx, by, 0.92, 0.26, bandMat);
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 1.35 });
  for (const [px, py] of [[ax, ay], [bx, by], [outerX, by]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.0, 12), chromeMat);
    post.position.set(txToWx(px), 0.5, tyToWz(py));
    post.castShadow = true;
    parent.add(post);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), capMat);
    tip.position.set(txToWx(px), 1.06, tyToWz(py));
    parent.add(tip);
  }
  return { bandMat };
}

function buildFlipperRig(parent: THREE.Group, f: Flipper, chromeMat: THREE.Material): FlipperRig {
  const pivot = new THREE.Group();
  pivot.position.set(txToWx(f.pivotX), 0.48, tyToWz(f.pivotY));
  const len = f.length * WORLD_SCALE;
  const r0 = f.radius * WORLD_SCALE * 1.15;
  const r1 = f.radius * WORLD_SCALE * 0.7;

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r0, r0 * 1.05, 0.85, 18), chromeMat);
  hub.castShadow = true;
  pivot.add(hub);

  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0xff5a3c, emissive: 0xc22719, emissiveIntensity: 0.42, roughness: 0.32, metalness: 0.25,
  });
  const bodyShape = new THREE.Shape();
  bodyShape.absarc(0, 0, r0, Math.PI * 0.5, Math.PI * 1.5, false);
  bodyShape.lineTo(len, -r1);
  bodyShape.absarc(len, 0, r1, -Math.PI * 0.5, Math.PI * 0.5, false);
  bodyShape.closePath();
  const geo = new THREE.ExtrudeGeometry(bodyShape, { depth: 0.7, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 2 });
  geo.rotateX(-Math.PI / 2);
  const blade = new THREE.Mesh(geo, rubberMat);
  blade.position.y = -0.35;
  blade.castShadow = true;
  pivot.add(blade);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(len * 0.86, 0.14, r0 * 0.55), chromeMat);
  spine.position.set(len * 0.46, 0.44, 0);
  pivot.add(spine);

  parent.add(pivot);
  return { pivot };
}

function buildBumperRig(parent: THREE.Group, b: Bumper, chromeMat: THREE.Material): BumperRig {
  const group = new THREE.Group();
  group.position.set(txToWx(b.x), 0, tyToWz(b.y));
  const rad = b.r * WORLD_SCALE;

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(rad * 1.05, rad * 1.18, 0.42, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.28 }),
  );
  base.position.y = 0.21;
  base.castShadow = true;
  group.add(base);

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xff4d8d, emissive: 0xf43f5e, emissiveIntensity: 2.0, roughness: 0.18, metalness: 0.2, toneMapped: false,
  });
  const deckPool = new THREE.Mesh(
    new THREE.CircleGeometry(rad * 1.65, 24),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false }),
  );
  deckPool.rotation.x = -Math.PI / 2;
  deckPool.position.y = 0.03;
  group.add(deckPool);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.96, 0.16, 12, 24), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.58;
  group.add(ring);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.88, rad * 1.08, 0.42, 24), chromeMat);
  cap.position.y = 0.92;
  cap.castShadow = true;
  group.add(cap);

  const jewel = new THREE.Mesh(
    new THREE.CylinderGeometry(rad * 0.54, rad * 0.62, 0.16, 18),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.1 }),
  );
  jewel.position.y = 1.16;
  group.add(jewel);

  const light = new THREE.PointLight(0xf43f5e, 0.5, 6.5, 1.5);
  light.position.set(0, 1.8, 0);
  group.add(light);

  parent.add(group);
  return { group, ringMat, light };
}

function buildHelperMesh(parent: THREE.Group, h: HelperNode): THREE.Group {
  const g = new THREE.Group();
  g.position.set(txToWx(h.x), 0.72, tyToWz(h.y));
  const color = h.kind === 'flower' ? 0x34d399 : h.kind === 'mushroom' ? 0xfb7185 : 0xfbbf24;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.11, 10, 20),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.95, metalness: 0.6, roughness: 0.2 }),
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: color, emissiveIntensity: 0.75, metalness: 0.85, roughness: 0.15 }),
  );
  g.add(core);
  parent.add(g);
  return g;
}

export function buildCabinet3D(
  playfieldTex: THREE.CanvasTexture,
  bumpers: Bumper[],
  slingshots: [Slingshot, Slingshot],
  flippers: [Flipper, Flipper],
  helpers: HelperNode[],
): TableRigs {
  const root = new THREE.Group();
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0x334155, emissiveIntensity: 0.45, metalness: 0.92, roughness: 0.14 });
  const gunmetalMat = new THREE.MeshStandardMaterial({ color: 0x243b63, emissive: 0x0b1630, emissiveIntensity: 0.35, metalness: 0.72, roughness: 0.3 });
  const neonCyanMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 1.55 });

  // Deck surface
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(TABLE_W * WORLD_SCALE, 0.4, TABLE_H * WORLD_SCALE),
    new THREE.MeshStandardMaterial({ map: playfieldTex, metalness: 0.42, roughness: 0.28 }),
  );
  deck.position.y = -0.2;
  deck.receiveShadow = true;
  root.add(deck);

  // Outer gunmetal cabinet walls & glowing cyan top-edge rim trim so walls pop off backdrop
  const cabH = 1.65;
  addWallRail(root, 4, 0, 4, TABLE_H, cabH, 1.45, gunmetalMat);
  addWallRail(root, TABLE_W - 4, 0, TABLE_W - 4, TABLE_H, cabH, 1.45, gunmetalMat);
  addWallRail(root, 0, 8, TABLE_W, 8, cabH, 1.5, gunmetalMat);
  addWallRail(root, 0, TABLE_H - 4, TABLE_W, TABLE_H - 4, cabH * 0.72, 1.5, gunmetalMat);

  const rimTrimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false });
  const topTrim = (ax: number, ay: number, bx: number, by: number, y: number) => {
    const len = Math.hypot(bx - ax, by - ay) * WORLD_SCALE;
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.24), rimTrimMat);
    m.position.set(txToWx((ax + bx) * 0.5), y, tyToWz((ay + by) * 0.5));
    m.rotation.y = -Math.atan2(by - ay, bx - ax);
    root.add(m);
  };
  topTrim(4, 0, 4, TABLE_H, cabH + 0.06);
  topTrim(TABLE_W - 4, 0, TABLE_W - 4, TABLE_H, cabH + 0.06);
  topTrim(0, 8, TABLE_W, 8, cabH + 0.06);
  topTrim(0, TABLE_H - 4, TABLE_W, TABLE_H - 4, cabH * 0.72 + 0.06);

  addWallRail(root, WALL_LEFT, 96, WALL_LEFT, TABLE_H - 48, 0.45, 0.22, neonCyanMat);
  addWallRail(root, WALL_RIGHT, 96, WALL_RIGHT, TABLE_H - 48, 0.45, 0.22, neonCyanMat);
  // Corner domes anchored flush to outer walls & lower funnel rails
  addWallRail(root, WALL_LEFT - 10, 96, 86, DOME_TOP - 8, 1.25, 0.48, chromeMat);
  addWallRail(root, WALL_RIGHT + 10, 96, 314, DOME_TOP - 8, 1.25, 0.48, chromeMat);
  addWallRail(root, WALL_LEFT, 514, 122, 578, 0.92, 0.42, chromeMat);
  addWallRail(root, WALL_RIGHT - 28, 514, 278, 578, 0.92, 0.42, chromeMat);

  buildWireRamp(root, chromeMat);

  // Shooter-lane divider wall enclosing brass plunger chute on lower right
  addWallRail(root, 344, 512, 344, 658, 1.05, 0.34, chromeMat);
  const plungerSpring = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 2.2, 10),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.45, metalness: 0.9, roughness: 0.22 }),
  );
  plungerSpring.rotation.x = Math.PI / 2;
  plungerSpring.position.set(txToWx(362), 0.45, tyToWz(615));
  root.add(plungerSpring);
  const plungerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.34, 14), chromeMat);
  plungerHead.rotation.x = Math.PI / 2;
  plungerHead.position.set(txToWx(362), 0.45, tyToWz(588));
  root.add(plungerHead);

  // Top 3 Rollover Multiplier Lanes
  const rolloverMats = ROLLOVER_X.map((rx) => {
    const mat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x0ea5e9, emissiveIntensity: 0.18, roughness: 0.25 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.12, 18), mat);
    disc.position.set(txToWx(rx), 0.06, tyToWz(ROLLOVER_Y));
    root.add(disc);
    return mat;
  }) as [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  [124, 174, 226, 276].forEach((dx) => addWallRail(root, dx, 54, dx, 100, 0.85, 0.22, chromeMat));

  // High-visibility plasma Drain Shield clamped strictly left of shooter-lane divider (x: 26..338)
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.8, transparent: true, opacity: 0.92,
  });
  const shieldSpan = (338 - 26) * WORLD_SCALE;
  const shieldMesh = new THREE.Mesh(new THREE.BoxGeometry(shieldSpan, 0.54, 0.52), shieldMat);
  shieldMesh.position.set(txToWx((26 + 338) * 0.5), 0.52, tyToWz(SHIELD_LINE_Y - 18));
  shieldMesh.visible = false;
  root.add(shieldMesh);

  const bumperMap = new Map<number, BumperRig>();
  for (const b of bumpers) bumperMap.set(b.id, buildBumperRig(root, b, chromeMat));
  const slingRigs: [SlingRig, SlingRig] = [
    buildSlingshotMesh(root, slingshots[0], chromeMat),
    buildSlingshotMesh(root, slingshots[1], chromeMat),
  ];
  const flipperRigs: [FlipperRig, FlipperRig] = [
    buildFlipperRig(root, flippers[0], chromeMat),
    buildFlipperRig(root, flippers[1], chromeMat),
  ];
  const helperMap = new Map<number, THREE.Group>();
  for (const h of helpers) helperMap.set(h.id, buildHelperMesh(root, h));

  return { root, bumpers: bumperMap, slings: slingRigs, flippers: flipperRigs, rolloverMats, helpers: helperMap, plungerHead, plungerSpring, shieldMesh, shieldMat };
}
