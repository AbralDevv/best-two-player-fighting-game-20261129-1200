// Stage, HUD, and UI renderer: draws the mountain dojo at sunset (parallax silhouettes,
// torii gate, cedar floor, flickering torches, drifting embers), arcade health/meter HUD,
// round banners, and crisp title/pause/winner overlays. Caches formatted HUD strings.

import { FIELD, FONT, MATCH, PALETTE } from './config.js';
import { PHASE_INTRO, PHASE_KO, PHASE_MATCH_OVER, PHASE_ROUND_END } from './world.js';
import { drawEffects, drawFighter, drawProjectiles } from './sprites.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function cachedIntText(prefix, suffix = '') {
  let last = Number.NaN;
  let value = '';
  return function format(num) {
    if (num !== last) {
      last = num;
      value = `${prefix}${num}${suffix}`;
    }
    return value;
  };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  const timerText = cachedIntText('');
  const roundText = cachedIntText('ROUND ');
  const p1HpText = cachedIntText('', '');
  const p2HpText = cachedIntText('', '');
  const p1MeterText = cachedIntText('', '%');
  const p2MeterText = cachedIntText('', '%');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function drawSkyAndMountains(state) {
    const pan = (state.cameraX - FIELD.width * 0.5) * 0.08;

    // Atmospheric twilight-sunset sky (kept slightly muted so saturated fighters pop)
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.36, PALETTE.skyMid);
    sky.addColorStop(0.72, PALETTE.skyLow);
    sky.addColorStop(1, PALETTE.skyHorizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.groundY);

    // Setting mountain sun with warm halo
    const sunX = FIELD.width * 0.5 - pan * 0.25;
    const sunY = 398;
    const halo = ctx.createRadialGradient(sunX, sunY, 34, sunX, sunY, 270);
    halo.addColorStop(0, 'rgba(255,232,165,0.62)');
    halo.addColorStop(0.4, 'rgba(240,128,74,0.26)');
    halo.addColorStop(1, 'rgba(217,118,72,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 270, 0, Math.PI * 2);
    ctx.fill();

    const sunDisc = ctx.createLinearGradient(sunX, sunY - 94, sunX, sunY + 94);
    sunDisc.addColorStop(0, PALETTE.sunCore);
    sunDisc.addColorStop(1, PALETTE.sunEdge);
    ctx.fillStyle = sunDisc;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 92, 0, Math.PI * 2);
    ctx.fill();

    // Far parallax mountain range
    const farShift = -pan * 0.45;
    ctx.fillStyle = PALETTE.mountainFar;
    ctx.beginPath();
    ctx.moveTo(-60, FIELD.groundY);
    ctx.lineTo(-60 + farShift, 412);
    ctx.lineTo(135 + farShift, 294);
    ctx.lineTo(310 + farShift, 378);
    ctx.lineTo(495 + farShift, 265);
    ctx.lineTo(680 + farShift, 362);
    ctx.lineTo(860 + farShift, 278);
    ctx.lineTo(1065 + farShift, 355);
    ctx.lineTo(1230 + farShift, 290);
    ctx.lineTo(1360, 415);
    ctx.lineTo(1360, FIELD.groundY);
    ctx.closePath();
    ctx.fill();

    // Mid misty ridge
    const midShift = -pan * 0.85;
    ctx.fillStyle = PALETTE.mountainMid;
    ctx.beginPath();
    ctx.moveTo(-60, FIELD.groundY);
    ctx.lineTo(-40 + midShift, 470);
    ctx.lineTo(190 + midShift, 382);
    ctx.lineTo(380 + midShift, 456);
    ctx.lineTo(640 + midShift, 422);
    ctx.lineTo(905 + midShift, 452);
    ctx.lineTo(1110 + midShift, 372);
    ctx.lineTo(1360, 466);
    ctx.lineTo(1360, FIELD.groundY);
    ctx.closePath();
    ctx.fill();

    // Iconic central Torii Gate silhouette behind the dojo courtyard
    const tx = FIELD.width * 0.5 - pan * 1.15;
    const baseY = FIELD.groundY;
    ctx.save();
    ctx.fillStyle = PALETTE.torii;
    // Left and right main pillars
    ctx.fillRect(tx - 152, baseY - 260, 22, 260);
    ctx.fillRect(tx + 130, baseY - 260, 22, 260);
    // Stone pillar bases
    ctx.fillRect(tx - 158, baseY - 30, 34, 30);
    ctx.fillRect(tx + 124, baseY - 30, 34, 30);
    // Lower tie beam (nuki)
    ctx.fillRect(tx - 196, baseY - 208, 392, 18);
    // Center tablet
    ctx.fillRect(tx - 15, baseY - 252, 30, 46);
    // Curved upper lintel (kasagi)
    ctx.beginPath();
    ctx.moveTo(tx - 234, baseY - 270);
    ctx.quadraticCurveTo(tx, baseY - 246, tx + 234, baseY - 270);
    ctx.lineTo(tx + 220, baseY - 244);
    ctx.quadraticCurveTo(tx, baseY - 228, tx - 220, baseY - 244);
    ctx.closePath();
    ctx.fill();

    // Subtle sunset rim light along top curve
    ctx.strokeStyle = PALETTE.toriiRim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx - 228, baseY - 268);
    ctx.quadraticCurveTo(tx, baseY - 245, tx + 228, baseY - 268);
    ctx.stroke();
    ctx.restore();

    // Low mist band near horizon to cleanly separate stage background from fighter silhouettes
    const mist = ctx.createLinearGradient(0, FIELD.groundY - 115, 0, FIELD.groundY);
    mist.addColorStop(0, 'rgba(218, 128, 92, 0)');
    mist.addColorStop(1, 'rgba(225, 138, 96, 0.24)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, FIELD.groundY - 115, FIELD.width, 115);

    // Distant wooden courtyard railing along back edge of dojo floor
    ctx.fillStyle = '#241418';
    ctx.fillRect(0, FIELD.groundY - 34, FIELD.width, 8);
    for (let px = 40; px < FIELD.width; px += 92) {
      ctx.fillRect(px, FIELD.groundY - 38, 10, 38);
    }
  }

  function drawTorch(x, elapsed, phaseOffset) {
    const baseY = FIELD.groundY;
    const flick = Math.sin(elapsed * 16 + phaseOffset) * 5;
    const sway = Math.cos(elapsed * 11 + phaseOffset * 1.7) * 4;

    // Warm ambient flame light pool
    const light = ctx.createRadialGradient(x, baseY - 178, 8, x, baseY - 178, 125 + flick);
    light.addColorStop(0, 'rgba(255, 195, 85, 0.42)');
    light.addColorStop(0.5, 'rgba(255, 102, 34, 0.16)');
    light.addColorStop(1, 'rgba(255, 90, 25, 0)');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(x, baseY - 178, 125 + flick, 0, Math.PI * 2);
    ctx.fill();

    // Pedestal & iron brazier pole
    ctx.fillStyle = PALETTE.torchWood;
    ctx.fillRect(x - 16, baseY - 22, 32, 22);
    ctx.fillRect(x - 7, baseY - 156, 14, 136);
    ctx.fillStyle = PALETTE.torchIron;
    ctx.beginPath();
    ctx.moveTo(x - 24, baseY - 166);
    ctx.lineTo(x + 24, baseY - 166);
    ctx.lineTo(x + 15, baseY - 148);
    ctx.lineTo(x - 15, baseY - 148);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = PALETTE.outline;
    ctx.stroke();

    // Outer orange flame tear
    ctx.beginPath();
    ctx.moveTo(x - 15, baseY - 166);
    ctx.quadraticCurveTo(x - 18, baseY - 196, x + sway, baseY - 222 - flick);
    ctx.quadraticCurveTo(x + 18, baseY - 196, x + 15, baseY - 166);
    ctx.closePath();
    ctx.fillStyle = '#ff6b22';
    ctx.fill();

    // Inner bright gold core
    ctx.beginPath();
    ctx.moveTo(x - 8, baseY - 166);
    ctx.quadraticCurveTo(x - 9, baseY - 186, x + sway * 0.6, baseY - 202 - flick * 0.7);
    ctx.quadraticCurveTo(x + 9, baseY - 186, x + 8, baseY - 166);
    ctx.closePath();
    ctx.fillStyle = '#ffe585';
    ctx.fill();
  }

  function drawDojoFloor() {
    // Rich cedar deck gradient
    const floor = ctx.createLinearGradient(0, FIELD.groundY, 0, FIELD.height);
    floor.addColorStop(0, PALETTE.floorTop);
    floor.addColorStop(0.26, '#2d1b18');
    floor.addColorStop(1, PALETTE.floorBase);
    ctx.fillStyle = floor;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);

    // Top deck edge trim
    ctx.fillStyle = PALETTE.floorBeam;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 8);
    ctx.fillStyle = PALETTE.floorLine;
    ctx.fillRect(0, FIELD.groundY + 8, FIELD.width, 3);

    // Perspective wooden plank seams
    ctx.strokeStyle = 'rgba(18, 9, 10, 0.55)';
    ctx.lineWidth = 2;
    const center = FIELD.width * 0.5;
    for (let i = -8; i <= 8; i += 1) {
      const topX = center + i * 76;
      const botX = center + i * 116;
      ctx.beginPath();
      ctx.moveTo(topX, FIELD.groundY + 11);
      ctx.lineTo(botX, FIELD.height);
      ctx.stroke();
    }
    // Horizontal plank joints
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY + 42);
    ctx.lineTo(FIELD.width, FIELD.groundY + 42);
    ctx.moveTo(0, FIELD.groundY + 86);
    ctx.lineTo(FIELD.width, FIELD.groundY + 86);
    ctx.stroke();

    // Subtle arena boundary markers on the dojo boards
    ctx.fillStyle = 'rgba(217, 164, 91, 0.25)';
    ctx.fillRect(FIELD.stageLeft - 3, FIELD.groundY + 12, 6, 30);
    ctx.fillRect(FIELD.stageRight - 3, FIELD.groundY + 12, 6, 30);
  }

  function drawDriftingEmbers(state) {
    const embers = state.embers;
    for (let i = 0; i < embers.length; i += 1) {
      const e = embers[i];
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.phase * 0.5);
      if (e.warm) {
        ctx.fillStyle = 'rgba(255, 168, 72, 0.65)';
        ctx.beginPath();
        ctx.arc(0, 0, e.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Drifting twilight blossom petal
        ctx.fillStyle = 'rgba(255, 198, 212, 0.45)';
        ctx.beginPath();
        ctx.ellipse(0, 0, e.size * 1.4, e.size * 0.7, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawPortraitEmblem(cx, cy, isKai) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 32, 0, Math.PI * 2);
    ctx.fillStyle = isKai ? '#2b1014' : '#0f1f36';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = isKai ? '#ff8c2b' : '#4ad6ff';
    ctx.stroke();

    if (isKai) {
      // Stylized twin ember flame mark
      ctx.beginPath();
      ctx.moveTo(cx, cy - 20);
      ctx.quadraticCurveTo(cx + 18, cy - 2, cx + 10, cy + 16);
      ctx.quadraticCurveTo(cx, cy + 20, cx - 10, cy + 16);
      ctx.quadraticCurveTo(cx - 18, cy - 2, cx, cy - 20);
      ctx.closePath();
      ctx.fillStyle = '#ff5722';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8);
      ctx.quadraticCurveTo(cx + 8, cy + 4, cx, cy + 14);
      ctx.quadraticCurveTo(cx - 8, cy + 4, cx, cy - 8);
      ctx.fillStyle = '#ffe066';
      ctx.fill();
    } else {
      // Stylized frost crystal / crescent emblem
      ctx.strokeStyle = '#6be6ff';
      ctx.lineWidth = 3.2;
      for (let k = 0; k < 3; k += 1) {
        const a = (Math.PI * k) / 3;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(a) * 18, cy - Math.sin(a) * 18);
        ctx.lineTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#e8fcff';
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFighterHud(fighter, isLeft, elapsed) {
    const c = fighter.spec.colors;
    const barW = 446;
    const barH = 30;
    const barY = 44;
    const barX = isLeft ? 104 : FIELD.width - 104 - barW;

    drawPortraitEmblem(isLeft ? 58 : FIELD.width - 58, 62, isLeft);

    // Name + title + round win pips
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.font = `900 24px ${FONT}`;
    ctx.textAlign = isLeft ? 'left' : 'right';
    ctx.lineWidth = 4;
    ctx.strokeStyle = PALETTE.outline;
    const nameX = isLeft ? barX : barX + barW;
    ctx.strokeText(fighter.spec.name, nameX, 34);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(fighter.spec.name, nameX, 34);

    ctx.font = `700 13px ${FONT}`;
    ctx.fillStyle = isLeft ? '#ffb469' : '#8ae8ff';
    ctx.fillText(fighter.spec.title, isLeft ? barX + 58 : barX + barW - 58, 33);

    // Round win diamond pips near center
    for (let w = 0; w < MATCH.roundsToWin; w += 1) {
      const won = w < fighter.wins;
      const px = isLeft ? barX + barW - 14 - w * 26 : barX + 14 + w * 26;
      const py = 26;
      ctx.beginPath();
      ctx.moveTo(px, py - 9);
      ctx.lineTo(px + 9, py);
      ctx.lineTo(px, py + 9);
      ctx.lineTo(px - 9, py);
      ctx.closePath();
      ctx.fillStyle = won ? PALETTE.gold : 'rgba(20, 15, 32, 0.85)';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = won ? '#ffffff' : PALETTE.hudBorder;
      ctx.stroke();
    }

    // Health bar track (classic arcade symmetrical drain toward center timer)
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(barX - 3, barY - 3, barW + 6, barH + 6);

    const hpRatio = Math.max(0, Math.min(1, fighter.health / MATCH.maxHealth));
    const ghostRatio = Math.max(hpRatio, Math.min(1, fighter.ghostHealth / MATCH.maxHealth));
    const hpW = barW * hpRatio;
    const ghostW = barW * ghostRatio;

    // Delayed red ghost damage trail
    ctx.fillStyle = PALETTE.ghostBar;
    if (isLeft) ctx.fillRect(barX + (barW - ghostW), barY, ghostW, barH);
    else ctx.fillRect(barX, barY, ghostW, barH);

    // Active health fill gradient
    const hpGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    if (isLeft) {
      hpGrad.addColorStop(0, c.barStart);
      hpGrad.addColorStop(1, c.barEnd);
      ctx.fillStyle = hpGrad;
      ctx.fillRect(barX + (barW - hpW), barY, hpW, barH);
    } else {
      hpGrad.addColorStop(0, c.barEnd);
      hpGrad.addColorStop(1, c.barStart);
      ctx.fillStyle = hpGrad;
      ctx.fillRect(barX, barY, hpW, barH);
    }

    // Gloss highlight along upper health bar
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(barX, barY, barW, 8);

    // Crisp gold frame
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 3;
    ctx.strokeRect(barX - 2, barY - 2, barW + 4, barH + 4);

    // Numeric health readout inside bar edge
    ctx.font = `800 15px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = isLeft ? 'left' : 'right';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.outline;
    const hpVal = isLeft ? p1HpText(Math.ceil(fighter.health)) : p2HpText(Math.ceil(fighter.health));
    const hpTextX = isLeft ? barX + 10 : barX + barW - 10;
    ctx.strokeText(hpVal, hpTextX, barY + barH * 0.5 + 1);
    ctx.fillText(hpVal, hpTextX, barY + barH * 0.5 + 1);

    // Meter bar directly underneath health
    const mW = 304;
    const mH = 16;
    const mY = barY + barH + 9;
    const mX = isLeft ? barX : barX + barW - mW;
    const mRatio = Math.max(0, Math.min(1, fighter.meter / MATCH.maxMeter));
    const ready = fighter.meter >= MATCH.specialCost;

    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(mX - 2, mY - 2, mW + 4, mH + 4);

    const mGrad = ctx.createLinearGradient(mX, mY, mX + mW, mY);
    mGrad.addColorStop(0, isLeft ? c.meterStart : c.meterEnd);
    mGrad.addColorStop(1, isLeft ? c.meterEnd : c.meterStart);
    ctx.fillStyle = mGrad;
    if (isLeft) ctx.fillRect(mX, mY, mW * mRatio, mH);
    else ctx.fillRect(mX + mW * (1 - mRatio), mY, mW * mRatio, mH);

    // 50% special cost divider tick
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(mX + mW * 0.5 - 1, mY, 2, mH);

    ctx.strokeStyle = ready ? '#ffffff' : 'rgba(201, 166, 107, 0.65)';
    ctx.lineWidth = ready ? 2.4 : 1.8;
    ctx.strokeRect(mX - 1, mY - 1, mW + 2, mH + 2);

    // Special ready callout / percentage
    ctx.font = `800 12px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = isLeft ? 'left' : 'right';
    const pulseAlpha = ready ? 0.8 + Math.sin(elapsed * 12) * 0.2 : 0.82;
    ctx.fillStyle = ready ? `rgba(255, 232, 132, ${pulseAlpha})` : PALETTE.muted;
    const meterLabel = ready
      ? (isLeft ? 'EMBER BOLT READY [R]' : 'FROST FANG READY [;]')
      : (isLeft ? `SPECIAL ${p1MeterText(Math.floor(fighter.meter))}` : `SPECIAL ${p2MeterText(Math.floor(fighter.meter))}`);
    ctx.fillText(meterLabel, isLeft ? mX + mW + 10 : mX - 10, mY + mH * 0.5 + 1);

    // Active combo badge
    if (fighter.comboCount >= 2) {
      ctx.font = `900 22px ${FONT}`;
      ctx.textAlign = isLeft ? 'left' : 'right';
      ctx.lineWidth = 4;
      ctx.strokeStyle = PALETTE.outline;
      const cx = isLeft ? 48 : FIELD.width - 48;
      const comboStr = `${fighter.comboCount} HIT COMBO!`;
      ctx.strokeText(comboStr, cx, 146);
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(comboStr, cx, 146);
    }

    ctx.restore();
  }

  function drawHud(state, screen, muted) {
    drawFighterHud(state.fighters[0], true, state.elapsed);
    drawFighterHud(state.fighters[1], false, state.elapsed);

    // Central Timer Medallion
    const cx = FIELD.width * 0.5;
    ctx.save();
    drawRoundedRect(ctx, cx - 52, 16, 104, 74, 14);
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fill();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.stroke();

    const sec = Math.ceil(state.roundTimer);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 44px ${FONT}`;
    ctx.fillStyle = sec <= 10 ? '#ff595e' : PALETTE.gold;
    ctx.fillText(timerText(sec), cx, 53);

    // Round badge pill beneath timer
    drawRoundedRect(ctx, cx - 48, 94, 96, 22, 10);
    ctx.fillStyle = 'rgba(18, 12, 28, 0.9)';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.stroke();
    ctx.font = `800 12px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(roundText(state.round), cx, 105);

    // Unobtrusive bottom control strip during live gameplay
    if (screen === SCREEN_PLAY) {
      ctx.fillStyle = 'rgba(12, 8, 20, 0.72)';
      ctx.fillRect(0, FIELD.height - 34, FIELD.width, 34);
      ctx.font = `600 13px ${FONT}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffb469';
      ctx.fillText('P1 KAI: A/D Move · W Jump · S Block · F Punch · G Kick · R Ember Bolt', 24, FIELD.height - 17);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#8ae8ff';
      ctx.fillText('P2 RUE: ←/→ Move · ↑ Jump · ↓ Block · K Punch · L Kick · ; Frost Fang', FIELD.width - 24, FIELD.height - 17);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(muted ? 'P Pause · M Unmute' : 'P Pause · M Mute', cx, FIELD.height - 17);
    }
    ctx.restore();
  }

  function drawPhaseBanner(state) {
    if (state.phase !== PHASE_INTRO && state.phase !== PHASE_KO && state.phase !== PHASE_ROUND_END) return;
    const cx = FIELD.width * 0.5;
    const cy = 248;
    ctx.save();
    // Dramatic horizontal lacquer ribbon
    const band = ctx.createLinearGradient(cx - 380, cy, cx + 380, cy);
    band.addColorStop(0, 'rgba(14, 10, 24, 0)');
    band.addColorStop(0.2, 'rgba(14, 10, 24, 0.86)');
    band.addColorStop(0.8, 'rgba(14, 10, 24, 0.86)');
    band.addColorStop(1, 'rgba(14, 10, 24, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(cx - 380, cy - 52, 760, 104);

    ctx.strokeStyle = state.phase === PHASE_KO ? '#ff595e' : PALETTE.gold;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 290, cy - 52);
    ctx.lineTo(cx + 290, cy - 52);
    ctx.moveTo(cx - 290, cy + 52);
    ctx.lineTo(cx + 290, cy + 52);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${state.phase === PHASE_KO ? 68 : 56}px ${FONT}`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = PALETTE.outline;
    ctx.strokeText(state.bannerText, cx, cy - (state.bannerSub ? 8 : 0));
    ctx.fillStyle = state.phase === PHASE_KO ? '#ff6b4a' : PALETTE.gold;
    ctx.fillText(state.bannerText, cx, cy - (state.bannerSub ? 8 : 0));

    if (state.bannerSub) {
      ctx.font = `800 18px ${FONT}`;
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(state.bannerSub, cx, cy + 32);
    }
    ctx.restore();
  }

  function drawTitleOverlay(elapsed) {
    const cx = FIELD.width * 0.5;
    ctx.save();

    // Open-sky title crest positioned cleanly ABOVE the fighters so the live demo duel shines!
    const titleGrad = ctx.createLinearGradient(cx - 260, 142, cx + 260, 212);
    titleGrad.addColorStop(0, '#ff622e');
    titleGrad.addColorStop(0.42, '#ffe066');
    titleGrad.addColorStop(0.58, '#ffffff');
    titleGrad.addColorStop(1, '#48d6ff');

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 84px ${FONT}`;
    ctx.lineWidth = 11;
    ctx.strokeStyle = PALETTE.outline;
    ctx.strokeText('EMBER CLASH', cx, 184);
    ctx.fillStyle = titleGrad;
    ctx.fillText('EMBER CLASH', cx, 184);

    // Subtitle ribbon
    drawRoundedRect(ctx, cx - 220, 232, 440, 32, 16);
    ctx.fillStyle = 'rgba(13, 9, 22, 0.84)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.stroke();
    ctx.font = `800 16px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('DUEL OF THE TWIN FLAMES  ·  2P LOCAL FIGHTER', cx, 249);

    // Compact controls dock along the lower floor so BOTH fighters remain 100% visible!
    const boxW = 1108;
    const boxH = 114;
    const boxX = cx - boxW * 0.5;
    const boxY = 594;
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 14);
    ctx.fillStyle = PALETTE.panelBg;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.stroke();

    // P1 column
    ctx.textAlign = 'left';
    ctx.font = `900 18px ${FONT}`;
    ctx.fillStyle = '#ff7b29';
    ctx.fillText('P1  KAI — EMBER MONK', boxX + 26, boxY + 24);
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('A / D Move   ·   W Jump   ·   S Block', boxX + 26, boxY + 50);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('F Jab (6)   ·   G Kick (10)   ·   R Ember Bolt (12 · 50 Meter)', boxX + 26, boxY + 74);

    // Vertical divider
    ctx.strokeStyle = 'rgba(217, 164, 91, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, boxY + 14);
    ctx.lineTo(cx, boxY + 86);
    ctx.stroke();

    // P2 column
    ctx.textAlign = 'right';
    ctx.font = `900 18px ${FONT}`;
    ctx.fillStyle = '#4ad6ff';
    ctx.fillText('P2  RUE — FROST RONIN', boxX + boxW - 26, boxY + 24);
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('← / → Move   ·   ↑ Jump   ·   ↓ Block', boxX + boxW - 26, boxY + 50);
    ctx.fillStyle = '#9beeff';
    ctx.fillText('K Palm (6)   ·   L Long Kick (10)   ·   ; Frost Fang (14 · 50 Meter)', boxX + boxW - 26, boxY + 74);

    // Pulsing Enter / Click to Fight button pill
    const pulse = 0.92 + Math.sin(elapsed * 6) * 0.08;
    const btnW = 376;
    const btnH = 42;
    drawRoundedRect(ctx, cx - btnW * 0.5, 276, btnW, btnH, 21);
    ctx.fillStyle = `rgba(229, 57, 45, ${0.9 * pulse})`;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = PALETTE.gold;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `900 19px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PRESS ENTER OR CLICK TO FIGHT', cx, 298);

    ctx.font = `700 13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Best of 3 Rounds  ·  P / Esc Pause  ·  M Mute', cx, boxY + boxH - 14);
    ctx.restore();
  }

  function drawPauseOverlay(muted) {
    const cx = FIELD.width * 0.5;
    const cy = FIELD.height * 0.5;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 5, 16, 0.64)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    const w = 740;
    const h = 360;
    drawRoundedRect(ctx, cx - w * 0.5, cy - h * 0.5, w, h, 18);
    ctx.fillStyle = PALETTE.panelBg;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 46px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('PAUSED', cx, cy - 122);

    ctx.font = `800 18px ${FONT}`;
    ctx.fillStyle = '#ff7b29';
    ctx.fillText('P1 KAI — EMBER MONK', cx - 175, cy - 58);
    ctx.fillStyle = '#4ad6ff';
    ctx.fillText('P2 RUE — FROST RONIN', cx + 175, cy - 58);

    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    const p1Lines = ['A / D : Move', 'W : Jump   ·   S : Block (hold)', 'F : Ember Jab (6 dmg)', 'G : Dragon Sweep (10 dmg)', 'R : Ember Bolt (12 dmg, 50 meter)'];
    const p2Lines = ['← / → : Move', '↑ : Jump   ·   ↓ : Block (hold)', 'K : Frost Palm (6 dmg)', 'L : Glacier Thrust (10 dmg)', '; : Frost Fang (14 dmg, 50 meter)'];
    for (let i = 0; i < p1Lines.length; i += 1) {
      ctx.fillText(p1Lines[i], cx - 175, cy - 18 + i * 30);
      ctx.fillText(p2Lines[i], cx + 175, cy - 18 + i * 30);
    }

    ctx.font = `800 18px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`Press P or Esc to Resume   ·   M Audio: ${muted ? 'MUTED' : 'ON'}`, cx, cy + 144);
    ctx.restore();
  }

  function drawWinnerOverlay(state) {
    const winnerIdx = state.winner >= 0 ? state.winner : (state.fighters[0].wins >= state.fighters[1].wins ? 0 : 1);
    const winFighter = state.fighters[winnerIdx];
    const isKai = winnerIdx === 0;
    const cx = FIELD.width * 0.5;

    ctx.save();
    // Upper-mid dramatic victory card positioned cleanly above the winner's raised salute!
    const w = 656;
    const h = 204;
    const x = cx - w * 0.5;
    const y = 122;
    drawRoundedRect(ctx, x, y, w, h, 18);
    ctx.fillStyle = 'rgba(13, 9, 24, 0.90)';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = isKai ? '#ff8c2b' : '#4ad6ff';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 15px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('MATCH COMPLETE  ·  K.O. VICTORY', cx, y + 26);

    ctx.font = `900 60px ${FONT}`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = PALETTE.outline;
    const title = `${winFighter.spec.name} WINS!`;
    ctx.strokeText(title, cx, y + 78);
    ctx.fillStyle = isKai ? '#ff8c2b' : '#5ce1ff';
    ctx.fillText(title, cx, y + 78);

    // Round tally & match summary
    ctx.font = `800 21px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`ROUNDS   KAI  ${state.fighters[0].wins}  —  ${state.fighters[1].wins}  RUE`, cx, y + 124);

    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(
      `KAI Hits ${state.fighters[0].hitsLanded} · Blocks ${state.fighters[0].blocksMade} · Specials ${state.fighters[0].specialsUsed}    |    RUE Hits ${state.fighters[1].hitsLanded} · Blocks ${state.fighters[1].blocksMade} · Specials ${state.fighters[1].specialsUsed}`,
      cx,
      y + 153,
    );

    ctx.font = `900 18px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('PRESS ENTER OR CLICK FOR REMATCH', cx, y + 183);
    ctx.restore();
  }

  /** Paint one complete frame of EMBER CLASH onto the viewport-scaled 1280x720 canvas. */
  function draw(state, screen, muted) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    ctx.beginPath();
    ctx.rect(0, 0, FIELD.width, FIELD.height);
    ctx.clip();

    // Camera shake applied to the arena & combat layer (HUD stays locked and readable)
    ctx.save();
    ctx.translate(state.shakeX, state.shakeY);
    drawSkyAndMountains(state);
    drawDriftingEmbers(state);
    drawDojoFloor();
    drawTorch(126, state.elapsed, 0.2);
    drawTorch(1154, state.elapsed, 2.6);

    // Draw attacking fighter on top so active limbs and smears cleanly overlap defender
    const f0 = state.fighters[0];
    const f1 = state.fighters[1];
    if (f0.state === 'attack' && f1.state !== 'attack') {
      drawFighter(ctx, f1, state.elapsed);
      drawFighter(ctx, f0, state.elapsed);
    } else {
      drawFighter(ctx, f0, state.elapsed);
      drawFighter(ctx, f1, state.elapsed);
    }

    drawProjectiles(ctx, state.projectiles, state.elapsed);
    drawEffects(ctx, state, FONT);
    ctx.restore();

    drawHud(state, screen, muted);

    if (screen === SCREEN_TITLE) {
      drawTitleOverlay(state.elapsed);
    } else if (screen === SCREEN_PAUSED) {
      drawPauseOverlay(muted);
    } else if (screen === SCREEN_OVER || state.phase === PHASE_MATCH_OVER) {
      drawWinnerOverlay(state);
    } else {
      drawPhaseBanner(state);
    }

    // Crisp arcade bezel edge framing the 1280x720 field inside wider viewports
    ctx.strokeStyle = 'rgba(201, 166, 107, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, FIELD.width - 3, FIELD.height - 3);

    ctx.restore();
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
