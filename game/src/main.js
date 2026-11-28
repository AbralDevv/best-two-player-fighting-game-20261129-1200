// Entrypoint and fixed 1/60 s game loop: manages title attract-mode, live 2P combat,
// pause, match-over rematch, audio triggers, screen-reader announcements, and ?shot= staging.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BLOCK, EVENT_CLASH, EVENT_KICK_HIT, EVENT_KO, EVENT_MATCH, EVENT_PROJECTILE, EVENT_PUNCH_HIT, EVENT_ROUND, EVENT_ROUND_START, EVENT_SPECIAL_HIT, EVENT_TIMEOUT, PHASE_MATCH_OVER } from './world.js';
import { createInput, SYSTEM_CONFIRM, SYSTEM_MUTE, SYSTEM_PAUSE } from './input.js';
import { createBotController } from './bot.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** Maximum delta time accumulated per browser frame so hidden tabs never spiral. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, world, createRandom(seed + 101));
  // Synchronous paint first so single-frame headless captures never snapshot a blank canvas,
  // followed by two animation frames before setting __shotReady.
  renderer.draw(world.state, scene.screen, false);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const attractBot = createBotController(createRandom(seed + 77));
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  // Start attract-mode duel immediately behind the title screen
  world.reset(true);

  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    audio.unlock();
    world.reset(false);
    input.clearQueued();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.playRoundStart();
    announce('Match started. Round 1: Kai versus Rue.');
  }

  function handleSystemActions() {
    const sys = input.takeSystem();
    if (sys & SYSTEM_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Audio muted.' : 'Audio unmuted.');
    }
    if (sys & SYSTEM_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
        startMatch();
        return;
      }
      if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        input.clearQueued();
        announce('Resumed.');
        return;
      }
    }
    if (sys & SYSTEM_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        input.clearQueued();
        announce('Resumed.');
      }
    }
  }

  function handleCombatEvents(events) {
    if (events === 0) return;
    if (events & EVENT_ROUND_START) {
      audio.playRoundStart();
      announce(`Round ${world.state.round}. Fight!`);
    }
    if (events & EVENT_PROJECTILE) {
      const frostActive = world.state.projectiles.some((p) => p.active && p.owner === 1 && p.age < 0.05);
      audio.playProjectile(frostActive);
    }
    if (events & EVENT_CLASH) audio.playClash();
    if (events & EVENT_BLOCK) audio.playBlock();
    if (events & EVENT_PUNCH_HIT) audio.playPunch();
    if (events & (EVENT_KICK_HIT | EVENT_SPECIAL_HIT)) audio.playKick();
    if (events & EVENT_KO) {
      audio.playKo();
      announce(`K.O.! ${world.state.bannerSub}.`);
    }
    if (events & EVENT_TIMEOUT) {
      announce(`Time out! ${world.state.bannerText}.`);
    }
    if (events & EVENT_ROUND) {
      announce(`${world.state.bannerText}. Score: Kai ${world.state.fighters[0].wins}, Rue ${world.state.fighters[1].wins}.`);
    }
    if (events & EVENT_MATCH) {
      screen = SCREEN_OVER;
      audio.playWin();
      announce(`${world.state.bannerText} Final rounds: Kai ${world.state.fighters[0].wins} to Rue ${world.state.fighters[1].wins}. Press Enter for rematch.`);
    }
  }

  function stepSimulation() {
    if (screen === SCREEN_TITLE) {
      const b1 = attractBot.decide(world.state, 0, STEP, 'balanced');
      const b2 = attractBot.decide(world.state, 1, STEP, 'balanced');
      world.step(STEP, b1, b2);
      if (world.state.phase === PHASE_MATCH_OVER) {
        world.reset(true);
      }
      return;
    }

    if (screen === SCREEN_PLAY) {
      const p1 = input.takeP1();
      const p2 = input.takeP2();
      const events = world.step(STEP, p1, p2);
      handleCombatEvents(events);
      return;
    }

    if (screen === SCREEN_OVER) {
      world.step(STEP, null, null);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleSystemActions();

    if (screen !== SCREEN_PAUSED) {
      while (accumulator >= STEP && screen !== SCREEN_PAUSED) {
        stepSimulation();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }

    renderer.draw(world.state, screen, audio.isMuted());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('EMBER CLASH: Duel of the Twin Flames. Press Enter, Space, or click to fight.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
