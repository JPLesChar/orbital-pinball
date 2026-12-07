import { soundManager } from './sound';
import { getRankForScore } from './storage';
import {
  BALL_RADIUS,
  MISSIONS,
  PLUNGER_REST_Y,
  PLUNGER_X,
  TABLE_HEIGHT,
  createBumpers,
  createFlippers,
  createPosts,
  createRolloverLanes,
  createSaucer,
  createSpinner,
  createStarRollovers,
  createTableWalls,
  createTargets,
} from './tableLayout';
import {
  Ball,
  Bumper,
  FlasherLight,
  Flipper,
  FloatingScore,
  GameState,
  MissionState,
  Particle,
  Post,
  RolloverLane,
  Saucer,
  Spinner,
  StarRollover,
  TableHUDState,
  Target,
  WallSegment,
} from './types';

const GRAVITY = 610; // Playfield slope gravity (px/s^2)
const SUB_STEPS = 10;
const MAX_SPEED = 1550;
const FLIPPER_UP_SPEED = 24; // rad/s
const FLIPPER_DOWN_SPEED = 16;

export class PinballEngine {
  public gameState: GameState = 'TITLE_MENU';
  public balls: Ball[] = [];
  public walls: WallSegment[] = createTableWalls();
  public bumpers: Bumper[] = createBumpers();
  public posts: Post[] = createPosts();
  public flippers: Flipper[] = createFlippers();
  public targets: Target[] = createTargets();
  public rollovers: RolloverLane[] = createRolloverLanes();
  public starRollovers: StarRollover[] = createStarRollovers();
  public spinner: Spinner = createSpinner();
  public saucer: Saucer = createSaucer();

  public particles: Particle[] = [];
  public floatingScores: FloatingScore[] = [];
  public flashers: FlasherLight[] = [];

  public score: number = 0;
  public ballNumber: number = 1;
  public maxBalls: number = 3;
  public extraBalls: number = 0;
  public multiplier: number = 1;
  public mission: MissionState = {
    ...MISSIONS[0],
    progress: 0,
    completedCount: 0,
  };

  public ballSaverTimer: number = 0;
  public centerPostTimer: number = 0;
  public kickbackLit: boolean = true;
  public tiltWarnings: number = 0;
  public tiltDecayTimer: number = 0;
  public isTilted: boolean = false;
  public shakeX: number = 0;
  public shakeY: number = 0;
  public shakeIntensity: number = 0;

  public skillShotLane: number = 1;
  public skillShotTimer: number = 0;
  public comboCount: number = 0;
  public comboTimer: number = 0;
  public fuelLevel: number = 100;
  public overdriveTimer: number = 0;

  public plungerPull: number = 0;
  public plungerCharging: boolean = false;

  public lastCallout: string = 'Ready for Launch';
  public calloutTimer: number = 0;
  public bonusSummary: TableHUDState['bonusSummary'] = null;
  private bonusEndTimer: number = 0;

  private nextBallId: number = 1;
  private nextScoreId: number = 1;
  private onGameOver?: (finalScore: number, missionsCompleted: number) => void;

  constructor(onGameOver?: (finalScore: number, missionsCompleted: number) => void) {
    this.onGameOver = onGameOver;
  }

  public setOnGameOver(cb: (finalScore: number, missionsCompleted: number) => void): void {
    this.onGameOver = cb;
  }

  public startNewGame(): void {
    this.walls = createTableWalls();
    this.bumpers = createBumpers();
    this.posts = createPosts();
    this.flippers = createFlippers();
    this.targets = createTargets();
    this.rollovers = createRolloverLanes();
    this.starRollovers = createStarRollovers();
    this.spinner = createSpinner();
    this.saucer = createSaucer();
    this.particles = [];
    this.floatingScores = [];
    this.flashers = [];

    this.score = 0;
    this.ballNumber = 1;
    this.extraBalls = 0;
    this.multiplier = 1;
    this.mission = {
      ...MISSIONS[0],
      progress: 0,
      completedCount: 0,
    };

    this.kickbackLit = true;
    this.tiltWarnings = 0;
    this.isTilted = false;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.fuelLevel = 100;
    this.overdriveTimer = 0;
    this.skillShotLane = 1;
    this.skillShotTimer = 0;
    this.plungerPull = 0;
    this.plungerCharging = false;
    soundManager.stopPlungerCharge();
    this.bonusSummary = null;
    this.bonusEndTimer = 0;
    this.gameState = 'PLAYING';

    this.spawnBallInShooter();
    this.triggerCallout('Ball 1 Ready — Aim Skill Shot', 3.2);
  }

  public togglePause(): void {
    if (this.gameState === 'PLAYING') {
      this.plungerCharging = false;
      soundManager.stopPlungerCharge();
      this.gameState = 'PAUSED';
    } else if (this.gameState === 'PAUSED') {
      this.gameState = 'PLAYING';
    }
  }

  private spawnBallInShooter(): void {
    this.balls = [
      {
        id: this.nextBallId++,
        x: PLUNGER_X,
        y: PLUNGER_REST_Y - BALL_RADIUS,
        vx: 0,
        vy: 0,
        radius: BALL_RADIUS,
        inShooterLane: true,
        capturedTimer: 0,
        stuckTimer: 0,
        trail: [],
      },
    ];
    this.ballSaverTimer = 0;
    this.centerPostTimer = 0;
    this.isTilted = false;
    this.tiltWarnings = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.fuelLevel = 100;
    this.overdriveTimer = 0;
    this.skillShotTimer = 0;
    this.skillShotLane = Math.floor(Math.random() * 3);
    this.plungerPull = 0;
    this.plungerCharging = false;
    soundManager.stopPlungerCharge();
  }

  private spawnMultiball(): void {
    if (this.balls.length >= 3) return;
    const extraCount = 3 - this.balls.length;
    for (let i = 0; i < extraCount; i++) {
      this.balls.push({
        id: this.nextBallId++,
        x: 130 + i * 25,
        y: 162,
        vx: 140 + i * 110,
        vy: 380 + i * 60,
        radius: BALL_RADIUS,
        inShooterLane: false,
        capturedTimer: 0,
        stuckTimer: 0,
        trail: [],
      });
    }
    this.ballSaverTimer = Math.max(this.ballSaverTimer, 12);
    this.spawnFlasher(260, 120, '#F59E0B', 220, 0.9, 0.7);
    this.spawnFlasher(130, 162, '#38BDF8', 180, 0.9, 0.6);
    this.triggerCallout('Multiball Engaged!', 3.2);
  }

  public setFlipperPressed(side: 'left' | 'right', pressed: boolean): void {
    if (this.gameState !== 'PLAYING' || this.isTilted) return;

    let changed = false;
    for (const f of this.flippers) {
      if (f.side === side && f.pressed !== pressed) {
        f.pressed = pressed;
        changed = true;
      }
    }

    if (changed) {
      soundManager.playFlipper(pressed);
      if (pressed) {
        // Classic pinball lane-change mechanic on top rollover lanes (and Skill Shot selector while waiting)
        this.shiftRolloverLights(side === 'right' ? 1 : -1);
        if (this.balls.some((b) => b.inShooterLane) && this.skillShotTimer <= 0) {
          this.skillShotLane = (this.skillShotLane + (side === 'right' ? 1 : 2)) % 3;
        }
      }
    }
  }

  private shiftRolloverLights(dir: 1 | -1): void {
    const states = this.rollovers.map((r) => r.lit);
    if (dir === 1) {
      this.rollovers[0].lit = states[2];
      this.rollovers[1].lit = states[0];
      this.rollovers[2].lit = states[1];
    } else {
      this.rollovers[0].lit = states[1];
      this.rollovers[1].lit = states[2];
      this.rollovers[2].lit = states[0];
    }
  }

  public startPlunger(): void {
    if (this.gameState !== 'PLAYING') return;
    if (this.balls.some((b) => b.inShooterLane) && !this.plungerCharging) {
      this.plungerCharging = true;
      soundManager.startPlungerCharge();
    }
  }

  public releasePlunger(): void {
    if (!this.plungerCharging) return;
    this.plungerCharging = false;

    const power = Math.max(0.28, this.plungerPull);
    const launchSpeed = 880 + power * 640 + (Math.random() * 28 - 14);
    let launched = false;

    for (const b of this.balls) {
      if (b.inShooterLane && b.y > PLUNGER_REST_Y - 40) {
        b.vy = -launchSpeed;
        b.vx = (Math.random() - 0.5) * 12;
        soundManager.playLaunch(power);
        launched = true;
        this.ballSaverTimer = 12; // 12s ball saver on fresh launch
        this.centerPostTimer = Math.max(this.centerPostTimer, 10);
        this.skillShotTimer = 4.5;
        this.spawnFlasher(486, 480, '#F59E0B', 110, 0.7, 0.45);
      }
    }
    if (!launched) {
      soundManager.stopPlungerCharge();
    }
    this.plungerPull = 0;
  }

  public setPlungerPullDirect(amount: number): void {
    if (this.gameState !== 'PLAYING') return;
    if (this.balls.some((b) => b.inShooterLane)) {
      this.plungerPull = Math.max(0, Math.min(1, amount));
    }
  }

  public nudgeTable(dir: 'left' | 'right' | 'up'): void {
    if (this.gameState !== 'PLAYING' || this.isTilted) return;
    // Do not nudge while waiting to launch in shooter lane
    if (this.balls.every((b) => b.inShooterLane)) return;

    this.tiltWarnings += 1;
    this.tiltDecayTimer = 4.5;
    this.shakeIntensity = 7;

    if (this.tiltWarnings >= 3) {
      this.isTilted = true;
      for (const f of this.flippers) f.pressed = false;
      this.triggerCallout('TILT — Flippers Locked', 3.0);
      soundManager.playTilt();
      return;
    }

    const impulseX = dir === 'left' ? -135 : dir === 'right' ? 135 : 0;
    const impulseY = dir === 'up' ? -155 : -55;

    for (const b of this.balls) {
      if (!b.inShooterLane && b.capturedTimer <= 0) {
        b.vx += impulseX;
        b.vy += impulseY;
      }
    }

    this.triggerCallout(this.tiltWarnings === 2 ? 'DANGER — Nudge Limit!' : 'Table Nudged', 1.4);
    soundManager.playFlipper(false);
  }

  public step(dt: number): void {
    if (this.gameState !== 'PLAYING') return;

    const clampedDt = Math.min(dt, 0.033);

    // Handle post-ball bonus summary delay
    if (this.bonusSummary) {
      this.bonusEndTimer -= clampedDt;
      if (this.bonusEndTimer <= 0) {
        this.bonusSummary = null;
        this.advanceToNextBall();
      }
      this.updateVisualTimers(clampedDt);
      return;
    }

    // Plunger charging (rising sci-fi turbine charge-up)
    if (this.plungerCharging) {
      this.plungerPull = Math.min(1, this.plungerPull + clampedDt * 1.15);
      soundManager.updatePlungerCharge(this.plungerPull);
    }

    // Timers
    if (this.ballSaverTimer > 0) this.ballSaverTimer = Math.max(0, this.ballSaverTimer - clampedDt);
    if (this.centerPostTimer > 0) this.centerPostTimer = Math.max(0, this.centerPostTimer - clampedDt);
    if (this.calloutTimer > 0) this.calloutTimer = Math.max(0, this.calloutTimer - clampedDt);
    if (this.skillShotTimer > 0) this.skillShotTimer = Math.max(0, this.skillShotTimer - clampedDt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - clampedDt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - clampedDt);
      if (this.comboTimer === 0) this.comboCount = 0;
    }
    if (!this.balls.every((b) => b.inShooterLane) && !this.isTilted) {
      this.fuelLevel = Math.max(0, this.fuelLevel - clampedDt * 3.2);
    }
    if (this.tiltDecayTimer > 0) {
      this.tiltDecayTimer -= clampedDt;
      if (this.tiltDecayTimer <= 0 && !this.isTilted) {
        this.tiltWarnings = Math.max(0, this.tiltWarnings - 1);
        if (this.tiltWarnings > 0) this.tiltDecayTimer = 4.5;
      }
    }

    this.updateVisualTimers(clampedDt);

    // Sub-stepped physics loop
    const subDt = clampedDt / SUB_STEPS;
    for (let s = 0; s < SUB_STEPS; s++) {
      this.stepFlippers(subDt);
      this.stepBalls(subDt);
    }

    // Trail & stuck detection + drain check
    const remainingBalls: Ball[] = [];
    for (const ball of this.balls) {
      if (ball.capturedTimer > 0) {
        ball.capturedTimer -= clampedDt;
        if (ball.capturedTimer <= 0) {
          // Kick out from hyperspace saucer
          ball.x = this.saucer.x + 12;
          ball.y = this.saucer.y + 18;
          const angle = 1.05 + (Math.random() * 0.25 - 0.12);
          const speed = 470;
          ball.vx = Math.cos(angle) * speed;
          ball.vy = Math.sin(angle) * speed;
          this.saucer.cooldown = 1.0;
          soundManager.playSaucerKick();
          this.spawnParticles(this.saucer.x, this.saucer.y, '#3B82F6', 14);
        }
        remainingBalls.push(ball);
        continue;
      }

      // Check shooter lane boundary
      ball.inShooterLane = ball.x > 468 && ball.y > 170;

      // Keep ball sitting atop plunger spring when in shooter lane
      if (ball.inShooterLane) {
        const plungerTop = PLUNGER_REST_Y + this.plungerPull * 30 - ball.radius;
        if (ball.y > plungerTop && ball.vy >= -20) {
          ball.y = plungerTop;
          ball.vy = 0;
          ball.vx *= 0.8;
        }
      }

      // Anti-stuck safeguard
      if (!ball.inShooterLane) {
        const speed = Math.hypot(ball.vx, ball.vy);
        if (speed < 18) {
          ball.stuckTimer += clampedDt;
          if (ball.stuckTimer > 2.8) {
            ball.vy -= 260;
            ball.vx += (Math.random() - 0.5) * 200;
            ball.stuckTimer = 0;
          }
        } else {
          ball.stuckTimer = 0;
        }
      }

      // Record motion trail
      ball.trail.unshift({ x: ball.x, y: ball.y });
      if (ball.trail.length > 7) ball.trail.pop();

      // Drain check
      if (ball.y > TABLE_HEIGHT - 12) {
        if (this.ballSaverTimer > 0 && !this.isTilted) {
          // Ball Saver active! Relaunch automatically
          soundManager.playSaucerKick();
          this.triggerCallout('Ball Saved!', 2.2);
          ball.x = 244;
          ball.y = 700;
          ball.vx = (Math.random() - 0.5) * 160;
          ball.vy = -840;
          ball.trail = [];
          remainingBalls.push(ball);
        } else {
          soundManager.playDrain();
        }
      } else {
        remainingBalls.push(ball);
      }
    }

    this.balls = remainingBalls;

    if (this.balls.length === 0) {
      this.handleAllBallsDrained();
    }
  }

  private updateVisualTimers(dt: number): void {
    for (const w of this.walls) {
      if (w.hitFlash && w.hitFlash > 0) w.hitFlash = Math.max(0, w.hitFlash - dt * 5);
    }
    for (const b of this.bumpers) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 5.5);
    }
    for (const t of this.targets) {
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt * 4);
    }
    for (const r of this.rollovers) {
      if (r.cooldown > 0) r.cooldown = Math.max(0, r.cooldown - dt);
    }
    for (const sr of this.starRollovers) {
      if (sr.cooldown > 0) sr.cooldown = Math.max(0, sr.cooldown - dt);
      if (sr.hitFlash > 0) sr.hitFlash = Math.max(0, sr.hitFlash - dt * 4);
    }
    if (this.saucer.cooldown > 0) this.saucer.cooldown = Math.max(0, this.saucer.cooldown - dt);
    if (this.saucer.activeGlow > 0) this.saucer.activeGlow = Math.max(0, this.saucer.activeGlow - dt * 2);

    if (this.spinner.cooldown > 0) this.spinner.cooldown = Math.max(0, this.spinner.cooldown - dt);
    if (Math.abs(this.spinner.spinVelocity) > 0.2) {
      const prevRevs = Math.floor(Math.abs(this.spinner.angle) / Math.PI);
      this.spinner.angle += this.spinner.spinVelocity * dt;
      const newRevs = Math.floor(Math.abs(this.spinner.angle) / Math.PI);
      if (newRevs > prevRevs && !this.isTilted) {
        this.addScore(250, this.spinner.cx, this.spinner.cy - 12, '#38BDF8', false);
        soundManager.playSpinner();
      }
      this.spinner.spinVelocity *= Math.pow(0.18, dt);
    } else {
      this.spinner.spinVelocity = 0;
    }

    // Shake decay
    if (this.shakeIntensity > 0.1) {
      this.shakeX = (Math.random() - 0.5) * this.shakeIntensity * 2;
      this.shakeY = (Math.random() - 0.5) * this.shakeIntensity * 2;
      this.shakeIntensity *= Math.pow(0.01, dt);
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
      this.shakeIntensity = 0;
    }

    // Particles
    this.particles = this.particles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      return p.life > 0;
    });

    // Flashers
    this.flashers = this.flashers.filter((fl) => {
      fl.life -= dt;
      return fl.life > 0;
    });

    // Floating scores
    this.floatingScores = this.floatingScores.filter((fs) => {
      fs.y -= 28 * dt;
      fs.life -= dt;
      return fs.life > 0;
    });
  }

  private stepFlippers(dt: number): void {
    for (const f of this.flippers) {
      f.prevAngle = f.angle;
      const target = f.pressed ? f.activeAngle : f.restAngle;
      const diff = target - f.angle;
      const maxDelta = (f.pressed ? FLIPPER_UP_SPEED : FLIPPER_DOWN_SPEED) * dt;

      if (Math.abs(diff) <= maxDelta) {
        f.angle = target;
      } else {
        f.angle += Math.sign(diff) * maxDelta;
      }
      f.angularVelocity = (f.angle - f.prevAngle) / dt;
    }
  }

  private stepBalls(dt: number): void {
    for (const ball of this.balls) {
      if (ball.capturedTimer > 0) continue;

      // Apply gravity & air damping
      ball.vy += GRAVITY * dt;
      ball.vx *= 1 - 0.045 * dt;
      ball.vy *= 1 - 0.045 * dt;

      // Clamp speed
      const spd = Math.hypot(ball.vx, ball.vy);
      if (spd > MAX_SPEED) {
        const s = MAX_SPEED / spd;
        ball.vx *= s;
        ball.vy *= s;
      }

      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      // 1. Walls & Slingshots
      for (const wall of this.walls) {
        this.collideBallWithWall(ball, wall);
      }

      // 2. Posts & Center Shield Post
      for (const post of this.posts) {
        const hitPost = this.collideBallWithCircle(ball, post.x, post.y, post.radius, post.restitution, 0);
        if (hitPost) {
          soundManager.playWallImpact(Math.hypot(ball.vx, ball.vy), true);
        }
      }
      if (this.centerPostTimer > 0) {
        const hitPost = this.collideBallWithCircle(ball, 244, 796, 10, 0.85, 180);
        if (hitPost) {
          soundManager.playTarget(2, 'standup', false);
          this.spawnParticles(244, 796, '#10B981', 6);
        }
      }

      // 3. Pop Bumpers
      for (const bumper of this.bumpers) {
        const hit = this.collideBallWithCircle(
          ball,
          bumper.x,
          bumper.y,
          bumper.radius,
          0.95,
          this.isTilted ? 0 : bumper.kickSpeed
        );
        if (hit && !this.isTilted) {
          bumper.hitFlash = 1;
          const pts = bumper.points * bumper.level;
          this.addScore(pts, bumper.x, bumper.y - 24, '#F59E0B');
          soundManager.playBumper(bumper.level);
          this.spawnParticles(bumper.x, bumper.y, '#F59E0B', 10);
          this.shakeIntensity = Math.max(this.shakeIntensity, 2.5);
          if (this.mission.index === 0) {
            this.advanceMission(1);
          }
        }
      }

      // 4. Flippers
      for (const f of this.flippers) {
        this.collideBallWithFlipper(ball, f);
      }

      // 5. Drop & Standup Targets
      for (const t of this.targets) {
        if (!t.active) continue;
        if (this.collideBallWithTarget(ball, t) && !this.isTilted) {
          this.handleTargetHit(t);
        }
      }

      // 6. Left Outlane Kickback
      if (this.kickbackLit && !this.isTilted && ball.x < 52 && ball.y > 690 && ball.y < 725 && ball.vy > 0) {
        ball.vy = -820;
        ball.vx = 45;
        this.kickbackLit = false;
        soundManager.playSaucerKick();
        this.triggerCallout('Kickback Fired!', 2.0);
        this.addScore(1500, ball.x, ball.y, '#10B981');
        this.spawnParticles(37, 705, '#10B981', 12);
      }

      // 7. Rollover Lanes + Skill Shot
      for (let i = 0; i < this.rollovers.length; i++) {
        const lane = this.rollovers[i];
        if (lane.cooldown <= 0 && Math.hypot(ball.x - lane.x, ball.y - lane.y) < lane.radius + ball.radius * 0.4) {
          lane.cooldown = 0.6;
          if (!this.isTilted) {
            this.refillFuel(15);
            const hitSkillShot = this.skillShotTimer > 0 && i === this.skillShotLane;
            if (hitSkillShot) {
              this.skillShotTimer = 0;
              this.addScore(15000, lane.x, lane.y + 18, '#FDE047');
              this.spawnFlasher(lane.x, lane.y, '#F59E0B', 190, 0.95, 0.55);
              this.spawnParticles(lane.x, lane.y, '#FDE047', 16);
              this.triggerCallout('SKILL SHOT! +15,000', 2.8);
              soundManager.playSkillShot();
            }

            const wasLit = lane.lit;
            lane.lit = true;
            const litCount = this.rollovers.filter((r) => r.lit).length;
            const setCompleted = litCount === this.rollovers.length;
            if (!hitSkillShot) {
              soundManager.playTarget(Math.max(0, litCount - 1), 'rollover', setCompleted);
            }
            this.addScore(wasLit ? 300 : 1000, lane.x, lane.y, '#F59E0B');
            if (setCompleted) {
              this.multiplier = Math.min(10, this.multiplier + 1);
              for (const r of this.rollovers) r.lit = false;
              for (const b of this.bumpers) b.level = Math.min(4, b.level + 1);
              this.spawnFlasher(244, 120, '#F59E0B', 180, 0.85, 0.5);
              this.triggerCallout(`Bonus Multiplier ${this.multiplier}X!`, 2.5);
            }
          }
        }
      }

      // 7b. Weapon Star Rollovers (LASER / PLASMA -> Overdrive 2X)
      for (let srIdx = 0; srIdx < this.starRollovers.length; srIdx++) {
        const sr = this.starRollovers[srIdx];
        if (sr.cooldown <= 0 && Math.hypot(ball.x - sr.x, ball.y - sr.y) < sr.radius + ball.radius * 0.4) {
          sr.cooldown = 0.7;
          if (!this.isTilted) {
            sr.lit = true;
            sr.hitFlash = 1;
            this.refillFuel(12);
            this.addScore(1500, sr.x, sr.y - 16, '#38BDF8');
            this.spawnFlasher(sr.x, sr.y, '#38BDF8', 110, 0.75, 0.35);

            const litStars = this.starRollovers.filter((item) => item.lit).length;
            const setCompleted = litStars === this.starRollovers.length;
            soundManager.playTarget(litStars, 'rollover', setCompleted);

            if (setCompleted) {
              for (const item of this.starRollovers) item.lit = false;
              this.overdriveTimer = 12;
              this.addScore(10000, 244, 415, '#38BDF8');
              this.spawnFlasher(244, 415, '#38BDF8', 240, 0.95, 0.65);
              this.triggerCallout('Weapon Overdrive 2X (12s)!', 3.0);
            }
          }
        }
      }

      // 8. Spinner Gate
      if (
        this.spinner.cooldown <= 0 &&
        ball.x >= this.spinner.x1 &&
        ball.x <= this.spinner.x2 &&
        Math.abs(ball.y - this.spinner.cy) < ball.radius + 4
      ) {
        this.spinner.cooldown = 0.18;
        const speed = Math.hypot(ball.vx, ball.vy);
        this.spinner.spinVelocity = Math.min(42, Math.max(12, speed / 22));
        if (!this.isTilted) {
          this.refillFuel(10);
          this.registerComboShot('Orbit Spinner', this.spinner.cx, this.spinner.cy, '#38BDF8');
        }
        if (this.mission.index === 3 && !this.isTilted) {
          this.advanceMission(1);
        }
      }

      // 9. Hyperspace Wormhole Saucer
      if (
        this.saucer.cooldown <= 0 &&
        !this.isTilted &&
        Math.hypot(ball.x - this.saucer.x, ball.y - this.saucer.y) < this.saucer.radius
      ) {
        ball.x = this.saucer.x;
        ball.y = this.saucer.y;
        ball.vx = 0;
        ball.vy = 0;
        ball.capturedTimer = 0.65;
        this.saucer.activeGlow = 1;
        this.refillFuel(40);
        this.spawnFlasher(this.saucer.x, this.saucer.y, '#3B82F6', 175, 0.95, 0.6);
        soundManager.playSaucerCapture();
        this.addScore(5000, this.saucer.x, this.saucer.y - 20, '#38BDF8');
        this.registerComboShot('Wormhole', this.saucer.x, this.saucer.y, '#38BDF8');

        if (this.mission.index === 1 || this.mission.index === 3) {
          this.advanceMission(2);
        } else {
          this.triggerCallout('Wormhole Bonus +5,000', 2.0);
        }
      }
    }

    // 10. Ball-to-Ball Collisions (Multiball)
    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i];
        const b = this.balls[j];
        if (a.capturedTimer > 0 || b.capturedTimer > 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius;
        if (dist > 0 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const restitution = 0.88;
            const impulse = -(1 + restitution) * velAlongNormal * 0.5;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;
            soundManager.playBallCollision(Math.abs(velAlongNormal));
          }
        }
      }
    }
  }

  private collideBallWithWall(ball: Ball, wall: WallSegment): void {
    const abx = wall.x2 - wall.x1;
    const aby = wall.y2 - wall.y1;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq === 0) return;

    const apx = ball.x - wall.x1;
    const apy = ball.y - wall.y1;
    const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq));
    const cx = wall.x1 + t * abx;
    const cy = wall.y1 + t * aby;

    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = ball.radius + wall.thickness;

    if (dist >= minDist || dist === 0) return;

    const nx = dx / dist;
    const ny = dy / dist;

    // One-way gate check: only block if ball is on the front side (aligned with oneWayNormal)
    if (wall.isOneWay && wall.oneWayNormalX !== undefined && wall.oneWayNormalY !== undefined) {
      const sideDot = nx * wall.oneWayNormalX + ny * wall.oneWayNormalY;
      if (sideDot <= 0) return;
      const velDot = ball.vx * wall.oneWayNormalX + ball.vy * wall.oneWayNormalY;
      if (velDot >= 0) return;
    }

    // Separate
    const overlap = minDist - dist;
    ball.x += nx * overlap;
    ball.y += ny * overlap;

    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= (1 + wall.restitution) * vn * nx;
      ball.vy -= (1 + wall.restitution) * vn * ny;

      let triggeredSling = false;
      if (wall.isSlingshot && wall.kickSpeed && !this.isTilted) {
        // Kick outward along face normal if hitting diagonal face
        const faceSign = wall.isSlingshot === 'left' ? (nx > 0.2 ? 1 : 0) : nx < -0.2 ? 1 : 0;
        if (faceSign > 0) {
          triggeredSling = true;
          ball.vx = nx * wall.kickSpeed + (wall.isSlingshot === 'left' ? 75 : -75);
          ball.vy = ny * wall.kickSpeed - 120;
          wall.hitFlash = 1;
          soundManager.playSlingshot();
          this.addScore(350, cx, cy, '#F59E0B');
          this.spawnParticles(cx, cy, '#F59E0B', 8);
        }
      }

      if (!triggeredSling && !ball.inShooterLane) {
        const isMetal = Boolean(wall.isOneWay || wall.color === '#94A3B8' || wall.color === '#64748B');
        soundManager.playWallImpact(Math.abs(vn), isMetal);
      }
    }
  }

  private collideBallWithCircle(
    ball: Ball,
    cx: number,
    cy: number,
    radius: number,
    restitution: number,
    kickSpeed: number
  ): boolean {
    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = ball.radius + radius;

    if (dist >= minDist || dist === 0) return false;

    const nx = dx / dist;
    const ny = dy / dist;

    ball.x = cx + nx * minDist;
    ball.y = cy + ny * minDist;

    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      if (kickSpeed > 0) {
        ball.vx = nx * kickSpeed;
        ball.vy = ny * kickSpeed;
      } else {
        ball.vx -= (1 + restitution) * vn * nx;
        ball.vy -= (1 + restitution) * vn * ny;
      }
      return true;
    }
    return false;
  }

  private collideBallWithFlipper(ball: Ball, f: Flipper): void {
    const tipX = f.px + Math.cos(f.angle) * f.length;
    const tipY = f.py + Math.sin(f.angle) * f.length;

    const abx = tipX - f.px;
    const aby = tipY - f.py;
    const abLenSq = abx * abx + aby * aby;
    const apx = ball.x - f.px;
    const apy = ball.y - f.py;
    const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq));

    const cx = f.px + t * abx;
    const cy = f.py + t * aby;
    const localRadius = f.baseRadius + (f.tipRadius - f.baseRadius) * t;

    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = ball.radius + localRadius;

    if (dist >= minDist || dist === 0) return;

    const nx = dx / dist;
    const ny = dy / dist;

    // Push ball outside capsule
    ball.x = cx + nx * minDist;
    ball.y = cy + ny * minDist;

    // Surface velocity of flipper contact point: v = omega x r
    const rx = cx - f.px;
    const ry = cy - f.py;
    const surfVx = -f.angularVelocity * ry;
    const surfVy = f.angularVelocity * rx;

    const relVx = ball.vx - surfVx;
    const relVy = ball.vy - surfVy;
    const relVn = relVx * nx + relVy * ny;

    if (relVn < 0) {
      const restitution = Math.abs(f.angularVelocity) > 1 ? 0.65 : 0.35;
      ball.vx -= (1 + restitution) * relVn * nx;
      ball.vy -= (1 + restitution) * relVn * ny;

      // Extra upward crispness on active swing
      if (Math.abs(f.angularVelocity) > 2) {
        ball.vx += surfVx * 0.25;
        ball.vy += surfVy * 0.25;
      }

      if (Math.abs(relVn) > 135) {
        soundManager.playWallImpact(Math.abs(relVn), false);
      }
    }
  }

  private collideBallWithTarget(ball: Ball, target: Target): boolean {
    const abx = target.x2 - target.x1;
    const aby = target.y2 - target.y1;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq === 0) return false;

    const apx = ball.x - target.x1;
    const apy = ball.y - target.y1;
    const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq));
    const cx = target.x1 + t * abx;
    const cy = target.y1 + t * aby;

    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = ball.radius + 4;

    if (dist >= minDist || dist === 0) return false;

    const nx = dx / dist;
    const ny = dy / dist;
    ball.x = cx + nx * minDist;
    ball.y = cy + ny * minDist;

    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= 1.65 * vn * nx;
      ball.vy -= 1.65 * vn * ny;
      return true;
    }
    return false;
  }

  private handleTargetHit(t: Target): void {
    t.hitFlash = 1;
    const cx = (t.x1 + t.x2) * 0.5;
    const cy = (t.y1 + t.y2) * 0.5;

    if (t.bank === 'dropLeft') {
      t.active = false;
      this.refillFuel(18);
      const drops = this.targets.filter((item) => item.bank === 'dropLeft');
      const clearedCount = drops.filter((d) => !d.active).length;
      const allCleared = clearedCount === drops.length;

      soundManager.playTarget(Math.max(0, clearedCount - 1), 'drop', allCleared);
      this.addScore(t.points, cx, cy, '#EF4444');
      this.registerComboShot('Drop Target', cx, cy, '#EF4444');
      this.spawnParticles(cx, cy, '#EF4444', 10);
      this.spawnFlasher(cx, cy, '#EF4444', 95, 0.7, 0.3);

      if (this.mission.index === 1) {
        this.advanceMission(1);
      }

      if (allCleared) {
        // Bank cleared! Relight kickback & award bonus, reset drop targets after short burst
        this.kickbackLit = true;
        this.addScore(10000, cx, cy - 20, '#10B981');
        this.spawnFlasher(cx, cy, '#10B981', 170, 0.9, 0.55);
        this.triggerCallout('Drop Bank Cleared — Kickback Lit!', 2.5);
        setTimeout(() => {
          for (const d of drops) d.active = true;
          if (this.gameState === 'PLAYING') {
            soundManager.playDropBankReset();
          }
        }, 1200);
      }
    } else if (t.bank === 'shieldRight') {
      const wasLit = t.lit;
      t.lit = true;
      this.refillFuel(18);
      const shields = this.targets.filter((item) => item.bank === 'shieldRight');
      const litCount = shields.filter((s) => s.lit).length;
      const allShieldsLit = litCount === shields.length;

      soundManager.playTarget(Math.max(0, litCount - 1), 'standup', allShieldsLit);
      this.addScore(wasLit ? 500 : t.points, cx, cy, '#3B82F6');
      this.registerComboShot('Shield Bank', cx, cy, '#3B82F6');
      this.spawnParticles(cx, cy, '#3B82F6', 9);
      this.spawnFlasher(cx, cy, '#3B82F6', 95, 0.7, 0.3);

      if (!wasLit && this.mission.index === 2) {
        this.advanceMission(1);
      }

      if (allShieldsLit) {
        for (const s of shields) s.lit = false;
        this.centerPostTimer = 18;
        this.addScore(8000, cx, cy - 20, '#10B981');
        this.spawnFlasher(244, 796, '#10B981', 160, 0.9, 0.55);
        this.triggerCallout('Center Shield Active (18s)!', 2.6);
      }
    } else if (t.bank === 'fuelTop') {
      this.refillFuel(35);
      soundManager.playTarget(2, 'fuel', false);
      this.addScore(t.points, cx, cy, '#10B981');
      this.registerComboShot('Fuel Cell', cx, cy, '#10B981');
      this.spawnParticles(cx, cy, '#10B981', 12);
      this.spawnFlasher(cx, cy, '#10B981', 130, 0.85, 0.4);
      this.triggerCallout('Fuel Cells Replenished!', 2.0);
    }
  }

  private advanceMission(amount: number): void {
    this.mission.progress += amount;
    if (this.mission.progress >= this.mission.goal) {
      const completed = this.mission.completedCount + 1;
      const bonus = 25000 * completed;
      this.score += bonus;
      this.spawnFlasher(65, 75, '#F59E0B', 200, 1, 0.7);
      this.spawnFlasher(455, 75, '#F59E0B', 200, 1, 0.7);
      this.triggerCallout(`Mission Complete! +${bonus.toLocaleString()}`, 3.2);

      // Every 2nd mission triggers Multiball or Extra Ball
      if (completed % 2 === 1) {
        soundManager.playMissionComplete();
        this.spawnMultiball();
      } else {
        this.extraBalls += 1;
        soundManager.playExtraBall();
        this.triggerCallout('Extra Ball Awarded!', 3.2);
      }

      const nextIdx = (this.mission.index + 1) % MISSIONS.length;
      this.mission = {
        ...MISSIONS[nextIdx],
        progress: 0,
        completedCount: completed,
      };
    }
  }

  private handleAllBallsDrained(): void {
    if (this.isTilted) {
      this.triggerCallout('Ball Lost — TILT Penalty', 2.4);
      this.advanceToNextBall();
      return;
    }

    const baseBonus = (this.mission.completedCount * 5000 + 2000) * (this.ballNumber);
    const total = baseBonus * this.multiplier;
    this.score += total;
    this.bonusSummary = {
      baseBonus,
      multiplier: this.multiplier,
      total,
    };
    this.bonusEndTimer = 2.0;
  }

  private advanceToNextBall(): void {
    if (this.extraBalls > 0) {
      this.extraBalls -= 1;
      this.kickbackLit = true;
      this.spawnBallInShooter();
      this.triggerCallout('Shoot Extra Ball!', 2.6);
      return;
    }

    if (this.ballNumber < this.maxBalls) {
      this.ballNumber += 1;
      this.multiplier = 1;
      this.kickbackLit = true;
      for (const r of this.rollovers) r.lit = false;
      this.spawnBallInShooter();
      this.triggerCallout(`Ball ${this.ballNumber} Ready`, 2.6);
    } else {
      this.gameState = 'GAME_OVER';
      this.triggerCallout('Game Over', 4.0);
      if (this.onGameOver) {
        this.onGameOver(this.score, this.mission.completedCount);
      }
    }
  }

  private refillFuel(amount: number): void {
    this.fuelLevel = Math.min(100, this.fuelLevel + amount);
  }

  private registerComboShot(label: string, x: number, y: number, color: string): void {
    this.comboCount += 1;
    this.comboTimer = 5.5;
    if (this.comboCount >= 2) {
      const bonus = this.comboCount * 1000;
      this.addScore(bonus, x, y - 22, '#FDE047');
      this.triggerCallout(`${this.comboCount}X Combo — ${label}!`, 2.0);
      soundManager.playCombo(this.comboCount);
      this.spawnFlasher(x, y, color, 115, 0.65, 0.3);
    }
  }

  private spawnFlasher(
    x: number,
    y: number,
    color: string,
    radius: number,
    intensity: number,
    duration: number
  ): void {
    this.flashers.push({
      x,
      y,
      color,
      radius,
      intensity,
      life: duration,
      maxLife: duration,
    });
  }

  private addScore(basePoints: number, x: number, y: number, color: string, showPopup: boolean = true): void {
    if (this.isTilted) return;
    const overdriveFactor = this.overdriveTimer > 0 ? 2 : 1;
    const fuelFactor = this.fuelLevel > 0 ? 1.25 : 1;
    const earned = Math.round(basePoints * this.multiplier * overdriveFactor * fuelFactor);
    this.score += earned;
    if (showPopup) {
      this.floatingScores.push({
        id: this.nextScoreId++,
        x,
        y,
        text: `+${earned.toLocaleString()}`,
        color,
        life: 0.75,
        maxLife: 0.75,
      });
    }
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 60 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        radius: 1.8 + Math.random() * 2,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  private triggerCallout(msg: string, duration: number): void {
    this.lastCallout = msg;
    this.calloutTimer = duration;
  }

  public getHUDState(): TableHUDState {
    return {
      gameState: this.gameState,
      score: this.score,
      ballNumber: this.ballNumber,
      maxBalls: this.maxBalls,
      extraBalls: this.extraBalls,
      multiplier: this.multiplier,
      rank: getRankForScore(this.score, this.mission.completedCount),
      mission: { ...this.mission },
      ballSaverTimer: this.ballSaverTimer,
      centerPostTimer: this.centerPostTimer,
      kickbackLit: this.kickbackLit,
      tiltWarnings: this.tiltWarnings,
      isTilted: this.isTilted,
      plungerPull: this.plungerPull,
      ballInShooter: this.balls.some((b) => b.inShooterLane),
      activeBallsCount: this.balls.length,
      skillShotLane: this.skillShotLane,
      skillShotActive: this.skillShotTimer > 0,
      comboCount: this.comboCount,
      comboTimer: this.comboTimer,
      fuelLevel: this.fuelLevel,
      overdriveTimer: this.overdriveTimer,
      lastCallout: this.lastCallout,
      calloutTimer: this.calloutTimer,
      bonusSummary: this.bonusSummary,
    };
  }
}
