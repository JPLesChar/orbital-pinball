import { PinballEngine } from './physics';
import { PLUNGER_REST_Y, PLUNGER_X, TABLE_HEIGHT, TABLE_WIDTH } from './tableLayout';

const BUMPER_COLORS = ['#F59E0B', '#EF4444', '#10B981', '#3B82F6'];

// Pre-computed subtle starfield positions (deterministic, zero runtime flicker)
const STARS = Array.from({ length: 48 }, (_, i) => ({
  x: ((i * 137.5) % 440) + 24,
  y: ((i * 223.7) % 760) + 40,
  r: (i % 3) * 0.5 + 0.6,
  alpha: 0.12 + (i % 5) * 0.04,
}));

export function renderPinballTable(
  ctx: CanvasRenderingContext2D,
  engine: PinballEngine,
  timeSec: number
): void {
  ctx.save();

  // Table nudge / bumper impact shake
  ctx.translate(engine.shakeX, engine.shakeY);

  // 1. Playfield Base Surface
  const bgGrad = ctx.createLinearGradient(0, 0, 0, TABLE_HEIGHT);
  bgGrad.addColorStop(0, '#0B1220');
  bgGrad.addColorStop(0.5, '#0F182B');
  bgGrad.addColorStop(1, '#090E1A');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

  // Subtle starfield dots
  for (const s of STARS) {
    ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Playfield Deck Artwork (Orbital Rings, Chevron Guides & Inserts)
  drawDeckArtwork(ctx, engine, timeSec);

  // 3. Shooter Lane Track & Plunger Assembly
  drawPlungerAndLane(ctx, engine);

  // 4. Rollover Lanes (O-R-B)
  for (const lane of engine.rollovers) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(lane.x, lane.y, lane.radius, 0, Math.PI * 2);
    ctx.fillStyle = lane.lit ? 'rgba(245, 158, 11, 0.25)' : 'rgba(30, 41, 59, 0.7)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = lane.lit ? '#F59E0B' : '#475569';
    ctx.stroke();

    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = lane.lit ? '#FDE68A' : '#64748B';
    ctx.fillText(lane.label, lane.x, lane.y + 1);
    ctx.restore();
  }

  // 5. Hyperspace Wormhole Saucer
  drawSaucer(ctx, engine, timeSec);

  // 6. Left Orbit Mechanical Spinner
  drawSpinner(ctx, engine);

  // 7. Slingshot Triangle Bodies (drawn beneath rails)
  drawSlingshotBodies(ctx, engine);

  // 8. Center Drain Shield Post (when active)
  if (engine.centerPostTimer > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 8);
    ctx.save();
    ctx.beginPath();
    ctx.arc(244, 796, 13, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(16, 185, 129, ${0.18 + pulse * 0.22})`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(244, 796, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#10B981';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#A7F3D0';
    ctx.stroke();
    ctx.restore();
  }

  // 9. Walls, Rails & One-Way Gate
  for (const wall of engine.walls) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wall.x1, wall.y1);
    ctx.lineTo(wall.x2, wall.y2);

    if (wall.isOneWay) {
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#F59E0B';
    } else if (wall.isSlingshot) {
      ctx.lineWidth = wall.thickness * 2;
      ctx.strokeStyle = wall.hitFlash && wall.hitFlash > 0 ? '#FEF3C7' : '#F59E0B';
    } else {
      ctx.lineWidth = wall.thickness * 2;
      ctx.strokeStyle = wall.color || '#475569';
    }
    ctx.stroke();
    ctx.restore();
  }

  // 10. Drop & Standup Targets
  for (const t of engine.targets) {
    if (!t.active) {
      // Subtle recessed slot for dropped target
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(t.x1, t.y1);
      ctx.lineTo(t.x2, t.y2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
      ctx.stroke();
      ctx.restore();
      continue;
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.lineWidth = 6;
    if (t.bank === 'dropLeft') {
      ctx.strokeStyle = t.hitFlash > 0 ? '#FFFFFF' : '#EF4444';
    } else {
      ctx.strokeStyle = t.hitFlash > 0 ? '#FFFFFF' : t.lit ? '#60A5FA' : '#1E3A8A';
    }
    ctx.stroke();

    // Inner bright core on lit targets
    if (t.bank === 'shieldRight' && t.lit) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#DBEAFE';
      ctx.stroke();
    }
    ctx.restore();
  }

  // 11. Posts
  for (const post of engine.posts) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(post.x, post.y, post.radius, 0, Math.PI * 2);
    ctx.fillStyle = post.color || '#94A3B8';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#0F172A';
    ctx.stroke();
    ctx.restore();
  }

  // 12. Pop Bumpers
  for (const bumper of engine.bumpers) {
    const baseColor = BUMPER_COLORS[(bumper.level - 1) % BUMPER_COLORS.length];
    const scale = 1 + bumper.hitFlash * 0.14;

    ctx.save();
    ctx.translate(bumper.x, bumper.y);
    ctx.scale(scale, scale);

    // Hit flash shockwave ring
    if (bumper.hitFlash > 0.05) {
      ctx.beginPath();
      ctx.arc(0, 0, bumper.radius + (1 - bumper.hitFlash) * 18, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(245, 158, 11, ${bumper.hitFlash * 0.7})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Outer rubber ring
    ctx.beginPath();
    ctx.arc(0, 0, bumper.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = bumper.hitFlash > 0.2 ? '#FEF3C7' : baseColor;
    ctx.stroke();

    // Inner glowing dome
    ctx.beginPath();
    ctx.arc(0, 0, bumper.radius * 0.56, 0, Math.PI * 2);
    ctx.fillStyle = bumper.hitFlash > 0.2 ? '#FFFFFF' : baseColor;
    ctx.fill();

    // Center cap star/numeral
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#090D16';
    ctx.fillText(`L${bumper.level}`, 0, 1);

    ctx.restore();
  }

  // 13. Flippers
  for (const f of engine.flippers) {
    drawFlipper(ctx, f.px, f.py, f.angle, f.length, f.baseRadius, f.tipRadius, engine.isTilted);
  }

  // 14. Pinballs (with motion trail + metallic shader)
  for (const ball of engine.balls) {
    if (ball.capturedTimer > 0) continue;

    // Motion trail
    for (let i = ball.trail.length - 1; i >= 0; i--) {
      const pt = ball.trail[i];
      const alpha = ((ball.trail.length - i) / ball.trail.length) * 0.16;
      const r = ball.radius * (1 - i * 0.08);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(148, 163, 184, ${alpha})`;
      ctx.fill();
    }

    // Drop shadow
    ctx.beginPath();
    ctx.arc(ball.x + 2.5, ball.y + 3.5, ball.radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();

    // Steel sphere gradient
    const ballGrad = ctx.createRadialGradient(
      ball.x - ball.radius * 0.35,
      ball.y - ball.radius * 0.35,
      ball.radius * 0.1,
      ball.x,
      ball.y,
      ball.radius
    );
    ballGrad.addColorStop(0, '#FFFFFF');
    ballGrad.addColorStop(0.35, '#CBD5E1');
    ballGrad.addColorStop(0.8, '#64748B');
    ballGrad.addColorStop(1, '#1E293B');

    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fillStyle = ballGrad;
    ctx.fill();

    // Specular glint
    ctx.beginPath();
    ctx.arc(ball.x - ball.radius * 0.32, ball.y - ball.radius * 0.32, ball.radius * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fill();
  }

  // 15. Particles & Floating Score Popups
  for (const p of engine.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const fs of engine.floatingScores) {
    const alpha = Math.min(1, (fs.life / fs.maxLife) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#090D16';
    ctx.fillText(fs.text, fs.x + 1, fs.y + 1);
    ctx.fillStyle = fs.color;
    ctx.fillText(fs.text, fs.x, fs.y);
    ctx.restore();
  }

  // 16. Subtle Glass Reflection Sheen across top corner
  const glassGrad = ctx.createLinearGradient(0, 0, TABLE_WIDTH, TABLE_HEIGHT * 0.55);
  glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.035)');
  glassGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.008)');
  glassGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glassGrad;
  ctx.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

  ctx.restore();
}

function drawDeckArtwork(ctx: CanvasRenderingContext2D, engine: PinballEngine, timeSec: number): void {
  ctx.save();

  // Center tactical orbital emblem
  const cx = 244;
  const cy = 485;
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.18)';
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshair ticks
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
    ctx.lineTo(cx + Math.cos(a) * 96, cy + Math.sin(a) * 96);
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
    ctx.stroke();
  }

  // Center Multiplier Medallion
  ctx.beginPath();
  ctx.arc(cx, cy, 28, 0, Math.PI * 2);
  ctx.fillStyle = engine.multiplier > 1 ? 'rgba(245, 158, 11, 0.18)' : 'rgba(15, 23, 42, 0.8)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = engine.multiplier > 1 ? '#F59E0B' : '#334155';
  ctx.stroke();

  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = engine.multiplier > 1 ? '#FCD34D' : '#64748B';
  ctx.fillText(`${engine.multiplier}X`, cx, cy + 1);

  // Orbit & Wormhole directional lane arrows
  ctx.font = '600 10px "Barlow Condensed", sans-serif';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.fillText('ORBIT', 47, 392);
  ctx.fillText('WORMHOLE', 130, 206);
  ctx.fillText('DROP BANK', 124, 305);
  ctx.fillText('SHIELD', 410, 470);

  // Kickback insert in left outlane (x=37, y=700)
  ctx.save();
  ctx.beginPath();
  ctx.arc(37, 682, 10, 0, Math.PI * 2);
  ctx.fillStyle = engine.kickbackLit ? 'rgba(16, 185, 129, 0.25)' : 'rgba(30, 41, 59, 0.5)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = engine.kickbackLit ? '#10B981' : '#334155';
  ctx.stroke();
  ctx.font = '700 8px "JetBrains Mono", monospace';
  ctx.fillStyle = engine.kickbackLit ? '#6EE7B7' : '#475569';
  ctx.fillText('KICK', 37, 683);
  ctx.restore();

  // Ball Saver / Shield indicator between flippers
  const saverActive = engine.ballSaverTimer > 0;
  const blink = saverActive ? (engine.ballSaverTimer < 3.5 ? Math.sin(timeSec * 16) > 0 : true) : false;
  ctx.save();
  ctx.beginPath();
  ctx.arc(244, 725, 16, 0, Math.PI * 2);
  ctx.fillStyle = blink ? 'rgba(16, 185, 129, 0.22)' : 'rgba(15, 23, 42, 0.7)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = blink ? '#10B981' : '#334155';
  ctx.stroke();
  ctx.font = '700 8px "JetBrains Mono", monospace';
  ctx.fillStyle = blink ? '#A7F3D0' : '#475569';
  ctx.fillText('SAVE', 244, 726);
  ctx.restore();

  // TILT Overlay Banner inside playfield if tilted
  if (engine.isTilted) {
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
    ctx.fillRect(20, 440, 448, 80);
    ctx.font = '700 42px "Barlow Condensed", sans-serif';
    ctx.fillStyle = '#EF4444';
    ctx.fillText('TILT', 244, 482);
    ctx.restore();
  }

  ctx.restore();
}

function drawPlungerAndLane(ctx: CanvasRenderingContext2D, engine: PinballEngine): void {
  ctx.save();
  // Subtle recessed shooter lane background
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(469, 175, 34, 657);

  // Plunger rod & spring
  const headY = PLUNGER_REST_Y + engine.plungerPull * 30;
  const bottomY = 830;

  // Coiled spring zig-zag
  ctx.beginPath();
  const coils = 7;
  const springSpan = Math.max(4, bottomY - headY - 6);
  for (let i = 0; i <= coils; i++) {
    const sy = headY + 6 + (springSpan * i) / coils;
    const sx = PLUNGER_X + (i % 2 === 0 ? -7 : 7);
    if (i === 0) ctx.moveTo(PLUNGER_X, headY + 6);
    else ctx.lineTo(sx, sy);
  }
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Plunger tip cap
  ctx.fillStyle = engine.plungerPull > 0.1 ? '#F59E0B' : '#CBD5E1';
  ctx.fillRect(PLUNGER_X - 11, headY, 22, 7);
  ctx.restore();
}

function drawSaucer(ctx: CanvasRenderingContext2D, engine: PinballEngine, timeSec: number): void {
  const { x, y, radius, activeGlow } = engine.saucer;
  ctx.save();
  ctx.translate(x, y);

  // Outer rotating orbital arcs
  ctx.rotate(timeSec * 1.4);
  ctx.strokeStyle = activeGlow > 0.1 ? '#93C5FD' : '#3B82F6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 3, 0, Math.PI * 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius + 3, Math.PI, Math.PI * 1.7);
  ctx.stroke();

  // Dark vortex core
  ctx.beginPath();
  ctx.arc(0, 0, radius - 2, 0, Math.PI * 2);
  ctx.fillStyle = activeGlow > 0.1 ? '#1D4ED8' : '#090D16';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#60A5FA';
  ctx.stroke();

  ctx.restore();
}

function drawSpinner(ctx: CanvasRenderingContext2D, engine: PinballEngine): void {
  const { x1, x2, cy, angle } = engine.spinner;
  const scaleY = Math.cos(angle);
  ctx.save();
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x1, cy);
  ctx.lineTo(x2, cy);
  ctx.stroke();

  // Spinning rectangular plate
  ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
  const h = Math.max(2, Math.abs(scaleY) * 10);
  ctx.fillRect(x1 + 6, cy - h / 2, x2 - x1 - 12, h);
  ctx.restore();
}

function drawSlingshotBodies(ctx: CanvasRenderingContext2D, engine: PinballEngine): void {
  const leftFace = engine.walls.find((w) => w.isSlingshot === 'left');
  const rightFace = engine.walls.find((w) => w.isSlingshot === 'right');

  // Left triangle fill
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(88, 554);
  ctx.lineTo(144, 694);
  ctx.lineTo(88, 666);
  ctx.closePath();
  ctx.fillStyle = leftFace?.hitFlash && leftFace.hitFlash > 0 ? 'rgba(245, 158, 11, 0.35)' : 'rgba(30, 41, 59, 0.85)';
  ctx.fill();

  // Right triangle fill
  ctx.beginPath();
  ctx.moveTo(400, 554);
  ctx.lineTo(344, 694);
  ctx.lineTo(400, 666);
  ctx.closePath();
  ctx.fillStyle = rightFace?.hitFlash && rightFace.hitFlash > 0 ? 'rgba(245, 158, 11, 0.35)' : 'rgba(30, 41, 59, 0.85)';
  ctx.fill();
  ctx.restore();
}

function drawFlipper(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  angle: number,
  length: number,
  baseR: number,
  tipR: number,
  isTilted: boolean
): void {
  const tipX = px + Math.cos(angle) * length;
  const tipY = py + Math.sin(angle) * length;
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);

  ctx.save();
  // Subtle drop shadow
  ctx.beginPath();
  ctx.moveTo(px + nx * baseR, py + ny * baseR + 3);
  ctx.lineTo(tipX + nx * tipR, tipY + ny * tipR + 3);
  ctx.arc(tipX, tipY + 3, tipR, angle + Math.PI / 2, angle - Math.PI / 2, true);
  ctx.lineTo(px - nx * baseR, py - ny * baseR + 3);
  ctx.arc(px, py + 3, baseR, angle - Math.PI / 2, angle + Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fill();

  // Outer rubber sleeve
  ctx.beginPath();
  ctx.moveTo(px + nx * baseR, py + ny * baseR);
  ctx.lineTo(tipX + nx * tipR, tipY + ny * tipR);
  ctx.arc(tipX, tipY, tipR, angle + Math.PI / 2, angle - Math.PI / 2, true);
  ctx.lineTo(px - nx * baseR, py - ny * baseR);
  ctx.arc(px, py, baseR, angle - Math.PI / 2, angle + Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = isTilted ? '#475569' : '#F59E0B';
  ctx.fill();

  // Inner metallic bat core
  const innerBase = baseR * 0.6;
  const innerTip = tipR * 0.55;
  ctx.beginPath();
  ctx.moveTo(px + nx * innerBase, py + ny * innerBase);
  ctx.lineTo(tipX + nx * innerTip, tipY + ny * innerTip);
  ctx.arc(tipX, tipY, innerTip, angle + Math.PI / 2, angle - Math.PI / 2, true);
  ctx.lineTo(px - nx * innerBase, py - ny * innerBase);
  ctx.arc(px, py, innerBase, angle - Math.PI / 2, angle + Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = '#E2E8F0';
  ctx.fill();

  // Pivot screw cap
  ctx.beginPath();
  ctx.arc(px, py, baseR * 0.35, 0, Math.PI * 2);
  ctx.fillStyle = '#1E293B';
  ctx.fill();

  ctx.restore();
}
