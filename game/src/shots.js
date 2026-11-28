// Reproducible screenshot staging for ?shot=start|play|clash|end.
// Every shot plays the REAL simulation rules forward from a fresh world using deterministic
// seeded inputs and bot decisions — never hardcoding fake positions or fake HUD states.

import { MATCH, STEP } from './config.js';
import { createBotController } from './bot.js';
import { createInputPacket } from './input.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { EVENT_KICK_HIT, EVENT_MATCH, PHASE_FIGHT, PHASE_MATCH_OVER } from './world.js';

function clearPacket(p) {
  p.move = 0;
  p.jump = false;
  p.block = false;
  p.punch = false;
  p.kick = false;
  p.special = false;
  return p;
}

/**
 * Advance `world` deterministically to the requested shot scene:
 * - start: title screen over a lively mid-round attract-mode duel (both fighters standing,
 *          healthy-ish bars, Ember Bolt flying toward Rue's glowing Frost guard shield)
 * - play: mid-fight showing drained health bars, meter gauges, and twin projectiles flying
 * - clash: exact hit-stop frame when a kick connects with crisp starburst & single damage popup
 * - end: K.O. match-complete screen with loser down, winner posing, and round tally
 */
export function stageShot(name, world, random) {
  const bot = createBotController(random);
  const p1 = createInputPacket();
  const p2 = createInputPacket();

  if (name === 'play') {
    // Advance into Round 2 (so a round-win pip is visibly lit!) with mid-round drained health,
    // centered framing, Kai launching a blazing Ember Bolt across the dojo while Rue braces
    // behind his glowing Frost guard shield — showcasing ranged projectiles AND readable blocking!
    world.reset(true);
    let launched = false;
    let flightFrames = 0;

    for (let stepIdx = 0; stepIdx < 3600; stepIdx += 1) {
      const f0 = world.state.fighters[0];
      const f1 = world.state.fighters[1];
      const dist = Math.abs(f1.x - f0.x);

      // Finish Round 1 briskly so Round 2 has 1 round pip lit on the HUD
      if (world.state.round === 1) {
        const in1 = bot.decide(world.state, 0, STEP, 'aggressive');
        const in2 = bot.decide(world.state, 1, STEP, 'passive');
        world.step(STEP, in1, in2);
        continue;
      }

      let in1 = bot.decide(world.state, 0, STEP, 'balanced');
      let in2 = bot.decide(world.state, 1, STEP, 'balanced');

      if (!launched && world.state.phase === PHASE_FIGHT && f0.health <= 82 && f1.health <= 70 && f0.meter >= MATCH.specialCost) {
        clearPacket(p1);
        clearPacket(p2);
        const midX = (f0.x + f1.x) * 0.5;
        if (dist < 440) {
          p1.move = f0.x < f1.x ? -1 : 1;
          p2.move = f1.x > f0.x ? 1 : -1;
        } else if (midX > 700) {
          p1.move = -1;
          p2.move = -1;
        } else if (midX < 580) {
          p1.move = 1;
          p2.move = 1;
        } else {
          p1.special = true;
          p2.block = true;
        }
        in1 = p1;
        in2 = p2;
      } else if (launched) {
        clearPacket(p1);
        clearPacket(p2);
        // Keep Rue braced in his visible cyan Guard Shield as Ember Bolt streaks mid-air!
        p2.block = true;
        in1 = p1;
        in2 = p2;
      }

      world.step(STEP, in1, in2);

      if (world.state.round >= 2 && world.state.phase === PHASE_FIGHT) {
        const activeProj = world.state.projectiles.find((pr) => pr.active && pr.owner === 0);
        if (activeProj) {
          launched = true;
          flightFrames += 1;
          const midDist = Math.abs(activeProj.x - (f0.x + f1.x) * 0.5);
          if (flightFrames >= 12 && midDist < 70) break;
        }
      }
      if (world.state.phase === PHASE_MATCH_OVER) break;
    }
    return { screen: SCREEN_PLAY };
  }

  if (name === 'clash') {
    // Play real exchanges until both fighters have worn health bars and comfortable spacing,
    // then capture the exact hit-stop frame of a clean heavy kick landing with unobstructed silhouettes!
    world.reset(true);
    let setupKick = false;
    for (let stepIdx = 0; stepIdx < 1800; stepIdx += 1) {
      const f0 = world.state.fighters[0];
      const f1 = world.state.fighters[1];
      const dist = Math.abs(f1.x - f0.x);

      let in1 = bot.decide(world.state, 0, STEP, 'aggressive');
      let in2 = bot.decide(world.state, 1, STEP, 'balanced');

      // Once both fighters have traded realistic damage, set up a clean max-range Dragon Sweep kick!
      if (!setupKick && f0.health <= 78 && f1.health <= 74 && f0.health > 24 && f1.health > 24) {
        setupKick = true;
      }
      if (setupKick) {
        clearPacket(p1);
        clearPacket(p2);
        const dir = f1.x >= f0.x ? 1 : -1;
        if (dist > 142) {
          p1.move = dir;
        } else if (dist < 118) {
          p1.move = -dir;
        } else {
          // Wait until previous floating popups clear so only ONE crisp "-10 KICK!" appears
          const activePops = world.state.popups.some((pop) => pop.active);
          if (!activePops && f0.state !== 'attack' && f1.state !== 'hit') {
            p1.kick = true;
          }
        }
        in1 = p1;
        in2 = p2;
      }

      const events = world.step(STEP, in1, in2);
      if (setupKick && (events & EVENT_KICK_HIT)) {
        break;
      }
      if (world.state.phase === PHASE_MATCH_OVER) {
        world.reset(true);
        setupKick = false;
      }
    }
    return { screen: SCREEN_PLAY };
  }

  if (name === 'end') {
    // Run a complete best-of-3 match through real combat until a fighter wins 2 rounds by K.O.!
    world.reset(true);
    for (let stepIdx = 0; stepIdx < 7200; stepIdx += 1) {
      const style1 = world.state.round === 2 ? 'balanced' : 'aggressive';
      const style2 = world.state.round === 2 ? 'aggressive' : 'passive';
      const in1 = bot.decide(world.state, 0, STEP, style1);
      const in2 = bot.decide(world.state, 1, STEP, style2);
      const events = world.step(STEP, in1, in2);
      if ((events & EVENT_MATCH) || world.state.phase === PHASE_MATCH_OVER) {
        // Advance 46 frames so the defeated fighter settles cleanly on the dojo floor,
        // old damage popups finish fading, and the victor completes their raised salute
        for (let settle = 0; settle < 46; settle += 1) {
          world.step(STEP, clearPacket(p1), clearPacket(p2));
        }
        break;
      }
    }
    return { screen: SCREEN_OVER };
  }

  // Default: 'start' (the COVER shot!) — title screen over an active symmetrical mid-duel
  // where BOTH fighters are alive (~70-85 HP), centered beneath the Torii gate,
  // with an iconic Ember Bolt vs Frost Fang exchange lighting up the center of the arena!
  world.reset(true);
  let readyToShoot = false;
  let flightFrames = 0;
  for (let stepIdx = 0; stepIdx < 1200; stepIdx += 1) {
    const f0 = world.state.fighters[0];
    const f1 = world.state.fighters[1];
    const dist = Math.abs(f1.x - f0.x);
    let in1 = bot.decide(world.state, 0, STEP, 'balanced');
    let in2 = bot.decide(world.state, 1, STEP, 'balanced');

    if (!readyToShoot && f0.health <= 88 && f1.health <= 88 && f0.meter >= MATCH.specialCost && f1.meter >= MATCH.specialCost) {
      readyToShoot = true;
    }

    if (readyToShoot) {
      clearPacket(p1);
      clearPacket(p2);
      // Frame both fighters nicely around center Torii gate (~440px apart) then fire twin specials!
      const midX = (f0.x + f1.x) * 0.5;
      if (dist < 420) {
        p1.move = f0.x < f1.x ? -1 : 1;
        p2.move = f1.x > f0.x ? 1 : -1;
      } else if (midX > 700) {
        p1.move = -1;
        p2.move = -1;
      } else if (midX < 580) {
        p1.move = 1;
        p2.move = 1;
      } else {
        if (f0.meter >= MATCH.specialCost) p1.special = true;
        if (f1.meter >= MATCH.specialCost) p2.special = true;
      }
      in1 = p1;
      in2 = p2;
    }

    world.step(STEP, in1, in2);

    let activeCount = 0;
    for (let k = 0; k < world.state.projectiles.length; k += 1) {
      if (world.state.projectiles[k].active) activeCount += 1;
    }
    if (activeCount >= 1 && world.state.phase === PHASE_FIGHT) {
      flightFrames += 1;
      if ((activeCount >= 2 && flightFrames >= 12) || flightFrames >= 18) break;
    }
    if (world.state.phase !== PHASE_FIGHT) {
      world.reset(true);
      readyToShoot = false;
      flightFrames = 0;
    }
  }
  return { screen: SCREEN_TITLE };
}
