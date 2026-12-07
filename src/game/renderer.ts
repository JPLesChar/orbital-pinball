import { PinballEngine } from './physics';
import { PLUNGER_REST_Y, PLUNGER_X, TABLE_HEIGHT, TABLE_WIDTH } from './tableLayout';

const BUMPER_COLORS = ['#F59E0B', '#EF4444', '#10B981', '#3B82F6'];

// Pre-computed subtle starfield positions (deterministic, zero runtime flicker)
const STARS = Array.from({ length: 56 }, (_, i) => ({
  x: ((i * 137.5) % 440) + 24,
  y: ((i * 223.7) % 760) + 40,
  r: (i % 3) * 0.5 + 0.6,
  alpha: 0.14 + (i % 5) * 0.04,
  twinklePhase: i * 1.1,
}));

function drawRadialGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rgb: string,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  grad.addColorStop(0.45, `rgba(${rgb}, ${alpha * 0.4})`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function renderPinballTable(
  ctx: CanvasRenderingContext2D,
  engine: PinballEngine,
  timeSec: number
): void {
  ctx.save();

  const isAttract = engine.gameState === 'TITLE_MENU';
  const isMultiball = engine.balls.length >= 2;
  const isOverdrive = engine.overdriveTimer > 0;

  // Table nudge / bumper impact shake
  ctx.translate(engine.shakeX, engine.shakeY);

  // 1. Playfield Base Surface (GI Mood)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, TABLE_HEIGHT);
  bgGrad.addColorStop(0, '#0A1120');
  bgGrad.addColorStop(0.5, '#0F192E');
  bgGrad.addColorStop(1, '#080D18');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

  // Ambient GI center warm pool (dims out on TILT)
  if (!engine.isTilted) {
    const ambientAlpha = isOverdrive ? 0.14 : isMultiball ? 0.12 : 0.08;
    const ambientRgb = isOverdrive ? '56, 189, 248' : isMultiball ? '245, 158, 11' : '59, 130, 246';
    drawRadialGlow(ctx, 244, 380, 320, ambientRgb, ambientAlpha);
  }

  // Subtle twinkling starfield dots
  for (const s of STARS) {
    const twinkle = 0.75 + 0.25 * Math.sin(timeSec * 2.2 + s.twinklePhase);
    ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha * twinkle})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Playfield Deck Artwork (Orbital Rings, Runway Chevrons, Fuel Gauge & Inserts)
  drawDeckArtwork(ctx, engine, timeSec, isAttract);

  // 3. Shooter Lane Track, Chasing Launch Strip & Plunger Assembly
  drawPlungerAndLane(ctx, engine, timeSec, isAttract);

  // 4. Additive Dynamic Light Pools (Beneath Physical Hardware)
  if (!engine.isTilted) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Rollover Lane & Skill Shot glow pools
    for (let i = 0; i < engine.rollovers.length; i++) {
      const lane = engine.rollovers[i];
      const attractLit = isAttract && Math.floor(timeSec * 4) % 3 === i;
      const isSkillTarget =
        !isAttract &&
        i === engine.skillShotLane &&
        (engine.balls.some((b) => b.inShooterLane) || engine.skillShotTimer > 0);

      if (lane.lit || attractLit) {
        drawRadialGlow(ctx, lane.x, lane.y, 34, '245, 158, 11', 0.28);
      }
      if (isSkillTarget) {
        const pulse = 0.2 + 0.18 * Math.sin(timeSec * 10);
        drawRadialGlow(ctx, lane.x, lane.y, 42, '253, 224, 71', pulse);
      }
    }

    // Weapon Star Rollovers glow
    for (let i = 0; i < engine.starRollovers.length; i++) {
      const sr = engine.starRollovers[i];
      const attractLit = isAttract && Math.floor(timeSec * 3 + i) % 2 === 0;
      if (sr.lit || sr.hitFlash > 0 || isOverdrive || attractLit) {
        const a = sr.hitFlash > 0 ? 0.45 : isOverdrive ? 0.34 : 0.24;
        drawRadialGlow(ctx, sr.x, sr.y, 36, '56, 189, 248', a);
      }
    }

    // Pop Bumper ambient & impact light pools
    for (let i = 0; i < engine.bumpers.length; i++) {
      const b = engine.bumpers[i];
      const idleAlpha = isAttract
        ? Math.floor(timeSec * 5) % 3 === i
          ? 0.26
          : 0.06
        : 0.09 + b.hitFlash * 0.48;
      const rgb =
        b.level === 1
          ? '245, 158, 11'
          : b.level === 2
            ? '239, 68, 68'
            : b.level === 3
              ? '16, 185, 129'
              : '59, 130, 246';
      drawRadialGlow(ctx, b.x, b.y, b.radius * (2.1 + b.hitFlash * 1.1), rgb, idleAlpha);
    }

    // Wormhole saucer glow
    drawRadialGlow(
      ctx,
      engine.saucer.x,
      engine.saucer.y,
      48 + engine.saucer.activeGlow * 28,
      '59, 130, 246',
      0.24 + engine.saucer.activeGlow * 0.4
    );

    // Kickback & Ball Saver glow
    if (engine.kickbackLit) {
      drawRadialGlow(ctx, 37, 682, 28, '16, 185, 129', 0.24);
    }
    if (engine.ballSaverTimer > 0) {
      drawRadialGlow(ctx, 244, 725, 36, '16, 185, 129', 0.22);
    }
    if (engine.centerPostTimer > 0) {
      drawRadialGlow(ctx, 244, 796, 36, '16, 185, 129', 0.32);
    }

    // Moving specular light halo following each ball
    for (const ball of engine.balls) {
      if (ball.capturedTimer > 0) continue;
      drawRadialGlow(ctx, ball.x, ball.y, 34, isOverdrive ? '56, 189, 248' : '226, 232, 240', 0.16);
    }

    // Active flasher bursts
    for (const fl of engine.flashers) {
      const ratio = Math.max(0, fl.life / fl.maxLife);
      const rgb = hexToRgb(fl.color);
      drawRadialGlow(ctx, fl.x, fl.y, fl.radius * (1.2 - ratio * 0.2), rgb, fl.intensity * ratio * 0.55);
    }

    ctx.restore();
  }

  // 5. Rollover Lanes (O-R-B)
  for (let i = 0; i < engine.rollovers.length; i++) {
    const lane = engine.rollovers[i];
    const attractLit = isAttract && Math.floor(timeSec * 4) % 3 === i;
    const isSkillTarget =
      !isAttract &&
      i === engine.skillShotLane &&
      (engine.balls.some((b) => b.inShooterLane) || engine.skillShotTimer > 0);
    const active = lane.lit || attractLit;

    ctx.save();
    ctx.beginPath();
    ctx.arc(lane.x, lane.y, lane.radius, 0, Math.PI * 2);
    ctx.fillStyle = active
      ? 'rgba(245, 158, 11, 0.28)'
      : isSkillTarget
        ? 'rgba(253, 224, 71, 0.18)'
        : 'rgba(30, 41, 59, 0.75)';
    ctx.fill();
    ctx.lineWidth = isSkillTarget ? 2.5 : 2;
    ctx.strokeStyle = isSkillTarget ? '#FDE047' : active ? '#F59E0B' : '#475569';
    ctx.stroke();

    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isSkillTarget ? '#FEF08A' : active ? '#FDE68A' : '#64748B';
    ctx.fillText(lane.label, lane.x, lane.y + 1);
    ctx.restore();
  }

  // 5b. Weapon Star Rollovers (LSR / PLS)
  for (let i = 0; i < engine.starRollovers.length; i++) {
    const sr = engine.starRollovers[i];
    const attractLit = isAttract && Math.floor(timeSec * 3 + i) % 2 === 0;
    const lit = sr.lit || isOverdrive || attractLit;

    ctx.save();
    ctx.translate(sr.x, sr.y);
    ctx.rotate(timeSec * (lit ? 1.5 : 0.35));
    ctx.beginPath();
    for (let p = 0; p < 8; p++) {
      const r = p % 2 === 0 ? sr.radius : sr.radius * 0.55;
      const a = (p * Math.PI) / 4;
      if (p === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = sr.hitFlash > 0 ? '#E0F2FE' : lit ? 'rgba(56, 189, 248, 0.3)' : 'rgba(15, 23, 42, 0.75)';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = lit ? '#38BDF8' : '#475569';
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = lit ? '#BAE6FD' : '#64748B';
    ctx.fillText(sr.label, sr.x, sr.y + 0.5);
    ctx.restore();
  }

  // 6. Hyperspace Wormhole Saucer
  drawSaucer(ctx, engine, timeSec);

  // 7. Left Orbit Mechanical Spinner
  drawSpinner(ctx, engine);

  // 8. Slingshot Triangle Bodies (drawn beneath rails)
  drawSlingshotBodies(ctx, engine);

  // 9. Center Drain Shield Post (when active)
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

  // 10. Corner Cabinet Flasher Domes
  drawCornerFlasherDome(ctx, 64, 74, engine, timeSec, isAttract);
  drawCornerFlasherDome(ctx, 430, 74, engine, timeSec, isAttract);

  // 11. Walls, Rails & One-Way Gate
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

  // 12. Drop, Shield & Fuel Targets
  for (const t of engine.targets) {
    if (!t.active) {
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
    } else if (t.bank === 'fuelTop') {
      ctx.strokeStyle = t.hitFlash > 0 ? '#FFFFFF' : '#10B981';
    } else {
      ctx.strokeStyle = t.hitFlash > 0 ? '#FFFFFF' : t.lit ? '#60A5FA' : '#1E3A8A';
    }
    ctx.stroke();

    if ((t.bank === 'shieldRight' && t.lit) || t.bank === 'fuelTop') {
      ctx.lineWidth = 2;
      ctx.strokeStyle = t.bank === 'fuelTop' ? '#A7F3D0' : '#DBEAFE';
      ctx.stroke();
    }
    ctx.restore();
  }

  // 13. Posts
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

  // 14. Pop Bumpers
  for (let i = 0; i < engine.bumpers.length; i++) {
    const bumper = engine.bumpers[i];
    const baseColor = BUMPER_COLORS[(bumper.level - 1) % BUMPER_COLORS.length];
    const attractFlash = isAttract && Math.floor(timeSec * 5) % 3 === i ? 0.65 : 0;
    const flash = Math.max(bumper.hitFlash, attractFlash);
    const scale = 1 + bumper.hitFlash * 0.14;

    ctx.save();
    ctx.translate(bumper.x, bumper.y);
    ctx.scale(scale, scale);

    if (bumper.hitFlash > 0.05) {
      ctx.beginPath();
      ctx.arc(0, 0, bumper.radius + (1 - bumper.hitFlash) * 20, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(245, 158, 11, ${bumper.hitFlash * 0.75})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(0, 0, bumper.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = flash > 0.25 ? '#FEF3C7' : baseColor;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, bumper.radius * 0.56, 0, Math.PI * 2);
    ctx.fillStyle = flash > 0.25 ? '#FFFFFF' : baseColor;
    ctx.fill();

    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#090D16';
    ctx.fillText(`L${bumper.level}`, 0, 1);

    ctx.restore();
  }

  // 15. Flippers
  for (const f of engine.flippers) {
    drawFlipper(ctx, f.px, f.py, f.angle, f.length, f.baseRadius, f.tipRadius, engine.isTilted);
  }

  // 16. Pinballs (motion trail + metallic shader)
  for (const ball of engine.balls) {
    if (ball.capturedTimer > 0) continue;

    for (let i = ball.trail.length - 1; i >= 0; i--) {
      const pt = ball.trail[i];
      const alpha = ((ball.trail.length - i) / ball.trail.length) * (isOverdrive ? 0.24 : 0.16);
      const r = ball.radius * (1 - i * 0.08);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = isOverdrive ? `rgba(56, 189, 248, ${alpha})` : `rgba(148, 163, 184, ${alpha})`;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(ball.x + 2.5, ball.y + 3.5, ball.radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();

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

    ctx.beginPath();
    ctx.arc(ball.x - ball.radius * 0.32, ball.y - ball.radius * 0.32, ball.radius * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fill();
  }

  // 17. Particles & Floating Score Popups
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

  // 18. Tilt GI Blackout Overlay
  if (engine.isTilted) {
    ctx.fillStyle = 'rgba(5, 7, 12, 0.45)';
    ctx.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
    ctx.fillRect(20, 440, 448, 80);
    ctx.font = '700 44px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#EF4444';
    ctx.fillText('TILT — GI SHUTDOWN', 244, 480);
    ctx.restore();
  }

  // 19. Subtle Multiball Rim Pulse & Glass Reflection Sheen
  if (isMultiball && !engine.isTilted) {
    const rimPulse = 0.08 + 0.07 * Math.sin(timeSec * 8);
    ctx.strokeStyle = `rgba(245, 158, 11, ${rimPulse * 3})`;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, TABLE_WIDTH - 4, TABLE_HEIGHT - 4);
  }

  const glassGrad = ctx.createLinearGradient(0, 0, TABLE_WIDTH, TABLE_HEIGHT * 0.55);
  glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.04)');
  glassGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.01)');
  glassGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glassGrad;
  ctx.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

  ctx.restore();
}

function drawDeckArtwork(
  ctx: CanvasRenderingContext2D,
  engine: PinballEngine,
  timeSec: number,
  isAttract: boolean
): void {
  ctx.save();

  const cx = 244;
  const cy = 485;
  const isOverdrive = engine.overdriveTimer > 0;

  // Center tactical orbital emblem
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = isOverdrive ? 'rgba(56, 189, 248, 0.55)' : 'rgba(245, 158, 11, 0.2)';
  ctx.lineWidth = isOverdrive ? 2.5 : 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.stroke();

  // Overdrive rotating arc
  if (isOverdrive) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(timeSec * 2.4);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 0.65);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 74, Math.PI, Math.PI * 1.65);
    ctx.stroke();
    ctx.restore();
  }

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
  ctx.fillStyle = isOverdrive
    ? 'rgba(56, 189, 248, 0.22)'
    : engine.multiplier > 1
      ? 'rgba(245, 158, 11, 0.18)'
      : 'rgba(15, 23, 42, 0.8)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = isOverdrive ? '#38BDF8' : engine.multiplier > 1 ? '#F59E0B' : '#334155';
  ctx.stroke();

  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isOverdrive ? '#7DD3FC' : engine.multiplier > 1 ? '#FCD34D' : '#64748B';
  ctx.fillText(isOverdrive ? `${engine.multiplier * 2}X` : `${engine.multiplier}X`, cx, cy + 1);

  // Chasing Center Runway Chevrons pointing to active Mission
  const chaseStep = Math.floor(timeSec * 4.5) % 3;
  const runwayYs = [400, 378, 356];
  for (let i = 0; i < 3; i++) {
    const lit = !engine.isTilted && (isAttract ? chaseStep === i : chaseStep === i);
    const ry = runwayYs[i];
    ctx.beginPath();
    ctx.moveTo(cx - 10, ry + 5);
    ctx.lineTo(cx, ry - 5);
    ctx.lineTo(cx + 10, ry + 5);
    ctx.strokeStyle = lit ? '#F59E0B' : 'rgba(71, 85, 105, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // 3-Segment Playfield Fuel Gauge below Center Ring
  const fuelPct = engine.fuelLevel / 100;
  for (let i = 0; i < 3; i++) {
    const segLit = !engine.isTilted && (isAttract ? (Math.floor(timeSec * 3) + i) % 3 === 0 : fuelPct > i / 3);
    const fx = cx - 32 + i * 24;
    const fy = 550;
    ctx.fillStyle = segLit
      ? fuelPct < 0.34 && !isAttract
        ? '#EF4444'
        : '#10B981'
      : 'rgba(30, 41, 59, 0.7)';
    ctx.fillRect(fx, fy, 16, 6);
  }
  ctx.font = '600 9px "Barlow Condensed", sans-serif';
  ctx.fillStyle = engine.fuelLevel > 0 ? 'rgba(110, 231, 183, 0.8)' : 'rgba(148, 163, 184, 0.45)';
  ctx.fillText('FUEL 1.25X', cx, 566);

  // Directional Playfield Labels (pulsing when active mission points there)
  const mIdx = engine.mission.index;
  ctx.font = '600 10px "Barlow Condensed", sans-serif';
  ctx.fillStyle = mIdx === 3 ? '#7DD3FC' : 'rgba(148, 163, 184, 0.55)';
  ctx.fillText('ORBIT', 47, 392);
  ctx.fillStyle = mIdx === 1 || mIdx === 3 ? '#7DD3FC' : 'rgba(148, 163, 184, 0.55)';
  ctx.fillText('WORMHOLE', 130, 206);
  ctx.fillStyle = mIdx === 1 ? '#FCA5A5' : 'rgba(148, 163, 184, 0.55)';
  ctx.fillText('DROP BANK', 124, 305);
  ctx.fillStyle = mIdx === 2 ? '#93C5FD' : 'rgba(148, 163, 184, 0.55)';
  ctx.fillText('SHIELD', 410, 470);
  ctx.fillStyle = 'rgba(110, 231, 183, 0.75)';
  ctx.fillText('FUEL', 360, 244);

  // Kickback insert in left outlane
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

  ctx.restore();
}

function drawPlungerAndLane(
  ctx: CanvasRenderingContext2D,
  engine: PinballEngine,
  timeSec: number,
  isAttract: boolean
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(469, 175, 34, 657);

  // Upward chasing LED chevrons in shooter lane when ready to launch or in attract mode
  const ballWaiting = engine.balls.some((b) => b.inShooterLane);
  if ((ballWaiting || isAttract) && !engine.isTilted) {
    const activeIdx = Math.floor(timeSec * 7) % 6;
    for (let i = 0; i < 6; i++) {
      const ly = 640 - i * 62;
      const lit = activeIdx === i;
      ctx.beginPath();
      ctx.moveTo(PLUNGER_X - 7, ly + 5);
      ctx.lineTo(PLUNGER_X, ly - 4);
      ctx.lineTo(PLUNGER_X + 7, ly + 5);
      ctx.strokeStyle = lit ? '#F59E0B' : 'rgba(71, 85, 105, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  const headY = PLUNGER_REST_Y + engine.plungerPull * 30;
  const bottomY = 830;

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

  ctx.fillStyle = engine.plungerPull > 0.1 ? '#F59E0B' : '#CBD5E1';
  ctx.fillRect(PLUNGER_X - 11, headY, 22, 7);
  ctx.restore();
}

function drawCornerFlasherDome(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  engine: PinballEngine,
  timeSec: number,
  isAttract: boolean
): void {
  const hasFlash = engine.flashers.length > 0;
  const attractBlink = isAttract && Math.sin(timeSec * 6 + x) > 0.3;
  const active = !engine.isTilted && (hasFlash || attractBlink || engine.overdriveTimer > 0);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = active ? '#FDE047' : '#1E293B';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = active ? '#F59E0B' : '#475569';
  ctx.stroke();
  ctx.restore();
}

function drawSaucer(ctx: CanvasRenderingContext2D, engine: PinballEngine, timeSec: number): void {
  const { x, y, radius, activeGlow } = engine.saucer;
  ctx.save();
  ctx.translate(x, y);

  ctx.rotate(timeSec * 1.6);
  ctx.strokeStyle = activeGlow > 0.1 ? '#93C5FD' : '#3B82F6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 3, 0, Math.PI * 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius + 3, Math.PI, Math.PI * 1.7);
  ctx.stroke();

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

  ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
  const h = Math.max(2, Math.abs(scaleY) * 10);
  ctx.fillRect(x1 + 6, cy - h / 2, x2 - x1 - 12, h);
  ctx.restore();
}

function drawSlingshotBodies(ctx: CanvasRenderingContext2D, engine: PinballEngine): void {
  const leftFace = engine.walls.find((w) => w.isSlingshot === 'left');
  const rightFace = engine.walls.find((w) => w.isSlingshot === 'right');

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(88, 554);
  ctx.lineTo(144, 694);
  ctx.lineTo(88, 666);
  ctx.closePath();
  ctx.fillStyle = leftFace?.hitFlash && leftFace.hitFlash > 0 ? 'rgba(245, 158, 11, 0.38)' : 'rgba(30, 41, 59, 0.85)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(400, 554);
  ctx.lineTo(344, 694);
  ctx.lineTo(400, 666);
  ctx.closePath();
  ctx.fillStyle = rightFace?.hitFlash && rightFace.hitFlash > 0 ? 'rgba(245, 158, 11, 0.38)' : 'rgba(30, 41, 59, 0.85)';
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
  ctx.beginPath();
  ctx.moveTo(px + nx * baseR, py + ny * baseR + 3);
  ctx.lineTo(tipX + nx * tipR, tipY + ny * tipR + 3);
  ctx.arc(tipX, tipY + 3, tipR, angle + Math.PI / 2, angle - Math.PI / 2, true);
  ctx.lineTo(px - nx * baseR, py - ny * baseR + 3);
  ctx.arc(px, py + 3, baseR, angle - Math.PI / 2, angle + Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(px + nx * baseR, py + ny * baseR);
  ctx.lineTo(tipX + nx * tipR, tipY + ny * tipR);
  ctx.arc(tipX, tipY, tipR, angle + Math.PI / 2, angle - Math.PI / 2, true);
  ctx.lineTo(px - nx * baseR, py - ny * baseR);
  ctx.arc(px, py, baseR, angle - Math.PI / 2, angle + Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = isTilted ? '#475569' : '#F59E0B';
  ctx.fill();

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

  ctx.beginPath();
  ctx.arc(px, py, baseR * 0.35, 0, Math.PI * 2);
  ctx.fillStyle = '#1E293B';
  ctx.fill();

  ctx.restore();
}

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '245, 158, 11';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}
