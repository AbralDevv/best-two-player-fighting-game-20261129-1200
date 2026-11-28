// Articulated Canvas 2D sprite renderer for Kai (Ember Monk) and Rue (Frost Ronin),
// plus elemental projectiles, attack motion smears, guard shields, impact starbursts, and particles.
// Every fighter is drawn with thick tapered limbs, dark comic outlines, and silhouette-defining gear.

import { FIELD, PALETTE } from './config.js';
import { PARTICLE_DUST, PARTICLE_EMBER, PARTICLE_RING, PARTICLE_SHARD, PARTICLE_SPARK } from './world.js';

const OUTLINE = PALETTE.outline;

/** Draw a tapered rounded limb segment from (x1, y1) to (x2, y2) with dark outline. */
function drawTaperedLimb(ctx, x1, y1, x2, y2, r1, r2, fillColor, outlineWidth = 3.2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.beginPath();
  ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
  ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
  ctx.arc(x2, y2, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
  ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
  ctx.arc(x1, y1, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
  ctx.closePath();

  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.lineWidth = outlineWidth;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}

/** Draw a stylized flowing ribbon/scarf tail using cubic wave control points. */
function drawFlowingTail(ctx, x, y, length, width, phase, windX, color, accentColor) {
  const w1 = Math.sin(phase) * 11;
  const w2 = Math.cos(phase * 1.3 + 0.9) * 16;
  const tx = x - length * windX;
  const ty = y + 10 + w2;

  ctx.beginPath();
  ctx.moveTo(x, y - width * 0.45);
  ctx.quadraticCurveTo(x - length * 0.45 * windX, y - width * 0.3 + w1, tx, ty);
  ctx.quadraticCurveTo(x - length * 0.48 * windX, y + width * 0.55 + w1, x, y + width * 0.45);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Inner sheen highlight
  ctx.beginPath();
  ctx.moveTo(x - 4 * windX, y);
  ctx.quadraticCurveTo(x - length * 0.42 * windX, y + w1 * 0.7, tx + 10 * windX, ty - 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = accentColor;
  ctx.stroke();
}

/** Compute local articulated skeleton joints (facing +X, origin at feet 0,0). */
function computePose(fighter, elapsed) {
  const t = fighter.stateT;
  const st = fighter.state;
  const move = fighter.attack ? fighter.spec.moves[fighter.attack] : null;
  const bob = Math.sin(elapsed * 5.2 + fighter.index * 1.9) * 4;

  const p = {
    hipX: 0,
    hipY: -96 + bob,
    torsoAngle: 0.08,
    headX: 6,
    headY: -172 + bob,
    shoulderX: 8,
    shoulderY: -146 + bob,
    backElbowX: -24,
    backElbowY: -116 + bob,
    backHandX: 10,
    backHandY: -120 + bob,
    frontElbowX: 28,
    frontElbowY: -116 + bob,
    frontHandX: 54,
    frontHandY: -130 + bob,
    backKneeX: -26,
    backKneeY: -48,
    backFootX: -36,
    backFootY: -4,
    frontKneeX: 24,
    frontKneeY: -48,
    frontFootX: 36,
    frontFootY: -4,
    koFall: 0,
    attackProgress: 0,
    smearKind: null,
  };

  if (st === 'walk') {
    const stride = Math.sin(t * 13);
    const liftA = Math.max(0, Math.cos(t * 13)) * 18;
    const liftB = Math.max(0, -Math.cos(t * 13)) * 18;
    p.hipY = -94 + Math.abs(stride) * 4;
    p.torsoAngle = 0.14;
    p.backKneeX = -10 - stride * 26;
    p.backFootX = -16 - stride * 38;
    p.backFootY = -4 - liftB;
    p.frontKneeX = 12 + stride * 26;
    p.frontFootX = 18 + stride * 38;
    p.frontFootY = -4 - liftA;
    p.frontHandX = 48 - stride * 12;
    p.backHandX = 8 + stride * 14;
  } else if (st === 'jump') {
    p.hipY = -108;
    p.torsoAngle = 0.16;
    p.backKneeX = -16;
    p.backKneeY = -68;
    p.backFootX = -38;
    p.backFootY = -36;
    p.frontKneeX = 32;
    p.frontKneeY = -74;
    p.frontFootX = 16;
    p.frontFootY = -38;
    p.frontHandX = 48;
    p.frontHandY = -148;
    p.backHandX = -20;
    p.backHandY = -142;
  } else if (st === 'block') {
    // Distinct crouched braced guard stance
    p.hipY = -76;
    p.hipX = -6;
    p.torsoAngle = -0.10;
    p.headX = -2;
    p.headY = -146;
    p.shoulderX = -2;
    p.shoulderY = -122;
    p.backKneeX = -32;
    p.backKneeY = -40;
    p.backFootX = -46;
    p.frontKneeX = 24;
    p.frontKneeY = -42;
    p.frontFootX = 34;
    p.frontElbowX = 26;
    p.frontElbowY = -100;
    p.frontHandX = 42;
    p.frontHandY = -136;
    p.backElbowX = 18;
    p.backElbowY = -94;
    p.backHandX = 34;
    p.backHandY = -126;
  } else if (st === 'attack' && move) {
    const startEnd = move.startup;
    const actEnd = move.startup + move.active;
    const total = actEnd + move.recovery;
    let ext = 0;
    if (t < startEnd) ext = (t / Math.max(0.01, startEnd)) * 0.25;
    else if (t <= actEnd) ext = 1.0;
    else ext = Math.max(0, 1 - (t - actEnd) / Math.max(0.01, total - actEnd));
    p.attackProgress = ext;

    if (fighter.attack === 'punch') {
      const reach = fighter.index === 1 ? 104 : 96;
      p.hipX = ext * 14;
      p.torsoAngle = 0.22 * ext;
      p.headX = 10 + ext * 14;
      p.shoulderX = 12 + ext * 16;
      p.frontElbowX = 30 + ext * (reach * 0.45);
      p.frontElbowY = -132;
      p.frontHandX = 46 + ext * (reach - 18);
      p.frontHandY = -134;
      p.backElbowX = -28 - ext * 12;
      p.backHandX = -14 - ext * 10;
      p.backHandY = -112;
      p.frontFootX = 44 + ext * 14;
      p.backFootX = -42;
      if (ext > 0.72) p.smearKind = 'punch';
    } else if (fighter.attack === 'kick') {
      // Dramatic high-impact lunging martial kick with full reach extension
      const reach = fighter.index === 1 ? 148 : 128;
      p.hipX = ext * 18;
      p.hipY = -98;
      p.torsoAngle = -0.26 * ext;
      p.headX = -6 - ext * 14;
      p.headY = -168;
      p.shoulderX = -4 - ext * 12;
      p.shoulderY = -142;
      p.backKneeX = -18;
      p.backKneeY = -48;
      p.backFootX = -26;
      p.backFootY = -4;
      p.frontKneeX = 28 + ext * (reach * 0.42);
      p.frontKneeY = -96 - ext * 12;
      p.frontFootX = 36 + ext * (reach - 10);
      p.frontFootY = -72 - ext * 44;
      p.frontElbowX = 18;
      p.frontElbowY = -114;
      p.frontHandX = 34;
      p.frontHandY = -126;
      p.backElbowX = -38;
      p.backElbowY = -122;
      p.backHandX = -56;
      p.backHandY = -104;
      if (ext > 0.65) p.smearKind = 'kick';
    } else if (fighter.attack === 'special') {
      // Twin-palm / frost-lance elemental release pose
      p.hipX = ext * 16;
      p.hipY = -88;
      p.torsoAngle = 0.24 * ext;
      p.headX = 12 + ext * 12;
      p.headY = -164;
      p.shoulderX = 14 + ext * 14;
      p.shoulderY = -138;
      p.frontElbowX = 46 + ext * 26;
      p.frontElbowY = -124;
      p.frontHandX = 68 + ext * 42;
      p.frontHandY = -120;
      p.backElbowX = 32 + ext * 20;
      p.backElbowY = -110;
      p.backHandX = 58 + ext * 38;
      p.backHandY = -112;
      p.frontFootX = 48;
      p.backFootX = -46;
      if (ext > 0.6) p.smearKind = 'special';
    }
  } else if (st === 'hit') {
    const recoil = Math.min(1, t * 14);
    p.hipX = -14 * recoil;
    p.hipY = -92;
    p.torsoAngle = -0.34 * recoil;
    p.headX = -24 * recoil;
    p.headY = -164;
    p.shoulderX = -18 * recoil;
    p.shoulderY = -140;
    p.frontElbowX = 8;
    p.frontHandX = 24;
    p.frontHandY = -156;
    p.backElbowX = -44;
    p.backHandX = -58;
    p.backHandY = -134;
    p.frontFootX = 26;
    p.backFootX = -44;
  } else if (st === 'ko') {
    // Tumble backward and sprawl onto the wooden dojo floor
    const fall = Math.min(1, t * 2.2);
    p.koFall = fall;
    p.hipX = -20 * fall;
    p.hipY = -92 + 72 * fall;
    p.torsoAngle = -1.48 * fall;
    p.headX = -24 - 66 * fall;
    p.headY = -164 + 144 * fall;
    p.shoulderX = -18 - 44 * fall;
    p.shoulderY = -140 + 120 * fall;
    p.frontElbowX = 8 - 32 * fall;
    p.frontElbowY = -110 + 96 * fall;
    p.frontHandX = 18 - 54 * fall;
    p.frontHandY = -116 + 108 * fall;
    p.backElbowX = -34 - 46 * fall;
    p.backElbowY = -110 + 98 * fall;
    p.backHandX = -46 - 72 * fall;
    p.backHandY = -96 + 88 * fall;
    p.frontKneeX = 24 + 14 * fall;
    p.frontKneeY = -48 + 32 * fall;
    p.frontFootX = 36 + 44 * fall;
    p.frontFootY = -4 - 6 * (1 - fall);
    p.backKneeX = -12 + 30 * fall;
    p.backKneeY = -44 + 34 * fall;
    p.backFootX = -22 + 64 * fall;
    p.backFootY = -4;
  } else if (st === 'victory') {
    const raise = Math.min(1, t * 4);
    p.hipY = -98;
    p.torsoAngle = -0.06;
    p.headX = 2;
    p.headY = -176;
    p.shoulderX = 6;
    p.shoulderY = -148;
    // Clear heroic raised-fist salute angled cleanly away from the head
    p.frontElbowX = 36;
    p.frontElbowY = -152 - raise * 20;
    p.frontHandX = 52;
    p.frontHandY = -176 - raise * 38;
    p.backElbowX = -32;
    p.backElbowY = -120;
    p.backHandX = -16;
    p.backHandY = -96;
    p.frontFootX = 36;
    p.backFootX = -36;
  }

  return p;
}

function drawAttackSmear(ctx, fighter, pose) {
  if (!pose.smearKind) return;
  const c = fighter.spec.colors;
  ctx.save();
  if (pose.smearKind === 'kick') {
    // Sleek translucent crescent slash arc along the kicking foot's trajectory (keeps defender's face visible)
    const reach = fighter.index === 1 ? 132 : 114;
    const grad = ctx.createRadialGradient(18, -94, reach * 0.64, 18, -94, reach + 12);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.55, c.aura);
    grad.addColorStop(0.88, c.glow);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.52;
    ctx.beginPath();
    ctx.arc(16, -94, reach + 10, -0.44, 0.36);
    ctx.arc(16, -94, reach * 0.72, 0.36, -0.44, true);
    ctx.closePath();
    ctx.fill();

    // Crisp leading edge arc
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(16, -94, reach + 5, -0.36, 0.26);
    ctx.stroke();
  } else if (pose.smearKind === 'punch') {
    const grad = ctx.createLinearGradient(28, -134, pose.frontHandX + 22, -134);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.55, c.aura);
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(28, -145);
    ctx.lineTo(pose.frontHandX + 24, -134);
    ctx.lineTo(28, -123);
    ctx.closePath();
    ctx.fill();
  } else if (pose.smearKind === 'special') {
    const grad = ctx.createRadialGradient(pose.frontHandX + 6, -116, 4, pose.frontHandX + 6, -116, 38);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, c.glow);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pose.frontHandX + 6, -116, 38, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGuardShield(ctx, fighter, elapsed) {
  if (fighter.state !== 'block') return;
  const c = fighter.spec.colors;
  const pulse = 0.88 + Math.sin(elapsed * 22) * 0.12;
  ctx.save();
  ctx.translate(46, -104);
  const grad = ctx.createRadialGradient(-10, 0, 12, 0, 0, 76);
  grad.addColorStop(0, 'rgba(255,255,255,0.06)');
  grad.addColorStop(0.68, fighter.index === 0 ? 'rgba(255,180,75,0.34)' : 'rgba(95,220,255,0.38)');
  grad.addColorStop(1, 'rgba(255,255,255,0.72)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(-18, 0, 74 * pulse, -1.08, 1.08);
  ctx.arc(-34, 0, 62 * pulse, 1.02, -1.02, true);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = c.glow;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(-18, 0, 74 * pulse, -1.06, 1.06);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-22, 0, 67 * pulse, -0.82, 0.82);
  ctx.stroke();
  ctx.restore();
}

function drawKaiHead(ctx, headX, headY, elapsed, vx) {
  const c = { primary: '#e5392d', secondary: '#ff7b29', accent: '#ffd166', skin: '#f0b892', hair: '#1b121e' };
  const phase = elapsed * 10 + vx * 0.015;
  // Twin ember headband tails streaming behind
  drawFlowingTail(ctx, headX - 16, headY - 4, 62, 11, phase, 1, c.primary, c.accent);
  drawFlowingTail(ctx, headX - 15, headY + 2, 46, 8, phase + 1.4, 0.92, c.secondary, c.accent);

  // Head silhouette
  ctx.beginPath();
  ctx.arc(headX, headY, 21, 0, Math.PI * 2);
  ctx.fillStyle = c.skin;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Spiky monk hair crown
  ctx.beginPath();
  ctx.moveTo(headX - 20, headY - 6);
  ctx.lineTo(headX - 27, headY - 22);
  ctx.lineTo(headX - 11, headY - 19);
  ctx.lineTo(headX - 9, headY - 34);
  ctx.lineTo(headX + 3, headY - 23);
  ctx.lineTo(headX + 15, headY - 31);
  ctx.lineTo(headX + 18, headY - 16);
  ctx.lineTo(headX + 23, headY - 10);
  ctx.lineTo(headX + 16, headY - 4);
  ctx.closePath();
  ctx.fillStyle = c.hair;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Bold crimson & gold headband across forehead
  ctx.fillStyle = c.primary;
  ctx.fillRect(headX - 21, headY - 11, 42, 9);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(headX - 21, headY - 11, 42, 9);
  ctx.fillStyle = c.accent;
  ctx.fillRect(headX + 6, headY - 9, 9, 5);

  // Fierce brow & eye
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(headX + 7, headY - 1, 9, 3.5);
  ctx.fillStyle = '#ffe58a';
  ctx.fillRect(headX + 10, headY + 1, 5, 3);
}

function drawRueHead(ctx, headX, headY, elapsed, vx) {
  const c = { primary: '#1f78c1', secondary: '#4ad6ff', accent: '#e6fbff', trim: '#121d33' };
  const phase = elapsed * 8.5 + vx * 0.015;
  // Flowing frost scarf behind neck
  drawFlowingTail(ctx, headX - 14, headY + 18, 76, 15, phase, 1, c.secondary, c.accent);

  // Kabuto armored neck guard (shikoro)
  ctx.beginPath();
  ctx.moveTo(headX - 26, headY + 14);
  ctx.lineTo(headX - 16, headY - 6);
  ctx.lineTo(headX + 16, headY - 6);
  ctx.lineTo(headX + 20, headY + 14);
  ctx.closePath();
  ctx.fillStyle = c.trim;
  ctx.fill();
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Kabuto dome helm
  ctx.beginPath();
  ctx.arc(headX, headY - 2, 23, Math.PI * 0.95, Math.PI * 2.08);
  ctx.lineTo(headX + 24, headY + 6);
  ctx.lineTo(headX - 24, headY + 6);
  ctx.closePath();
  ctx.fillStyle = c.primary;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Visor shadow & glowing cyan samurai eyes
  ctx.fillStyle = '#0c1322';
  ctx.fillRect(headX - 6, headY + 1, 27, 13);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(headX - 6, headY + 1, 27, 13);
  ctx.fillStyle = '#7cf0ff';
  ctx.fillRect(headX + 7, headY + 5, 11, 4);

  // Iconic crescent-horned kabuto crest (kuwagata) — unmistakable silhouette!
  ctx.beginPath();
  ctx.moveTo(headX + 10, headY - 14);
  ctx.quadraticCurveTo(headX + 28, headY - 34, headX + 36, headY - 48);
  ctx.quadraticCurveTo(headX + 16, headY - 34, headX + 4, headY - 20);
  ctx.quadraticCurveTo(headX - 10, headY - 38, headX - 22, headY - 46);
  ctx.quadraticCurveTo(headX - 14, headY - 28, headX - 2, headY - 14);
  ctx.closePath();
  ctx.fillStyle = c.accent;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Cyan jewel in helm center
  ctx.beginPath();
  ctx.arc(headX + 5, headY - 16, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = c.secondary;
  ctx.fill();
  ctx.stroke();
}

function drawTorso(ctx, fighter, pose) {
  const c = fighter.spec.colors;
  const isKai = fighter.index === 0;
  ctx.save();
  ctx.translate(pose.hipX, pose.hipY);
  ctx.rotate(pose.torsoAngle);

  if (isKai) {
    // Crimson martial monk sleeveless gi with ember lapel and gold sash
    ctx.beginPath();
    ctx.moveTo(-22, -56);
    ctx.lineTo(24, -56);
    ctx.lineTo(18, 4);
    ctx.lineTo(-18, 4);
    ctx.closePath();
    ctx.fillStyle = c.primary;
    ctx.fill();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Diagonal ember-orange gi collar V-trim
    ctx.beginPath();
    ctx.moveTo(-12, -56);
    ctx.lineTo(10, -14);
    ctx.lineTo(20, -56);
    ctx.lineTo(10, -56);
    ctx.lineTo(4, -30);
    ctx.lineTo(-2, -56);
    ctx.closePath();
    ctx.fillStyle = c.secondary;
    ctx.fill();
    ctx.stroke();

    // Gold sash belt + hanging cloth ends
    ctx.fillStyle = c.accent;
    ctx.fillRect(-20, -8, 40, 12);
    ctx.strokeRect(-20, -8, 40, 12);
    ctx.beginPath();
    ctx.moveTo(-6, 4);
    ctx.lineTo(-16, 30);
    ctx.lineTo(-4, 28);
    ctx.lineTo(2, 4);
    ctx.closePath();
    ctx.fillStyle = c.accent;
    ctx.fill();
    ctx.stroke();
  } else {
    // Rue: Sapphire & frost-cyan lamellar samurai cuirass (do) + shoulder pauldrons
    ctx.beginPath();
    ctx.moveTo(-24, -58);
    ctx.lineTo(26, -58);
    ctx.lineTo(20, 6);
    ctx.lineTo(-20, 6);
    ctx.closePath();
    ctx.fillStyle = c.primary;
    ctx.fill();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Horizontal frost-cyan lamellar armor plates
    ctx.fillStyle = c.secondary;
    ctx.fillRect(-21, -46, 42, 8);
    ctx.fillRect(-19, -28, 38, 7);
    ctx.fillStyle = c.accent;
    ctx.fillRect(-18, -11, 36, 7);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.strokeRect(-21, -46, 42, 8);
    ctx.strokeRect(-19, -28, 38, 7);
    ctx.strokeRect(-18, -11, 36, 7);

    // Armored skirt tassets (kusazuri)
    ctx.beginPath();
    ctx.moveTo(-22, 4);
    ctx.lineTo(-28, 28);
    ctx.lineTo(28, 28);
    ctx.lineTo(22, 4);
    ctx.closePath();
    ctx.fillStyle = c.trim;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.strokeStyle = c.secondary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, 22);
    ctx.lineTo(24, 22);
    ctx.stroke();

    // Iconic layered shoulder pauldron (sode)
    ctx.beginPath();
    ctx.moveTo(-28, -58);
    ctx.lineTo(-4, -62);
    ctx.lineTo(-4, -36);
    ctx.lineTo(-30, -34);
    ctx.closePath();
    ctx.fillStyle = c.secondary;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
  }
  ctx.restore();
}

/** Render one articulated fighter with shadows, victory/special aura, limbs, gear, and hit-flash. */
export function drawFighter(ctx, fighter, elapsed) {
  const c = fighter.spec.colors;
  const isKai = fighter.index === 0;
  const pose = computePose(fighter, elapsed);

  // Ground contact shadow (shrinks slightly while jumping)
  const heightAbove = Math.max(0, FIELD.groundY - fighter.y);
  const shadowScale = Math.max(0.45, 1 - heightAbove / 420);
  ctx.save();
  ctx.fillStyle = 'rgba(7, 4, 12, 0.56)';
  ctx.beginPath();
  ctx.ellipse(fighter.x, FIELD.groundY + 5, 58 * shadowScale, 13 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(fighter.x, fighter.y);
  ctx.scale(fighter.facing, 1);

  // Subtle elemental ground glow when full meter or victory pose
  if (fighter.meter >= 50 || fighter.state === 'victory') {
    const pulse = 0.55 + Math.sin(elapsed * 9 + fighter.index) * 0.25;
    const auraRadius = fighter.state === 'victory' ? 115 : 82;
    const grad = ctx.createRadialGradient(0, -102, 12, 0, -102, auraRadius);
    grad.addColorStop(0, isKai ? `rgba(255,115,35,${0.26 * pulse})` : `rgba(70,215,255,${0.26 * pulse})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, -102, auraRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Attack smear arc behind/around the active limb
  drawAttackSmear(ctx, fighter, pose);

  const pantsColor = isKai ? c.trim : '#162442';
  const shinColor = isKai ? c.accent : c.primary;
  const upperArmColor = isKai ? c.skin : c.primary;
  const forearmColor = isKai ? c.accent : c.secondary;
  const fistColor = isKai ? c.secondary : c.accent;

  // Back leg
  drawTaperedLimb(ctx, pose.hipX - 6, pose.hipY + 2, pose.backKneeX, pose.backKneeY, 15, 12, pantsColor);
  drawTaperedLimb(ctx, pose.backKneeX, pose.backKneeY, pose.backFootX, pose.backFootY, 12, 9, shinColor);

  // Back arm
  drawTaperedLimb(ctx, pose.shoulderX - 8, pose.shoulderY, pose.backElbowX, pose.backElbowY, 12, 10, upperArmColor);
  drawTaperedLimb(ctx, pose.backElbowX, pose.backElbowY, pose.backHandX, pose.backHandY, 10, 9, forearmColor);

  // Torso
  drawTorso(ctx, fighter, pose);

  // Front leg
  drawTaperedLimb(ctx, pose.hipX + 8, pose.hipY + 2, pose.frontKneeX, pose.frontKneeY, 16, 13, pantsColor);
  drawTaperedLimb(ctx, pose.frontKneeX, pose.frontKneeY, pose.frontFootX, pose.frontFootY, 13, 10, shinColor);

  // Glowing foot aura during kick
  if (pose.smearKind === 'kick') {
    ctx.beginPath();
    ctx.arc(pose.frontFootX, pose.frontFootY, 18, 0, Math.PI * 2);
    ctx.fillStyle = c.glow;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = c.aura;
    ctx.stroke();
  }

  // Head & iconic silhouette gear
  if (isKai) drawKaiHead(ctx, pose.headX, pose.headY, elapsed, fighter.vx);
  else drawRueHead(ctx, pose.headX, pose.headY, elapsed, fighter.vx);

  // Front arm
  drawTaperedLimb(ctx, pose.shoulderX + 4, pose.shoulderY + 2, pose.frontElbowX, pose.frontElbowY, 13, 10.5, upperArmColor);
  drawTaperedLimb(ctx, pose.frontElbowX, pose.frontElbowY, pose.frontHandX, pose.frontHandY, 10.5, 9.5, forearmColor);

  // Fist / palm gauntlet with subtle victory flare
  if (fighter.state === 'victory') {
    const flare = ctx.createRadialGradient(pose.frontHandX, pose.frontHandY, 4, pose.frontHandX, pose.frontHandY, 30);
    flare.addColorStop(0, '#ffffff');
    flare.addColorStop(0.45, c.aura);
    flare.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(pose.frontHandX, pose.frontHandY, 30, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(pose.frontHandX, pose.frontHandY, pose.smearKind === 'punch' ? 14 : 10.5, 0, Math.PI * 2);
  ctx.fillStyle = pose.smearKind || fighter.state === 'victory' ? c.glow : fistColor;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Martial boots / armored tabi feet for grounded crisp silhouette
  ctx.fillStyle = isKai ? c.trim : '#0d1a30';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(pose.backFootX + 5, pose.backFootY, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(pose.frontFootX + 6, pose.frontFootY, 14, 7, pose.smearKind === 'kick' ? -0.35 : 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Active guard shield barrier when blocking
  drawGuardShield(ctx, fighter, elapsed);

  // Crisp impact rim flash on hit recoil (preserves fighter silhouette & face readability)
  if (fighter.hitFlash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.28, fighter.hitFlash * 2.2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(pose.hipX, pose.hipY - 30, 34, 58, pose.torsoAngle, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

/** Draw Kai's blazing Ember Bolt fireball or Rue's razor Frost Fang ice-shard. */
export function drawProjectiles(ctx, projectiles, elapsed) {
  for (let i = 0; i < projectiles.length; i += 1) {
    const p = projectiles[i];
    if (!p.active) continue;
    const dir = p.vx >= 0 ? 1 : -1;
    const pulse = 1 + Math.sin(elapsed * 28 + i) * 0.08;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(dir, 1);

    if (p.owner === 0) {
      // KAI — EMBER BOLT: fiery comet tail + radiant flame core
      const glow = ctx.createRadialGradient(4, 0, 6, 0, 0, 56 * pulse);
      glow.addColorStop(0, 'rgba(255,244,185,0.95)');
      glow.addColorStop(0.42, 'rgba(255,112,32,0.72)');
      glow.addColorStop(1, 'rgba(255,60,15,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 56 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Trailing flame plume
      ctx.beginPath();
      ctx.moveTo(32, 0);
      ctx.quadraticCurveTo(10, -28, -58, -14);
      ctx.lineTo(-38, -2);
      ctx.lineTo(-68, 4);
      ctx.lineTo(-40, 12);
      ctx.quadraticCurveTo(10, 28, 32, 0);
      ctx.closePath();
      ctx.fillStyle = '#ff571a';
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();

      // Inner bright ember core
      ctx.beginPath();
      ctx.ellipse(6, 0, 24 * pulse, 17 * pulse, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffc947';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(10, 0, 14 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    } else {
      // RUE — FROST FANG: faceted crystalline ice-lance + glacial wake
      const glow = ctx.createRadialGradient(4, 0, 6, 0, 0, 60 * pulse);
      glow.addColorStop(0, 'rgba(225,252,255,0.95)');
      glow.addColorStop(0.45, 'rgba(56,207,255,0.68)');
      glow.addColorStop(1, 'rgba(24,115,215,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 60 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Jagged glacier lance body
      ctx.beginPath();
      ctx.moveTo(46, 0);
      ctx.lineTo(6, -24);
      ctx.lineTo(-18, -16);
      ctx.lineTo(-66, -12);
      ctx.lineTo(-42, 0);
      ctx.lineTo(-66, 12);
      ctx.lineTo(-18, 16);
      ctx.lineTo(6, 24);
      ctx.closePath();
      ctx.fillStyle = '#38cfff';
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();

      // Bright crystalline facet highlight
      ctx.beginPath();
      ctx.moveTo(38, 0);
      ctx.lineTo(4, -12);
      ctx.lineTo(-26, 0);
      ctx.lineTo(4, 12);
      ctx.closePath();
      ctx.fillStyle = '#e8fcff';
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Draw dramatic radial hit-stop impact starburst, sparks, rings, dust, and floating damage text. */
export function drawEffects(ctx, state, font) {
  const imp = state.lastImpact;
  if (imp.active) {
    const fade = Math.max(0, 1 - imp.age / 0.16);
    const rays = imp.blocked ? 8 : imp.heavy ? 12 : 10;
    const outerR = (imp.blocked ? 42 : imp.heavy ? 76 : 56) * (0.88 + (1 - fade) * 0.22);
    const innerR = outerR * 0.32;
    ctx.save();
    ctx.translate(imp.x, imp.y);
    ctx.globalAlpha = Math.min(0.95, fade * 1.3);

    // Outer vivid starburst framed tightly around impact point
    ctx.beginPath();
    for (let i = 0; i < rays * 2; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (Math.PI * i) / rays + 0.15;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = imp.blocked ? '#8ae8ff' : imp.color;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Inner razor-white flash core
    ctx.beginPath();
    for (let i = 0; i < rays * 2; i += 1) {
      const r = (i % 2 === 0 ? outerR : innerR) * 0.52;
      const a = (Math.PI * i) / rays + 0.15;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  // Particles
  const particles = state.particles;
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    if (!p.active) continue;
    const ratio = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = Math.min(1, ratio * 1.25);

    if (p.kind === PARTICLE_RING) {
      const rad = p.size * (1.15 - ratio * 0.72);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(2, 7 * ratio);
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === PARTICLE_SPARK) {
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      const len = p.size * (1.5 + ratio);
      const wid = Math.max(2, p.size * 0.32 * ratio);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(len, 0);
      ctx.lineTo(0, -wid);
      ctx.lineTo(-len * 0.7, 0);
      ctx.lineTo(0, wid);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === PARTICLE_SHARD) {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      const s = p.size * ratio;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(s * 1.3, 0);
      ctx.lineTo(0, -s * 0.6);
      ctx.lineTo(-s * 1.1, 0);
      ctx.lineTo(0, s * 0.6);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === PARTICLE_DUST) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.3 - ratio * 0.4), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === PARTICLE_EMBER) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.55 * ratio, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Floating damage & combat callout popups
  const popups = state.popups;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < popups.length; i += 1) {
    const pop = popups[i];
    if (!pop.active) continue;
    const ratio = Math.max(0, pop.life / pop.maxLife);
    const size = Math.round(30 * pop.scale);
    ctx.globalAlpha = Math.min(1, ratio * 1.6);
    ctx.font = `900 ${size}px ${font}`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = OUTLINE;
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  ctx.restore();
}
