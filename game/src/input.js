// Two-player local keyboard input and pointer confirmation.
// Held keys drive movement and blocking for both fighters simultaneously; one-shot attack,
// jump, pause, mute, and confirm presses are queued and consumed once per simulation step.

export const SYSTEM_CONFIRM = 1;
export const SYSTEM_PAUSE = 2;
export const SYSTEM_MUTE = 4;

const GAME_KEYS = new Set([
  'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'KeyG', 'KeyR',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyK', 'KeyL', 'Semicolon',
  'Enter', 'Space', 'KeyP', 'Escape', 'KeyM',
]);

function makeFighterState() {
  return {
    left: false,
    right: false,
    block: false,
    jumpQueued: false,
    punchQueued: false,
    kickQueued: false,
    specialQueued: false,
  };
}

/** Create an empty per-frame fighter input packet (reused with zero per-frame allocation). */
export function createInputPacket() {
  return {
    move: 0,
    jump: false,
    block: false,
    punch: false,
    kick: false,
    special: false,
  };
}

export function createInput(target) {
  const p1 = makeFighterState();
  const p2 = makeFighterState();
  const p1Packet = createInputPacket();
  const p2Packet = createInputPacket();
  let systemActions = 0;

  function onKeyDown(event) {
    const code = event.code;
    if (!GAME_KEYS.has(code)) return;
    event.preventDefault();

    // Player 1 — Kai: A/D move, W jump, S block, F punch, G kick, R special
    if (code === 'KeyA') p1.left = true;
    else if (code === 'KeyD') p1.right = true;
    else if (code === 'KeyS') p1.block = true;
    else if (code === 'KeyW' && !event.repeat) p1.jumpQueued = true;
    else if (code === 'KeyF' && !event.repeat) p1.punchQueued = true;
    else if (code === 'KeyG' && !event.repeat) p1.kickQueued = true;
    else if (code === 'KeyR' && !event.repeat) p1.specialQueued = true;
    // Player 2 — Rue: Arrows move/jump/block, K punch, L kick, ; special
    else if (code === 'ArrowLeft') p2.left = true;
    else if (code === 'ArrowRight') p2.right = true;
    else if (code === 'ArrowDown') p2.block = true;
    else if (code === 'ArrowUp' && !event.repeat) p2.jumpQueued = true;
    else if (code === 'KeyK' && !event.repeat) p2.punchQueued = true;
    else if (code === 'KeyL' && !event.repeat) p2.kickQueued = true;
    else if (code === 'Semicolon' && !event.repeat) p2.specialQueued = true;
    // System controls
    else if ((code === 'Enter' || code === 'Space') && !event.repeat) systemActions |= SYSTEM_CONFIRM;
    else if ((code === 'KeyP' || code === 'Escape') && !event.repeat) systemActions |= SYSTEM_PAUSE;
    else if (code === 'KeyM' && !event.repeat) systemActions |= SYSTEM_MUTE;
  }

  function onKeyUp(event) {
    const code = event.code;
    if (code === 'KeyA') p1.left = false;
    else if (code === 'KeyD') p1.right = false;
    else if (code === 'KeyS') p1.block = false;
    else if (code === 'ArrowLeft') p2.left = false;
    else if (code === 'ArrowRight') p2.right = false;
    else if (code === 'ArrowDown') p2.block = false;
  }

  function releaseAll() {
    p1.left = p1.right = p1.block = false;
    p1.jumpQueued = p1.punchQueued = p1.kickQueued = p1.specialQueued = false;
    p2.left = p2.right = p2.block = false;
    p2.jumpQueued = p2.punchQueued = p2.kickQueued = p2.specialQueued = false;
  }

  function fillPacket(src, dst) {
    dst.move = (src.right ? 1 : 0) - (src.left ? 1 : 0);
    dst.block = src.block;
    dst.jump = src.jumpQueued;
    dst.punch = src.punchQueued;
    dst.kick = src.kickQueued;
    dst.special = src.specialQueued;
    src.jumpQueued = false;
    src.punchQueued = false;
    src.kickQueued = false;
    src.specialQueued = false;
    return dst;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', releaseAll);
  target.addEventListener('pointerdown', () => {
    systemActions |= SYSTEM_CONFIRM;
  });

  return {
    takeP1() {
      return fillPacket(p1, p1Packet);
    },
    takeP2() {
      return fillPacket(p2, p2Packet);
    },
    takeSystem() {
      const taken = systemActions;
      systemActions = 0;
      return taken;
    },
    clearQueued() {
      p1.jumpQueued = p1.punchQueued = p1.kickQueued = p1.specialQueued = false;
      p2.jumpQueued = p2.punchQueued = p2.kickQueued = p2.specialQueued = false;
    },
  };
}
