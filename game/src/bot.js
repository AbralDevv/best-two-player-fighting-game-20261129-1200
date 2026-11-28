// Deterministic fighting-game autopilot for title attract-mode and reproducible screenshot scenes.
// Uses simple martial-arts spacing heuristics: approach when out of range, block incoming attacks
// or projectiles, fire specials when meter is ready, and trade punches/kicks at footsie distance.

import { MATCH } from './config.js';
import { createInputPacket } from './input.js';

export function createBotController(random) {
  const packets = [createInputPacket(), createInputPacket()];
  const timers = [0, 0];
  const intents = ['approach', 'approach'];

  function resetPacket(pkt) {
    pkt.move = 0;
    pkt.jump = false;
    pkt.block = false;
    pkt.punch = false;
    pkt.kick = false;
    pkt.special = false;
    return pkt;
  }

  /**
   * Compute deterministic inputs for fighter `index` (0 or 1).
   * `style`: 'balanced' (normal demo), 'zoner' (favors specials), 'aggressive' (presses attacks),
   * 'passive' (defensive / easier to beat in KO staging).
   */
  function decide(state, index, dt, style = 'balanced') {
    const pkt = resetPacket(packets[index]);
    const self = state.fighters[index];
    const opp = state.fighters[1 - index];
    const dx = opp.x - self.x;
    const dist = Math.abs(dx);
    const dir = dx >= 0 ? 1 : -1;

    timers[index] -= dt;
    if (timers[index] <= 0) {
      timers[index] = 0.16 + random() * 0.22;
      const r = random();
      if (style === 'passive') {
        intents[index] = r < 0.45 ? 'retreat' : r < 0.78 ? 'approach' : 'guard';
      } else if (style === 'zoner') {
        intents[index] = r < 0.50 ? 'space' : r < 0.80 ? 'approach' : 'guard';
      } else {
        intents[index] = r < 0.62 ? 'approach' : r < 0.82 ? 'space' : 'guard';
      }
    }

    // Check for incoming enemy projectile
    let threatProj = null;
    for (let i = 0; i < state.projectiles.length; i += 1) {
      const p = state.projectiles[i];
      if (!p.active || p.owner === index) continue;
      const towardMe = (self.x - p.x) * Math.sign(p.vx) > 0;
      const pDist = Math.abs(self.x - p.x);
      if (towardMe && pDist < 230) {
        threatProj = p;
        break;
      }
    }

    const blockChance = style === 'passive' ? 0.18 : style === 'aggressive' ? 0.35 : 0.48;
    if (threatProj) {
      if (random() < blockChance * 1.2) {
        pkt.block = true;
        return pkt;
      }
      if (Math.abs(self.x - threatProj.x) < 155 && random() < 0.25) {
        pkt.jump = true;
        pkt.move = dir;
        return pkt;
      }
    }

    // React to close enemy melee attack
    if (opp.state === 'attack' && dist < 175 && self.state !== 'attack') {
      if (intents[index] === 'guard' || random() < blockChance * 0.35) {
        pkt.block = true;
        return pkt;
      }
    }

    // Fire special projectile when at mid/far range with enough meter
    const specialThreshold = style === 'zoner' ? 0.28 : style === 'passive' ? 0.04 : 0.14;
    if (self.meter >= MATCH.specialCost && dist > 230 && dist < 760 && random() < specialThreshold) {
      pkt.special = true;
      return pkt;
    }

    const kickRange = self.spec.moves.kick.range + 22;
    const punchRange = self.spec.moves.punch.range + 16;

    if (dist <= punchRange) {
      const r = random();
      if (style === 'passive') {
        if (r < 0.08) pkt.punch = true;
        else if (r < 0.14) pkt.block = true;
        else pkt.move = -dir;
      } else {
        if (r < 0.18) pkt.punch = true;
        else if (r < 0.30) pkt.kick = true;
        else if (r < 0.36 && self.meter >= MATCH.specialCost) pkt.special = true;
        else if (r < 0.44) pkt.block = true;
        else if (intents[index] === 'space') pkt.move = -dir;
      }
      return pkt;
    }

    if (dist <= kickRange) {
      const r = random();
      if (style === 'passive') {
        if (r < 0.06) pkt.kick = true;
        else pkt.move = intents[index] === 'approach' ? dir : 0;
      } else {
        if (r < 0.22) pkt.kick = true;
        else if (r < 0.30) pkt.punch = true;
        else if (r < 0.34 && random() < 0.4) {
          pkt.jump = true;
          pkt.move = dir;
        } else {
          pkt.move = dir;
        }
      }
      return pkt;
    }

    // Out of melee range: advance or maintain zoning spacing
    if (intents[index] === 'retreat' && dist < 440) {
      pkt.move = -dir;
    } else if (intents[index] === 'space' && dist < 340) {
      pkt.move = -dir;
    } else if (intents[index] === 'guard' && dist < 240) {
      pkt.block = true;
    } else {
      pkt.move = dir;
      if (dist > 280 && dist < 420 && style === 'aggressive' && random() < 0.015) {
        pkt.jump = true;
      }
    }
    return pkt;
  }

  return { decide };
}
