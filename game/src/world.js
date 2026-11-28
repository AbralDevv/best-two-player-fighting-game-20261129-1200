// Pure fighting-game simulation: rules, frame data, hitboxes, blocking, meter,
// projectiles, particle/popup pools, hit-stop, round timer, and best-of-3 match flow.
// Zero drawing and zero browser dependencies; zero heap allocation after createWorld().

import { COMBAT, FIELD, FIGHTERS, MATCH, PHYSICS, POOLS } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_BLOCK = 2;
export const EVENT_KO = 4;
export const EVENT_ROUND = 8;
export const EVENT_MATCH = 16;
export const EVENT_TIMEOUT = 32;
export const EVENT_PROJECTILE = 64;
export const EVENT_CLASH = 128;
export const EVENT_PUNCH_HIT = 256;
export const EVENT_KICK_HIT = 512;
export const EVENT_SPECIAL_HIT = 1024;
export const EVENT_ROUND_START = 2048;

export const PHASE_INTRO = 'intro';
export const PHASE_FIGHT = 'fight';
export const PHASE_KO = 'ko';
export const PHASE_ROUND_END = 'round_end';
export const PHASE_MATCH_OVER = 'match_over';

export const PARTICLE_SPARK = 0;
export const PARTICLE_RING = 1;
export const PARTICLE_DUST = 2;
export const PARTICLE_EMBER = 3;
export const PARTICLE_SHARD = 4;

const EMPTY_INPUT = Object.freeze({
  move: 0,
  jump: false,
  block: false,
  punch: false,
  kick: false,
  special: false,
});

function createFighter(index) {
  const spec = FIGHTERS[index];
  return {
    index,
    spec,
    x: spec.spawnX,
    y: FIELD.groundY,
    vx: 0,
    vy: 0,
    facing: index === 0 ? 1 : -1,
    health: MATCH.maxHealth,
    ghostHealth: MATCH.maxHealth,
    ghostTimer: 0,
    meter: 0,
    state: 'idle',
    stateT: 0,
    attack: null,
    attackHit: false,
    cooldown: 0,
    blocking: false,
    hitFlash: 0,
    wins: 0,
    bufferedAction: null,
    bufferTimer: 0,
    hitsLanded: 0,
    blocksMade: 0,
    specialsUsed: 0,
    comboCount: 0,
    comboTimer: 0,
  };
}

function resetFighterForRound(fighter, keepMeter) {
  fighter.x = fighter.spec.spawnX;
  fighter.y = FIELD.groundY;
  fighter.vx = 0;
  fighter.vy = 0;
  fighter.facing = fighter.index === 0 ? 1 : -1;
  fighter.health = MATCH.maxHealth;
  fighter.ghostHealth = MATCH.maxHealth;
  fighter.ghostTimer = 0;
  fighter.meter = keepMeter ? Math.floor(fighter.meter * MATCH.meterCarryRatio) : 0;
  fighter.state = 'idle';
  fighter.stateT = 0;
  fighter.attack = null;
  fighter.attackHit = false;
  fighter.cooldown = 0;
  fighter.blocking = false;
  fighter.hitFlash = 0;
  fighter.bufferedAction = null;
  fighter.bufferTimer = 0;
  fighter.comboCount = 0;
  fighter.comboTimer = 0;
}

function boxesOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function createWorld(random) {
  const fighters = [createFighter(0), createFighter(1)];

  const projectiles = [];
  for (let i = 0; i < POOLS.projectiles; i += 1) {
    projectiles.push({
      active: false,
      owner: 0,
      x: 0,
      y: 0,
      vx: 0,
      radius: 24,
      damage: 12,
      hitstun: 0.3,
      knockback: 320,
      hitStop: COMBAT.hitStopSpecial,
      shake: COMBAT.shakeSpecial,
      age: 0,
      trailTimer: 0,
    });
  }

  const particles = [];
  for (let i = 0; i < POOLS.particles; i += 1) {
    particles.push({
      active: false,
      kind: PARTICLE_SPARK,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      life: 0,
      maxLife: 0.3,
      color: '#ffffff',
      angle: 0,
    });
  }

  const popups = [];
  for (let i = 0; i < POOLS.popups; i += 1) {
    popups.push({
      active: false,
      x: 0,
      y: 0,
      vy: -70,
      life: 0,
      maxLife: 0.7,
      text: '',
      color: '#ffffff',
      scale: 1,
    });
  }

  const embers = [];
  for (let i = 0; i < POOLS.embers; i += 1) {
    embers.push({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      phase: 0,
      warm: true,
    });
  }

  const state = {
    fighters,
    projectiles,
    particles,
    popups,
    embers,
    round: 1,
    roundTimer: MATCH.roundSeconds,
    phase: PHASE_INTRO,
    phaseTimer: MATCH.introDuration,
    roundWinner: -1,
    winner: -1,
    hitStop: 0,
    shake: 0,
    shakeX: 0,
    shakeY: 0,
    elapsed: 0,
    cameraX: FIELD.width / 2,
    bannerText: 'ROUND 1',
    bannerSub: 'READY',
    lastImpact: { x: 0, y: 0, active: false, blocked: false, heavy: false, age: 1, color: '#ffbe3d' },
  };

  function seedEmbers() {
    for (let i = 0; i < embers.length; i += 1) {
      const e = embers[i];
      e.x = random() * FIELD.width;
      e.y = 90 + random() * (FIELD.groundY - 90);
      e.vx = -16 - random() * 24;
      e.vy = -10 - random() * 22;
      e.size = 2 + random() * 3.2;
      e.phase = random() * Math.PI * 2;
      e.warm = i % 3 !== 0;
    }
  }

  function clearPools() {
    for (let i = 0; i < projectiles.length; i += 1) projectiles[i].active = false;
    for (let i = 0; i < particles.length; i += 1) particles[i].active = false;
    for (let i = 0; i < popups.length; i += 1) popups[i].active = false;
    state.lastImpact.active = false;
    state.lastImpact.age = 1;
  }

  function spawnParticle(kind, x, y, vx, vy, size, maxLife, color, angle = 0) {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (!p.active) {
        p.active = true;
        p.kind = kind;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.size = size;
        p.life = maxLife;
        p.maxLife = maxLife;
        p.color = color;
        p.angle = angle;
        return;
      }
    }
  }

  function spawnPopup(x, y, text, color, scale = 1) {
    // Avoid overlapping text by clearing any nearby fresh popup at nearly the same position
    for (let i = 0; i < popups.length; i += 1) {
      const existing = popups[i];
      if (existing.active && Math.abs(existing.x - x) < 70 && Math.abs(existing.y - y) < 34) {
        existing.y -= 34;
      }
    }
    for (let i = 0; i < popups.length; i += 1) {
      const p = popups[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.vy = -82;
        p.life = 0.72;
        p.maxLife = 0.72;
        p.text = text;
        p.color = color;
        p.scale = scale;
        return;
      }
    }
  }

  function spawnImpactBurst(x, y, primaryColor, glowColor, heavy, blocked) {
    const count = blocked ? 10 : heavy ? 26 : 16;
    spawnParticle(PARTICLE_RING, x, y, 0, 0, blocked ? 46 : heavy ? 96 : 64, blocked ? 0.18 : 0.24, glowColor, 0);
    if (!blocked && heavy) {
      spawnParticle(PARTICLE_RING, x, y, 0, 0, 128, 0.28, primaryColor, 0);
    }
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (random() - 0.5) * 0.35;
      const speed = (blocked ? 150 : heavy ? 320 : 230) + random() * (heavy ? 360 : 220);
      const size = (blocked ? 5 : heavy ? 12 : 8) + random() * (heavy ? 10 : 6);
      const color = i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? glowColor : primaryColor;
      spawnParticle(
        blocked ? PARTICLE_SHARD : PARTICLE_SPARK,
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - (blocked ? 20 : 45),
        size,
        (blocked ? 0.16 : 0.24) + random() * 0.18,
        color,
        angle,
      );
    }
    state.lastImpact.x = x;
    state.lastImpact.y = y;
    state.lastImpact.active = true;
    state.lastImpact.blocked = blocked;
    state.lastImpact.heavy = heavy;
    state.lastImpact.age = 0;
    state.lastImpact.color = primaryColor;
  }

  function spawnDust(x, y, dir) {
    for (let i = 0; i < 6; i += 1) {
      spawnParticle(
        PARTICLE_DUST,
        x + (random() - 0.5) * 26,
        y - 4,
        dir * (40 + random() * 90) + (random() - 0.5) * 40,
        -25 - random() * 55,
        8 + random() * 8,
        0.25 + random() * 0.16,
        'rgba(220, 185, 155, 0.55)',
        0,
      );
    }
  }

  function startRound(skipIntro = false) {
    clearPools();
    resetFighterForRound(fighters[0], state.round > 1);
    resetFighterForRound(fighters[1], state.round > 1);
    state.roundTimer = MATCH.roundSeconds;
    state.roundWinner = -1;
    state.hitStop = 0;
    state.shake = 0;
    state.shakeX = 0;
    state.shakeY = 0;
    state.cameraX = FIELD.width / 2;
    if (skipIntro) {
      state.phase = PHASE_FIGHT;
      state.phaseTimer = 0;
      state.bannerText = 'FIGHT!';
      state.bannerSub = '';
    } else {
      state.phase = PHASE_INTRO;
      state.phaseTimer = MATCH.introDuration;
      state.bannerText = `ROUND ${state.round}`;
      state.bannerSub = 'PREPARE TO CLASH';
    }
  }

  function reset(skipIntro = false) {
    state.round = 1;
    state.winner = -1;
    state.elapsed = 0;
    for (let i = 0; i < 2; i += 1) {
      fighters[i].wins = 0;
      fighters[i].hitsLanded = 0;
      fighters[i].blocksMade = 0;
      fighters[i].specialsUsed = 0;
    }
    seedEmbers();
    startRound(skipIntro);
  }

  function canAct(fighter) {
    return fighter.state === 'idle' || fighter.state === 'walk' || fighter.state === 'block';
  }

  function queueBufferedAction(fighter, input) {
    if (input.special) {
      fighter.bufferedAction = 'special';
      fighter.bufferTimer = COMBAT.inputBufferTime;
    } else if (input.kick) {
      fighter.bufferedAction = 'kick';
      fighter.bufferTimer = COMBAT.inputBufferTime;
    } else if (input.punch) {
      fighter.bufferedAction = 'punch';
      fighter.bufferTimer = COMBAT.inputBufferTime;
    } else if (input.jump) {
      fighter.bufferedAction = 'jump';
      fighter.bufferTimer = COMBAT.inputBufferTime;
    }
  }

  function startAttack(fighter, moveName) {
    const move = fighter.spec.moves[moveName];
    if (moveName === 'special') {
      if (fighter.meter < move.cost) return false;
      fighter.meter = Math.max(0, fighter.meter - move.cost);
      fighter.specialsUsed += 1;
    }
    fighter.state = 'attack';
    fighter.stateT = 0;
    fighter.attack = moveName;
    fighter.attackHit = false;
    fighter.blocking = false;
    fighter.cooldown = move.startup + move.active + move.recovery;
    if (fighter.y >= FIELD.groundY) {
      // Subtle forward momentum on kicks for crisp martial reach
      fighter.vx = moveName === 'kick' ? fighter.facing * 155 : moveName === 'punch' ? fighter.facing * 70 : -fighter.facing * 45;
    }
    return true;
  }

  function spawnProjectile(fighter) {
    const move = fighter.spec.moves.special;
    for (let i = 0; i < projectiles.length; i += 1) {
      const p = projectiles[i];
      if (!p.active) {
        p.active = true;
        p.owner = fighter.index;
        p.x = fighter.x + fighter.facing * 64;
        p.y = fighter.y + move.projYOffset;
        p.vx = fighter.facing * move.projSpeed;
        p.radius = move.projRadius;
        p.damage = move.damage;
        p.hitstun = move.hitstun;
        p.knockback = move.knockback;
        p.hitStop = move.hitStop;
        p.shake = move.shake;
        p.age = 0;
        p.trailTimer = 0;
        for (let k = 0; k < 10; k += 1) {
          const a = (random() - 0.5) * 1.4;
          const sp = 90 + random() * 210;
          spawnParticle(
            fighter.index === 0 ? PARTICLE_EMBER : PARTICLE_SHARD,
            p.x,
            p.y,
            fighter.facing * Math.cos(a) * sp,
            Math.sin(a) * sp,
            6 + random() * 6,
            0.22 + random() * 0.16,
            k % 2 === 0 ? fighter.spec.colors.glow : fighter.spec.colors.aura,
            a,
          );
        }
        return true;
      }
    }
    return false;
  }

  function resolveHit(attackerIndex, defender, damage, knockback, hitstun, hitStop, shake, hitX, hitY, moveKind, dir, meterGain) {
    let events = 0;
    const attacker = fighters[attackerIndex];
    const groundedBlock = defender.blocking && defender.y >= FIELD.groundY && defender.state === 'block';

    if (groundedBlock) {
      const chip = COMBAT.chipDamage;
      defender.health = Math.max(0, defender.health - chip);
      defender.ghostTimer = MATCH.ghostDelay * 0.6;
      defender.vx = 0; // Block cancels knockback completely
      defender.cooldown = COMBAT.blockStun;
      defender.blocksMade += 1;
      defender.meter = Math.min(MATCH.maxMeter, defender.meter + COMBAT.meterOnBlockDefend);
      attacker.meter = Math.min(MATCH.maxMeter, attacker.meter + COMBAT.meterOnBlockAttack);
      state.hitStop = Math.max(state.hitStop, COMBAT.hitStopBlock);
      state.shake = Math.max(state.shake, COMBAT.shakeBlock);
      spawnImpactBurst(hitX, hitY, '#7ce0ff', '#ffffff', false, true);
      spawnPopup(hitX, hitY - 38, 'BLOCK -1', '#9be7ff', 0.92);
      events |= EVENT_BLOCK;
    } else {
      defender.health = Math.max(0, defender.health - damage);
      defender.ghostTimer = MATCH.ghostDelay;
      defender.vx = dir * knockback;
      if (defender.y < FIELD.groundY) defender.vy = -210;
      defender.state = 'hit';
      defender.stateT = 0;
      defender.attack = null;
      defender.blocking = false;
      defender.cooldown = hitstun;
      defender.hitFlash = 0.14;
      attacker.hitsLanded += 1;
      attacker.comboCount = attacker.comboTimer > 0 ? attacker.comboCount + 1 : 1;
      attacker.comboTimer = 1.15;
      if (meterGain > 0) {
        attacker.meter = Math.min(MATCH.maxMeter, attacker.meter + meterGain);
      }
      defender.meter = Math.min(MATCH.maxMeter, defender.meter + COMBAT.meterOnTakeHit);
      state.hitStop = Math.max(state.hitStop, hitStop);
      state.shake = Math.max(state.shake, shake);
      const heavy = moveKind !== 'punch';
      spawnImpactBurst(hitX, hitY, attacker.spec.colors.aura, attacker.spec.colors.glow, heavy, false);
      const label = moveKind === 'kick' ? `-${damage} KICK!` : moveKind === 'special' ? `-${damage}!` : `-${damage}`;
      spawnPopup(hitX, hitY - 46, label, heavy ? '#ffd166' : '#ffffff', heavy ? 1.22 : 1.0);
      events |= EVENT_HIT;
      if (moveKind === 'punch') events |= EVENT_PUNCH_HIT;
      else if (moveKind === 'kick') events |= EVENT_KICK_HIT;
      else if (moveKind === 'special') events |= EVENT_SPECIAL_HIT;
    }

    if (defender.health <= 0 && state.phase === PHASE_FIGHT) {
      defender.state = 'ko';
      defender.stateT = 0;
      defender.attack = null;
      defender.blocking = false;
      defender.vx = dir * 320;
      defender.vy = -290;
      attacker.state = 'victory';
      attacker.stateT = 0;
      attacker.attack = null;
      attacker.blocking = false;
      attacker.vx = 0;
      state.phase = PHASE_KO;
      state.phaseTimer = MATCH.koSlowDuration;
      state.roundWinner = attackerIndex;
      state.bannerText = 'K.O.!';
      state.bannerSub = `${attacker.spec.name} TAKES THE ROUND`;
      state.hitStop = 0.11;
      state.shake = COMBAT.shakeKo;
      spawnImpactBurst(hitX, hitY, attacker.spec.colors.aura, '#ffffff', true, false);
      events |= EVENT_KO;
    }
    return events;
  }

  function finishRoundAward(winnerIndex) {
    let events = EVENT_ROUND;
    if (winnerIndex === 0 || winnerIndex === 1) {
      fighters[winnerIndex].wins += 1;
      if (fighters[winnerIndex].wins >= MATCH.roundsToWin) {
        state.winner = winnerIndex;
        state.phase = PHASE_MATCH_OVER;
        state.phaseTimer = 0;
        state.bannerText = `${fighters[winnerIndex].spec.name} WINS!`;
        state.bannerSub = `${fighters[0].wins} — ${fighters[1].wins}`;
        events |= EVENT_MATCH;
        return events;
      }
      state.bannerText = `${fighters[winnerIndex].spec.name} WINS ROUND ${state.round}`;
      state.bannerSub = `NEXT: ROUND ${state.round + 1}`;
    } else {
      state.bannerText = 'TIME DRAW';
      state.bannerSub = `REPLAYING ROUND ${state.round}`;
    }
    state.phase = PHASE_ROUND_END;
    state.phaseTimer = MATCH.roundBannerDuration;
    return events;
  }

  function updateFighterInput(fighter, opponent, input, dt) {
    let events = 0;
    queueBufferedAction(fighter, input);
    if (fighter.bufferTimer > 0) {
      fighter.bufferTimer = Math.max(0, fighter.bufferTimer - dt);
      if (fighter.bufferTimer === 0) fighter.bufferedAction = null;
    }

    const grounded = fighter.y >= FIELD.groundY;
    if (grounded && (fighter.state === 'idle' || fighter.state === 'walk' || fighter.state === 'block')) {
      fighter.facing = opponent.x >= fighter.x ? 1 : -1;
    }

    if (fighter.state === 'attack') {
      const move = fighter.spec.moves[fighter.attack];
      if (fighter.attack === 'special' && !fighter.attackHit && fighter.stateT >= move.startup) {
        fighter.attackHit = true;
        if (spawnProjectile(fighter)) events |= EVENT_PROJECTILE;
      }
      if (fighter.cooldown <= 0) {
        fighter.attack = null;
        fighter.state = grounded ? 'idle' : 'jump';
        fighter.stateT = 0;
      }
      return events;
    }

    if (fighter.state === 'hit') {
      if (fighter.cooldown <= 0 && grounded) {
        fighter.state = 'idle';
        fighter.stateT = 0;
      }
      return events;
    }

    if (fighter.state === 'block' && fighter.cooldown > 0) {
      fighter.blocking = true;
      return events;
    }

    if (!grounded) {
      // Air control and air melee attacks
      if (input.move !== 0) {
        fighter.vx += input.move * fighter.spec.walkSpeed * 2.2 * dt;
        const maxAir = fighter.spec.walkSpeed * 1.05;
        fighter.vx = Math.max(-maxAir, Math.min(maxAir, fighter.vx));
      }
      fighter.blocking = false;
      if (fighter.bufferedAction === 'kick' || fighter.bufferedAction === 'punch') {
        const chosen = fighter.bufferedAction;
        fighter.bufferedAction = null;
        fighter.bufferTimer = 0;
        startAttack(fighter, chosen);
      }
      return events;
    }

    // Grounded actionable state: consume buffered action first for snappy input feel
    if (canAct(fighter) && fighter.bufferedAction !== null) {
      const act = fighter.bufferedAction;
      if (act === 'special' && fighter.meter >= MATCH.specialCost) {
        fighter.bufferedAction = null;
        fighter.bufferTimer = 0;
        startAttack(fighter, 'special');
        return events;
      }
      if (act === 'kick' || act === 'punch') {
        fighter.bufferedAction = null;
        fighter.bufferTimer = 0;
        startAttack(fighter, act);
        return events;
      }
      if (act === 'jump') {
        fighter.bufferedAction = null;
        fighter.bufferTimer = 0;
        fighter.vy = fighter.spec.jumpVelocity;
        fighter.vx = input.move * fighter.spec.walkSpeed * 0.92;
        fighter.y = FIELD.groundY - 1;
        fighter.state = 'jump';
        fighter.stateT = 0;
        fighter.blocking = false;
        spawnDust(fighter.x, FIELD.groundY, -fighter.facing);
        return events;
      }
      // If special was buffered without enough meter, drop buffer so fighter isn't stuck
      if (act === 'special') {
        fighter.bufferedAction = null;
        fighter.bufferTimer = 0;
      }
    }

    // Blocking (hold down/S while grounded and not attacking)
    if (input.block) {
      fighter.blocking = true;
      fighter.vx = 0;
      if (fighter.state !== 'block') {
        fighter.state = 'block';
        fighter.stateT = 0;
      }
      return events;
    }

    fighter.blocking = false;
    if (input.move !== 0) {
      const movingForward = input.move === fighter.facing;
      const speed = movingForward ? fighter.spec.walkSpeed : fighter.spec.backSpeed;
      fighter.vx = input.move * speed;
      if (fighter.state !== 'walk') {
        fighter.state = 'walk';
        fighter.stateT = 0;
      }
    } else {
      fighter.vx = 0;
      if (fighter.state !== 'idle') {
        fighter.state = 'idle';
        fighter.stateT = 0;
      }
    }
    return events;
  }

  function updatePhysics(fighter, dt) {
    const wasAirborne = fighter.y < FIELD.groundY;
    fighter.stateT += dt;
    if (fighter.cooldown > 0) fighter.cooldown = Math.max(0, fighter.cooldown - dt);
    if (fighter.hitFlash > 0) fighter.hitFlash = Math.max(0, fighter.hitFlash - dt);
    if (fighter.comboTimer > 0) {
      fighter.comboTimer = Math.max(0, fighter.comboTimer - dt);
      if (fighter.comboTimer === 0) fighter.comboCount = 0;
    }

    if (fighter.ghostTimer > 0) {
      fighter.ghostTimer = Math.max(0, fighter.ghostTimer - dt);
    } else if (fighter.ghostHealth > fighter.health) {
      fighter.ghostHealth = Math.max(fighter.health, fighter.ghostHealth - MATCH.ghostSpeed * dt);
    } else {
      fighter.ghostHealth = fighter.health;
    }

    fighter.x += fighter.vx * dt;
    fighter.y += fighter.vy * dt;

    if (fighter.y < FIELD.groundY) {
      fighter.vy += PHYSICS.gravity * dt;
      if (fighter.vx > 0) fighter.vx = Math.max(0, fighter.vx - PHYSICS.airDrag * dt);
      else if (fighter.vx < 0) fighter.vx = Math.min(0, fighter.vx + PHYSICS.airDrag * dt);
    } else {
      fighter.y = FIELD.groundY;
      if (wasAirborne) {
        fighter.vy = 0;
        spawnDust(fighter.x, FIELD.groundY, 0);
        if (fighter.state === 'jump') {
          fighter.state = 'idle';
          fighter.stateT = 0;
        }
      }
      if (fighter.state !== 'walk') {
        const decel = PHYSICS.friction * dt;
        if (Math.abs(fighter.vx) <= decel) fighter.vx = 0;
        else fighter.vx -= Math.sign(fighter.vx) * decel;
      }
    }

    const halfW = PHYSICS.bodyWidth * 0.5;
    if (fighter.x < FIELD.stageLeft + halfW) fighter.x = FIELD.stageLeft + halfW;
    if (fighter.x > FIELD.stageRight - halfW) fighter.x = FIELD.stageRight - halfW;
  }

  function resolvePushboxes() {
    const a = fighters[0];
    const b = fighters[1];
    if (a.state === 'ko' || b.state === 'ko') return;
    // Allow jumping cross-ups cleanly when vertical distance separates fighters
    if (Math.abs(a.y - b.y) > 95) return;
    const minDist = PHYSICS.bodyWidth * 0.94;
    const dx = b.x - a.x;
    const absDx = Math.abs(dx);
    if (absDx < minDist) {
      const push = (minDist - absDx) * 0.5 * PHYSICS.pushStrength;
      const sign = dx === 0 ? (a.index < b.index ? 1 : -1) : Math.sign(dx);
      a.x -= sign * push;
      b.x += sign * push;
      const halfW = PHYSICS.bodyWidth * 0.5;
      a.x = Math.max(FIELD.stageLeft + halfW, Math.min(FIELD.stageRight - halfW, a.x));
      b.x = Math.max(FIELD.stageLeft + halfW, Math.min(FIELD.stageRight - halfW, b.x));
    }
  }

  function checkMeleeHits() {
    let events = 0;
    for (let i = 0; i < 2; i += 1) {
      const attacker = fighters[i];
      const defender = fighters[1 - i];
      if (state.phase !== PHASE_FIGHT) break;
      if (attacker.state !== 'attack' || attacker.attackHit) continue;
      if (attacker.attack !== 'punch' && attacker.attack !== 'kick') continue;
      const move = attacker.spec.moves[attacker.attack];
      if (attacker.stateT < move.startup || attacker.stateT > move.startup + move.active) continue;

      const hitW = move.range;
      const hitH = move.hitHeight;
      const hitX = attacker.facing > 0 ? attacker.x + 10 : attacker.x - 10 - hitW;
      const hitY = attacker.y + move.hitYOffset - hitH * 0.5;

      const defH = defender.blocking ? PHYSICS.crouchHeight : PHYSICS.bodyHeight;
      const defX = defender.x - PHYSICS.bodyWidth * 0.5;
      const defY = defender.y - defH;

      if (boxesOverlap(hitX, hitY, hitW, hitH, defX, defY, PHYSICS.bodyWidth, defH)) {
        attacker.attackHit = true;
        const contactX = defender.x - attacker.facing * (PHYSICS.bodyWidth * 0.35);
        const contactY = attacker.y + move.hitYOffset;
        events |= resolveHit(
          i,
          defender,
          move.damage,
          move.knockback,
          move.hitstun,
          move.hitStop,
          move.shake,
          contactX,
          contactY,
          attacker.attack,
          attacker.facing,
          move.meterGain,
        );
      }
    }
    return events;
  }

  function updateProjectiles(dt) {
    let events = 0;
    for (let i = 0; i < projectiles.length; i += 1) {
      const p = projectiles[i];
      if (!p.active) continue;
      p.x += p.vx * dt;
      p.age += dt;
      p.trailTimer -= dt;
      if (p.trailTimer <= 0) {
        p.trailTimer = 0.022;
        const spec = FIGHTERS[p.owner];
        spawnParticle(
          p.owner === 0 ? PARTICLE_EMBER : PARTICLE_SHARD,
          p.x - Math.sign(p.vx) * (p.radius * 0.5),
          p.y + (random() - 0.5) * p.radius * 0.8,
          -p.vx * 0.16 + (random() - 0.5) * 40,
          (random() - 0.5) * 70 - (p.owner === 0 ? 30 : 0),
          5 + random() * 6,
          0.18 + random() * 0.12,
          random() > 0.45 ? spec.colors.aura : spec.colors.glow,
          random() * Math.PI * 2,
        );
      }
      if (p.x < -80 || p.x > FIELD.width + 80) {
        p.active = false;
      }
    }

    // Projectile-vs-projectile clash
    for (let i = 0; i < projectiles.length; i += 1) {
      const a = projectiles[i];
      if (!a.active) continue;
      for (let j = i + 1; j < projectiles.length; j += 1) {
        const b = projectiles[j];
        if (!b.active || a.owner === b.owner) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const r = a.radius + b.radius;
        if (dx * dx + dy * dy <= r * r) {
          const cx = (a.x + b.x) * 0.5;
          const cy = (a.y + b.y) * 0.5;
          a.active = false;
          b.active = false;
          state.hitStop = Math.max(state.hitStop, COMBAT.hitStopClash);
          state.shake = Math.max(state.shake, COMBAT.shakeSpecial);
          spawnImpactBurst(cx, cy, '#ff8c2b', '#6ee7ff', true, false);
          spawnPopup(cx, cy - 38, 'CLASH!', '#ffd166', 1.15);
          events |= EVENT_CLASH;
          break;
        }
      }
    }

    // Projectile-vs-fighter hits
    if (state.phase === PHASE_FIGHT) {
      for (let i = 0; i < projectiles.length; i += 1) {
        const p = projectiles[i];
        if (!p.active) continue;
        const defender = fighters[1 - p.owner];
        if (defender.state === 'ko') continue;
        const defH = defender.blocking ? PHYSICS.crouchHeight : PHYSICS.bodyHeight;
        const defX = defender.x - PHYSICS.bodyWidth * 0.5;
        const defY = defender.y - defH;
        const px = p.x - p.radius;
        const py = p.y - p.radius;
        if (boxesOverlap(px, py, p.radius * 2, p.radius * 2, defX, defY, PHYSICS.bodyWidth, defH)) {
          p.active = false;
          events |= resolveHit(
            p.owner,
            defender,
            p.damage,
            p.knockback,
            p.hitstun,
            p.hitStop,
            p.shake,
            p.x,
            p.y,
            'special',
            Math.sign(p.vx) || 1,
            0,
          );
        }
      }
    }
    return events;
  }

  function updateParticlesAndEmbers(dt) {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind !== PARTICLE_RING) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy = p.kind === PARTICLE_SPARK ? p.vy * 0.94 + 240 * dt : p.vy * 0.96;
      }
    }

    for (let i = 0; i < popups.length; i += 1) {
      const p = popups[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.y += p.vy * dt;
      p.vy *= 0.92;
    }

    for (let i = 0; i < embers.length; i += 1) {
      const e = embers[i];
      e.phase += dt * 1.9;
      e.x += (e.vx + Math.sin(e.phase) * 14) * dt;
      e.y += e.vy * dt;
      if (e.x < -16) e.x = FIELD.width + 16;
      if (e.y < 60) {
        e.y = FIELD.groundY - 12;
        e.x = random() * FIELD.width;
      }
    }

    if (state.lastImpact.active) {
      state.lastImpact.age += dt;
      if (state.lastImpact.age > 0.16) state.lastImpact.active = false;
    }
  }

  /**
   * Advance the fighting game by one fixed step `dt`.
   * Returns a bitmask of EVENT_* flags so the caller can trigger audio or announcements.
   */
  function step(dt, p1Input, p2Input) {
    const in1 = p1Input || EMPTY_INPUT;
    const in2 = p2Input || EMPTY_INPUT;
    let events = 0;
    state.elapsed += dt;

    // Camera smoothly tracks the midpoint of the two fighters for subtle parallax depth
    const midX = (fighters[0].x + fighters[1].x) * 0.5;
    state.cameraX += (midX - state.cameraX) * Math.min(1, dt * 8);

    // Decay screen shake deterministically via trig wave (no extra RNG consumption needed)
    if (state.shake > 0.1) {
      state.shakeX = Math.sin(state.elapsed * 95) * state.shake;
      state.shakeY = Math.cos(state.elapsed * 123) * state.shake * 0.7;
      state.shake = Math.max(0, state.shake - dt * 52);
    } else {
      state.shake = 0;
      state.shakeX = 0;
      state.shakeY = 0;
    }

    // Hit-stop freeze: hold fighter poses and impact sparks crisp for a few frames!
    if (state.hitStop > 0) {
      state.hitStop = Math.max(0, state.hitStop - dt);
      // Buffer player inputs even during hit-stop so attacks come out on frame 1 after freeze
      if (state.phase === PHASE_FIGHT) {
        queueBufferedAction(fighters[0], in1);
        queueBufferedAction(fighters[1], in2);
      }
      return events;
    }

    const simDt = state.phase === PHASE_KO ? dt * MATCH.koSlowScale : dt;

    if (state.phase === PHASE_INTRO) {
      state.phaseTimer -= dt;
      state.bannerText = state.phaseTimer > 0.28 ? `ROUND ${state.round}` : 'FIGHT!';
      state.bannerSub = state.phaseTimer > 0.28 ? 'DUEL OF THE TWIN FLAMES' : '';
      updatePhysics(fighters[0], simDt);
      updatePhysics(fighters[1], simDt);
      updateParticlesAndEmbers(simDt);
      if (state.phaseTimer <= 0) {
        state.phase = PHASE_FIGHT;
        state.phaseTimer = 0;
        events |= EVENT_ROUND_START;
      }
      return events;
    }

    if (state.phase === PHASE_FIGHT) {
      events |= updateFighterInput(fighters[0], fighters[1], in1, simDt);
      events |= updateFighterInput(fighters[1], fighters[0], in2, simDt);
      updatePhysics(fighters[0], simDt);
      updatePhysics(fighters[1], simDt);
      resolvePushboxes();
      events |= checkMeleeHits();
      events |= updateProjectiles(simDt);
      updateParticlesAndEmbers(simDt);

      if (state.phase === PHASE_FIGHT) {
        state.roundTimer = Math.max(0, state.roundTimer - simDt);
        if (state.roundTimer <= 0) {
          events |= EVENT_TIMEOUT;
          let winnerIdx = -1;
          if (fighters[0].health > fighters[1].health) winnerIdx = 0;
          else if (fighters[1].health > fighters[0].health) winnerIdx = 1;
          state.roundWinner = winnerIdx;
          if (winnerIdx >= 0) {
            fighters[winnerIdx].state = 'victory';
            fighters[winnerIdx].stateT = 0;
            fighters[winnerIdx].vx = 0;
          }
          events |= finishRoundAward(winnerIdx);
        }
      }
      return events;
    }

    if (state.phase === PHASE_KO) {
      state.phaseTimer -= dt;
      updatePhysics(fighters[0], simDt);
      updatePhysics(fighters[1], simDt);
      updateProjectiles(simDt);
      updateParticlesAndEmbers(simDt);
      if (state.phaseTimer <= 0) {
        events |= finishRoundAward(state.roundWinner);
      }
      return events;
    }

    if (state.phase === PHASE_ROUND_END) {
      state.phaseTimer -= dt;
      updatePhysics(fighters[0], simDt);
      updatePhysics(fighters[1], simDt);
      updateParticlesAndEmbers(simDt);
      if (state.phaseTimer <= 0) {
        if (state.roundWinner !== -1) state.round += 1;
        startRound(false);
      }
      return events;
    }

    // PHASE_MATCH_OVER: keep embers, victory aura, and settling physics alive
    updatePhysics(fighters[0], simDt);
    updatePhysics(fighters[1], simDt);
    updateParticlesAndEmbers(simDt);
    return events;
  }

  reset(false);
  return { state, reset, startRound, step };
}
