export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type RankTitle =
  | 'Cadet'
  | 'Ensign'
  | 'Lieutenant'
  | 'Captain'
  | 'Commander'
  | 'Admiral'
  | 'Fleet Marshal';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  inShooterLane: boolean;
  capturedTimer: number; // > 0 when held in hyperspace saucer
  stuckTimer: number;
  trail: Vec2[];
}

export interface WallSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
  restitution: number;
  color?: string;
  isOneWay?: boolean;
  oneWayNormalX?: number;
  oneWayNormalY?: number;
  isSlingshot?: 'left' | 'right';
  kickSpeed?: number;
  hitFlash?: number;
}

export interface Bumper {
  id: string;
  x: number;
  y: number;
  radius: number;
  kickSpeed: number;
  points: number;
  level: number; // 1..4
  hitFlash: number;
}

export interface Post {
  x: number;
  y: number;
  radius: number;
  restitution: number;
  color?: string;
}

export interface Flipper {
  id: 'left' | 'right' | 'upperRight';
  side: 'left' | 'right';
  px: number;
  py: number;
  length: number;
  baseRadius: number;
  tipRadius: number;
  restAngle: number;
  activeAngle: number;
  angle: number;
  prevAngle: number;
  angularVelocity: number;
  pressed: boolean;
}

export interface Target {
  id: string;
  bank: 'dropLeft' | 'shieldRight' | 'fuelTop';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  nx: number;
  ny: number;
  active: boolean; // false if dropped
  lit: boolean; // true if hit in standup bank
  hitFlash: number;
  points: number;
}

export interface RolloverLane {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  lit: boolean;
  cooldown: number;
}

export interface StarRollover {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  lit: boolean;
  cooldown: number;
  hitFlash: number;
}

export interface FlasherLight {
  x: number;
  y: number;
  color: string;
  radius: number;
  intensity: number;
  life: number;
  maxLife: number;
}

export interface Spinner {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  angle: number;
  spinVelocity: number;
  cooldown: number;
}

export interface Saucer {
  x: number;
  y: number;
  radius: number;
  cooldown: number;
  activeGlow: number;
}

export interface FloatingScore {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  radius: number;
  life: number;
  maxLife: number;
}

export interface MissionState {
  index: number;
  name: string;
  objective: string;
  progress: number;
  goal: number;
  completedCount: number;
}

export interface TableHUDState {
  gameState: GameState;
  score: number;
  ballNumber: number;
  maxBalls: number;
  extraBalls: number;
  multiplier: number;
  rank: RankTitle;
  mission: MissionState;
  ballSaverTimer: number;
  centerPostTimer: number;
  kickbackLit: boolean;
  tiltWarnings: number;
  isTilted: boolean;
  plungerPull: number; // 0..1
  ballInShooter: boolean;
  activeBallsCount: number;
  skillShotLane: number;
  skillShotActive: boolean;
  comboCount: number;
  comboTimer: number;
  fuelLevel: number;
  overdriveTimer: number;
  lastCallout: string;
  calloutTimer: number;
  bonusSummary: {
    baseBonus: number;
    multiplier: number;
    total: number;
  } | null;
}

export interface HighScoreEntry {
  id: string;
  initials: string;
  score: number;
  rank: RankTitle;
  missionsCompleted: number;
  date: string;
  isHouseDefault?: boolean;
}
