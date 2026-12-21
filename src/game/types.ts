export type BlockColor =
  | 'pink'
  | 'purple'
  | 'yellow'
  | 'blue'
  | 'orange'
  | 'mint'
  | 'red'
  | 'cream'
  | 'dark';

export type HelperKind = 'flower' | 'mushroom' | 'bee';
export type BallSkinId = 'chrome' | 'sakura' | 'solar' | 'emerald' | 'royal';
export type BoostKind = 'multiball' | 'fireball' | 'shield';
export type GameMode = 'attract' | 'playing' | 'revive_offer' | 'level_clear' | 'summary';

export interface PixelBlock {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  color: BlockColor;
  hp: number;
  alive: boolean;
  hitFlash: number;
}

export interface Bumper {
  id: number;
  x: number;
  y: number;
  r: number;
  flash: number;
}

export interface HelperNode {
  id: number;
  kind: HelperKind;
  x: number;
  y: number;
  r: number;
  cooldown: number;
  flash: number;
}

export interface Pinball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  isMini: boolean;
  trail: Array<{ x: number; y: number }>;
  alive: boolean;
}

export interface DartProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export interface HomingBee {
  x: number;
  y: number;
  targetId: number;
  life: number;
  wingPhase: number;
}

export interface Flipper {
  side: 'left' | 'right';
  pivotX: number;
  pivotY: number;
  length: number;
  radius: number;
  angle: number;
  restAngle: number;
  activeAngle: number;
  angularVel: number;
}

export interface Slingshot {
  side: 'left' | 'right';
  ax: number;
  ay: number;
  bx: number;
  by: number;
  kickX: number;
  kickY: number;
  flash: number;
}

export interface FlipperInput {
  leftHeld: boolean;
  rightHeld: boolean;
}

export type FlipperEvent =
  | { kind: 'launch' }
  | { kind: 'flip'; side: 'left' | 'right' }
  | { kind: 'block_hit'; x: number; y: number; color: BlockColor; combo: number; broken: boolean }
  | { kind: 'bumper_hit'; x: number; y: number }
  | { kind: 'slingshot_hit'; x: number; y: number; side: 'left' | 'right' }
  | { kind: 'rollover_hit'; index: number; x: number; y: number }
  | { kind: 'multiplier_up'; mult: number }
  | { kind: 'helper_hit'; kindType: HelperKind; x: number; y: number }
  | { kind: 'shield_bounce'; x: number; y: number }
  | { kind: 'drain'; ballsLeft: number }
  | { kind: 'boost'; boost: BoostKind }
  | { kind: 'revive' }
  | { kind: 'level_clear'; level: number; rewardCoins: number };

export interface LevelSpec {
  level: number;
  name: string;
  tag: string;
  rewardCoins: number;
  freeMultiball: number;
  freeFireball: number;
  freeShield: number;
  isDailyChallenge?: boolean;
}

export interface FlipperState {
  mode: GameMode;
  level: number;
  levelName: string;
  levelTag: string;
  dailySeed: string;
  isDailyChallenge: boolean;
  attemptNumber: number;
  blocks: PixelBlock[];
  totalBlocks: number;
  brokenBlocks: number;
  bumpers: Bumper[];
  slingshots: [Slingshot, Slingshot];
  rolloverLanes: [boolean, boolean, boolean];
  rolloverCooldowns: [number, number, number];
  scoreMultiplier: 1 | 2 | 4 | 8;
  plungerRecoil: number;
  helpers: HelperNode[];
  balls: Pinball[];
  darts: DartProjectile[];
  bees: HomingBee[];
  flippers: [Flipper, Flipper];
  ballsLeft: number;
  awaitingLaunch: boolean;
  aimAngle: number;
  fireballTimer: number;
  shieldTimer: number;
  idleSinceHit: number;
  nextEntityId: number;
  score: number;
  combo: number;
  maxCombo: number;
  coinsEarned: number;
  coinsDoubled: boolean;
  reviveUsed: boolean;
  freeMultiball: number;
  freeFireball: number;
  freeShield: number;
  paused: boolean;
  ballSkin: BallSkinId;
  feedbackText: string;
  feedbackKind: 'match' | 'boost' | 'warn' | 'clear' | '';
  feedbackTimer: number;
  events: FlipperEvent[];
}
