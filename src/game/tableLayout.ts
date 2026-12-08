import { Bumper, Flipper, MissionState, Post, RolloverLane, Saucer, Spinner, StarRollover, Target, WallSegment } from './types';

export const TABLE_WIDTH = 520;
export const TABLE_HEIGHT = 860;
export const BALL_RADIUS = 10.5;
export const PLUNGER_X = 486;
export const PLUNGER_REST_Y = 795;

export const MISSIONS: Omit<MissionState, 'progress' | 'completedCount'>[] = [
  {
    index: 0,
    name: 'Orbital Launch',
    objective: 'Hit Pop Bumpers 8 times',
    goal: 8,
  },
  {
    index: 1,
    name: 'Reactor Fueling',
    objective: 'Drop 3 Left Targets & Enter Wormhole',
    goal: 4,
  },
  {
    index: 2,
    name: 'Shield Calibration',
    objective: 'Light 3 Right Shield Targets',
    goal: 3,
  },
  {
    index: 3,
    name: 'Hyperspace Jump',
    objective: 'Spin Left Orbit & Enter Wormhole',
    goal: 3,
  },
];

export function createTableWalls(): WallSegment[] {
  const walls: WallSegment[] = [];

  // 1. Top Arch (elliptical curve from shooter right x=504,y=200 over top to x=20,y=200)
  const archCx = 262;
  const archCy = 200;
  const archRx = 242;
  const archRy = 172;
  const steps = 32;
  for (let i = 0; i < steps; i++) {
    const a1 = (-Math.PI * i) / steps;
    const a2 = (-Math.PI * (i + 1)) / steps;
    walls.push({
      x1: archCx + archRx * Math.cos(a1),
      y1: archCy + archRy * Math.sin(a1),
      x2: archCx + archRx * Math.cos(a2),
      y2: archCy + archRy * Math.sin(a2),
      thickness: 3,
      restitution: 0.55,
      color: '#334155',
    });
  }

  // 2. Shooter Lane outer right wall & bottom
  walls.push(
    { x1: 504, y1: 200, x2: 504, y2: 832, thickness: 3, restitution: 0.4, color: '#334155' },
    { x1: 468, y1: 832, x2: 504, y2: 832, thickness: 3, restitution: 0.2, color: '#475569' },
    // Shooter inner divider wall
    { x1: 468, y1: 175, x2: 468, y2: 832, thickness: 3, restitution: 0.45, color: '#475569' },
    // One-way gate at top of shooter lane (blocks ball from re-entering shooter lane from playfield)
    {
      x1: 468,
      y1: 175,
      x2: 492,
      y2: 112,
      thickness: 2,
      restitution: 0.5,
      color: '#F59E0B',
      isOneWay: true,
      oneWayNormalX: -0.935,
      oneWayNormalY: 0.355,
    }
  );

  // 3. Left outer wall & drain funnel
  walls.push(
    { x1: 20, y1: 200, x2: 20, y2: 735, thickness: 3, restitution: 0.5, color: '#334155' },
    { x1: 20, y1: 735, x2: 136, y2: 832, thickness: 3, restitution: 0.4, color: '#334155' },
    { x1: 136, y1: 832, x2: 136, y2: 870, thickness: 3, restitution: 0.2, color: '#1E293B' }
  );

  // 4. Right lower drain funnel (below right outlane)
  walls.push(
    { x1: 468, y1: 735, x2: 352, y2: 832, thickness: 3, restitution: 0.4, color: '#334155' },
    { x1: 352, y1: 832, x2: 352, y2: 870, thickness: 3, restitution: 0.2, color: '#1E293B' }
  );

  // 5. Top Rollover Lane Dividers (3 lanes: O-R-B)
  walls.push(
    { x1: 180, y1: 92, x2: 180, y2: 148, thickness: 2.5, restitution: 0.55, color: '#64748B' },
    { x1: 222, y1: 88, x2: 222, y2: 148, thickness: 2.5, restitution: 0.55, color: '#64748B' },
    { x1: 266, y1: 88, x2: 266, y2: 148, thickness: 2.5, restitution: 0.55, color: '#64748B' },
    { x1: 308, y1: 92, x2: 308, y2: 148, thickness: 2.5, restitution: 0.55, color: '#64748B' }
  );

  // 6. Left Orbit Inner Guide Wall + Drop Target Backing
  walls.push(
    { x1: 74, y1: 175, x2: 74, y2: 232, thickness: 3, restitution: 0.55, color: '#475569' },
    { x1: 74, y1: 232, x2: 90, y2: 352, thickness: 3, restitution: 0.55, color: '#475569' },
    // Small curved bottom return tip on orbit inner wall
    { x1: 90, y1: 352, x2: 74, y2: 368, thickness: 2.5, restitution: 0.5, color: '#475569' },
    { x1: 74, y1: 368, x2: 74, y2: 232, thickness: 2.5, restitution: 0.5, color: '#475569' }
  );

  // 7. Upper-Right Mini-Flipper Feed Guide
  walls.push(
    { x1: 468, y1: 318, x2: 424, y2: 354, thickness: 3, restitution: 0.45, color: '#64748B' },
    // Right Shield Target backing wall
    { x1: 460, y1: 412, x2: 446, y2: 520, thickness: 3, restitution: 0.5, color: '#475569' },
    { x1: 460, y1: 412, x2: 468, y2: 412, thickness: 2.5, restitution: 0.4, color: '#475569' },
    { x1: 446, y1: 520, x2: 468, y2: 528, thickness: 2.5, restitution: 0.4, color: '#475569' }
  );

  // 8. Left & Right Inlane / Outlane Dividers
  walls.push(
    { x1: 54, y1: 595, x2: 54, y2: 694, thickness: 2.5, restitution: 0.5, color: '#64748B' },
    { x1: 54, y1: 694, x2: 150, y2: 748, thickness: 2.5, restitution: 0.35, color: '#94A3B8' },
    { x1: 434, y1: 595, x2: 434, y2: 694, thickness: 2.5, restitution: 0.5, color: '#64748B' },
    { x1: 434, y1: 694, x2: 338, y2: 748, thickness: 2.5, restitution: 0.35, color: '#94A3B8' }
  );

  // 9. Left Slingshot Triangle (diagonal kicker face + side/bottom walls)
  walls.push(
    {
      x1: 88,
      y1: 554,
      x2: 144,
      y2: 694,
      thickness: 3,
      restitution: 0.85,
      color: '#F59E0B',
      isSlingshot: 'left',
      kickSpeed: 510,
      hitFlash: 0,
    },
    { x1: 88, y1: 554, x2: 88, y2: 666, thickness: 2.5, restitution: 0.5, color: '#475569' },
    { x1: 88, y1: 666, x2: 144, y2: 694, thickness: 2.5, restitution: 0.5, color: '#475569' }
  );

  // 10. Right Slingshot Triangle
  walls.push(
    {
      x1: 400,
      y1: 554,
      x2: 344,
      y2: 694,
      thickness: 3,
      restitution: 0.85,
      color: '#F59E0B',
      isSlingshot: 'right',
      kickSpeed: 510,
      hitFlash: 0,
    },
    { x1: 400, y1: 554, x2: 400, y2: 666, thickness: 2.5, restitution: 0.5, color: '#475569' },
    { x1: 400, y1: 666, x2: 344, y2: 694, thickness: 2.5, restitution: 0.5, color: '#475569' }
  );

  // 11. Small outer-wall rubber nubs above side outlanes (leaves 40px entrance so balls sometimes split into outlanes)
  walls.push(
    { x1: 20, y1: 540, x2: 25, y2: 556, thickness: 2.5, restitution: 0.65, color: '#475569' },
    { x1: 25, y1: 556, x2: 20, y2: 568, thickness: 2.5, restitution: 0.65, color: '#475569' },
    { x1: 468, y1: 540, x2: 463, y2: 556, thickness: 2.5, restitution: 0.65, color: '#475569' },
    { x1: 463, y1: 556, x2: 468, y2: 568, thickness: 2.5, restitution: 0.65, color: '#475569' }
  );

  // 12. Upper-Right Fuel Cell Target Backing Island
  walls.push(
    { x1: 374, y1: 208, x2: 400, y2: 244, thickness: 2.5, restitution: 0.5, color: '#475569' },
    { x1: 400, y1: 244, x2: 404, y2: 210, thickness: 2.5, restitution: 0.5, color: '#475569' },
    { x1: 404, y1: 210, x2: 374, y2: 208, thickness: 2.5, restitution: 0.5, color: '#475569' }
  );

  return walls;
}

export function createBumpers(): Bumper[] {
  return [
    { id: 'bumper-tl', x: 196, y: 232, radius: 22, kickSpeed: 460, points: 500, level: 1, hitFlash: 0 },
    { id: 'bumper-tr', x: 292, y: 232, radius: 22, kickSpeed: 460, points: 500, level: 1, hitFlash: 0 },
    { id: 'bumper-bc', x: 244, y: 304, radius: 24, kickSpeed: 490, points: 750, level: 1, hitFlash: 0 },
  ];
}

export function createPosts(): Post[] {
  return [
    { x: 54, y: 595, radius: 5.5, restitution: 0.75, color: '#CBD5E1' },
    { x: 434, y: 595, radius: 5.5, restitution: 0.75, color: '#CBD5E1' },
    { x: 88, y: 554, radius: 5, restitution: 0.75, color: '#F59E0B' },
    { x: 400, y: 554, radius: 5, restitution: 0.75, color: '#F59E0B' },
    { x: 180, y: 92, radius: 4, restitution: 0.75, color: '#94A3B8' },
    { x: 222, y: 88, radius: 4, restitution: 0.75, color: '#94A3B8' },
    { x: 266, y: 88, radius: 4, restitution: 0.75, color: '#94A3B8' },
    { x: 308, y: 92, radius: 4, restitution: 0.75, color: '#94A3B8' },
  ];
}

export function createFlippers(): Flipper[] {
  return [
    {
      id: 'left',
      side: 'left',
      px: 150,
      py: 748,
      length: 72,
      baseRadius: 10,
      tipRadius: 6,
      restAngle: 0.47,
      activeAngle: -0.56,
      angle: 0.47,
      prevAngle: 0.47,
      angularVelocity: 0,
      pressed: false,
    },
    {
      id: 'right',
      side: 'right',
      px: 338,
      py: 748,
      length: 72,
      baseRadius: 10,
      tipRadius: 6,
      restAngle: Math.PI - 0.47,
      activeAngle: Math.PI + 0.56,
      angle: Math.PI - 0.47,
      prevAngle: Math.PI - 0.47,
      angularVelocity: 0,
      pressed: false,
    },
    {
      id: 'upperRight',
      side: 'right',
      px: 424,
      py: 354,
      length: 55,
      baseRadius: 8.5,
      tipRadius: 5.5,
      restAngle: Math.PI - 0.48,
      activeAngle: Math.PI + 0.54,
      angle: Math.PI - 0.48,
      prevAngle: Math.PI - 0.48,
      angularVelocity: 0,
      pressed: false,
    },
  ];
}

export function createTargets(): Target[] {
  // Left 3-bank Drop Targets along (76, 238) -> (91, 344) facing playfield right
  const dropTargets: Target[] = [];
  for (let i = 0; i < 3; i++) {
    const t1 = i / 3;
    const t2 = (i + 0.85) / 3;
    const x1 = 77 + (92 - 77) * t1;
    const y1 = 236 + (344 - 236) * t1;
    const x2 = 77 + (92 - 77) * t2;
    const y2 = 236 + (344 - 236) * t2;
    dropTargets.push({
      id: `drop-${i}`,
      bank: 'dropLeft',
      x1,
      y1,
      x2,
      y2,
      nx: 0.99,
      ny: -0.14,
      active: true,
      lit: false,
      hitFlash: 0,
      points: 1200,
    });
  }

  // Right 3-bank Shield Standup Targets along (458, 418) -> (444, 514) facing playfield left
  const shieldTargets: Target[] = [];
  for (let i = 0; i < 3; i++) {
    const t1 = i / 3;
    const t2 = (i + 0.85) / 3;
    const x1 = 456 + (443 - 456) * t1;
    const y1 = 418 + (514 - 418) * t1;
    const x2 = 456 + (443 - 456) * t2;
    const y2 = 418 + (514 - 418) * t2;
    shieldTargets.push({
      id: `shield-${i}`,
      bank: 'shieldRight',
      x1,
      y1,
      x2,
      y2,
      nx: -0.99,
      ny: -0.13,
      active: true,
      lit: false,
      hitFlash: 0,
      points: 1000,
    });
  }

  const fuelTarget: Target = {
    id: 'fuel-0',
    bank: 'fuelTop',
    x1: 371,
    y1: 212,
    x2: 396,
    y2: 246,
    nx: -0.8,
    ny: 0.6,
    active: true,
    lit: false,
    hitFlash: 0,
    points: 2500,
  };

  return [...dropTargets, ...shieldTargets, fuelTarget];
}

export function createStarRollovers(): StarRollover[] {
  return [
    { id: 'star-laser', label: 'LSR', x: 154, y: 416, radius: 13, lit: false, cooldown: 0, hitFlash: 0 },
    { id: 'star-plasma', label: 'PLS', x: 334, y: 416, radius: 13, lit: false, cooldown: 0, hitFlash: 0 },
  ];
}

export function createRolloverLanes(): RolloverLane[] {
  return [
    { id: 'lane-0', label: 'O', x: 201, y: 120, radius: 13, lit: false, cooldown: 0 },
    { id: 'lane-1', label: 'R', x: 244, y: 120, radius: 13, lit: false, cooldown: 0 },
    { id: 'lane-2', label: 'B', x: 287, y: 120, radius: 13, lit: false, cooldown: 0 },
  ];
}

export function createSpinner(): Spinner {
  return {
    x1: 24,
    y1: 258,
    x2: 70,
    y2: 258,
    cx: 47,
    cy: 258,
    angle: 0,
    spinVelocity: 0,
    cooldown: 0,
  };
}

export function createSaucer(): Saucer {
  return {
    x: 130,
    y: 162,
    radius: 17,
    cooldown: 0,
    activeGlow: 0,
  };
}
