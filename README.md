# EMBER CLASH — Duel of the Twin Flames

[![make.fun bounty](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/AbralDevv/best-two-player-fighting-game-20261129-1200/rank.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/AbralDevv/best-two-player-fighting-game-20261129-1200/reward.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)

An original two-player local 2D fighting game playable on one keyboard in any desktop browser with zero external assets and zero network requests. Built with procedural Canvas 2D articulated fighters, a parallax mountain dojo at sunset, deterministic 60 Hz combat physics, and a WebAudio sound synthesizer.

## Fighters

- **P1 — KAI, the Ember Monk**: Crimson and ember-orange martial gi with twin fluttering headband tails. Faster walk speed, crisp short-range jabs (**Ember Jab**, 6 dmg), sweeping kicks (**Dragon Sweep**, 10 dmg), and a fast blazing fireball (**Ember Bolt**, 12 dmg, 50 meter).
- **P2 — RUE, the Frost Ronin**: Sapphire and frost-cyan lamellar armor with a crescent-horned kabuto helm and flowing ice scarf. Longer-reach kicks (**Glacier Thrust**, 10 dmg), disciplined guard/spacing, and a heavier crystalline ice lance (**Frost Fang**, 14 dmg, 50 meter).

## Controls

| Action | P1 — Kai (Ember Monk) | P2 — Rue (Frost Ronin) |
| --- | --- | --- |
| Move Left / Right | `A` / `D` | `←` / `→` |
| Jump | `W` | `↑` |
| Block (Hold) | `S` | `↓` |
| Punch (Fast, 6 dmg) | `F` | `K` |
| Kick (Longer reach, 10 dmg) | `G` | `L` |
| Special Projectile (50 meter) | `R` (Ember Bolt) | `;` (Frost Fang) |

- **Start / Rematch**: `Enter`, `Space`, or click the canvas
- **Pause / Resume**: `P` or `Esc`
- **Mute / Unmute Audio**: `M`

## Mechanics

- **Best of 3 Rounds**: 100 health per fighter, 60-second round clock (timeout awards the round to the fighter with higher health), first to 2 round wins takes the match.
- **Meter & Projectiles**: Dealing damage, taking damage, and blocking charge the 0–100 special meter. At 50+ meter, unleash a screen-crossing ranged projectile; opposing projectiles collide in a mid-air clash burst.
- **Blocking**: Holding Block while grounded reduces incoming hits to 1 chip damage with zero knockback, triggers a guard shield spark, and builds meter (cannot block while attacking).
- **Hit Feedback**: Frame-accurate hit-stop freeze, input buffering, delayed ghost health bars, camera shake, directional spark bursts, floating damage numbers, and slow-motion K.O. finishes.

## Run Locally

```bash
node serve.ts
# Open http://localhost:8080 in desktop Chrome
```

## Build Dossier

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Screenshots

- `screenshots/1-start.jpg` (`?shot=start&seed=1`) — Title screen with controls over an active attract-mode duel
- `screenshots/2-play.jpg` (`?shot=play&seed=1`) — Mid-fight exchange with health bars, meter bars, and a ranged projectile in flight
- `screenshots/3-clash.jpg` (`?shot=clash&seed=1`) — Exact hit-stop frame of a landing kick with impact starburst and floating damage callout
- `screenshots/4-end.jpg` (`?shot=end&seed=1`) — K.O. match-complete screen with defeated fighter down, victorious stance, and round tally
