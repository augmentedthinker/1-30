# 1942-Style Vertical Shooter (Arcade-Accurate-ish) — 20-Step Incremental Build Plan

This document is written as a **handoff spec for an AI coding agent** to implement a complete “1942-style” vertical scrolling shooter (a *clone*, not a ROM hack).
It is intentionally incremental: each step results in a runnable game and adds one major layer.

## Ground rules (so this doesn’t turn into a science project)
- Target: **2D vertical scrolling shooter** with: player plane, enemies, bullets, powerups, waves, bosses, score/lives, continue/buy-in flow.
- Platform: pick one stack and stick to it. Recommended: **HTML5 Canvas + JavaScript** (fastest iteration), or **Godot** if you want an engine.
- Visuals/audio: use placeholder assets first; swap later.
- Keep all logic deterministic where possible (seedable RNG).
- Build a tiny test harness (debug overlay + hitbox view) early and keep it forever.

## Useful factual anchors from the provided materials
From the FPGA recreation report:
- Original system was built around **Z80** CPUs and a raster display; reported native resolution is **224×256** with scrolling and tilemaps/sprites. (The report describes a 224×256 screen and scanline timing behavior.)
- Background is described as a **16×32 grid of 16×16 tiles**, and the foreground HUD/overlay as **32×32 grid of 8×8 tiles**, with sprites overlaid.  
These facts are useful as *design inspiration*, not requirements.

> Note: the “1942_manual.md” that was generated from the scanned instruction manual contained no extractable text, so this plan leans on the FPGA report for technical anchors and general genre-accurate behavior.

---

# Step 1 — Create the project skeleton and run loop
**Goal:** a blank screen that updates at a stable timestep.
- Create project structure: `/src`, `/assets`, `/tests` (optional), `/tools` (optional).
- Implement:
  - `main.js` entry
  - `Game` object
  - fixed update loop (e.g., 60 Hz) + render loop
  - basic state machine: `BOOT`, `TITLE`, `PLAY`, `PAUSE`, `GAME_OVER`

**Deliverable:** opens in browser, shows “Title” screen and transitions to “Play” when Start pressed.

## Step 2 — Input system (keyboard + gamepad)
**Goal:** unified input mapping.
- Inputs: Up/Down/Left/Right, Fire, Special (Loop/Barrel Roll), Start, Coin/Continue.
- Add gamepad polling with deadzones.
- Add “rebind” support (optional but nice).

**Deliverable:** on-screen debug showing current input states.

## Step 3 — Coordinate system, camera, and resolution strategy
**Goal:** stable visual scaling.
- Pick internal resolution: either **224×256** (arcade-inspired) or a modern comfortable one (e.g., 360×640) while preserving vertical feel.
- Implement letterboxing/pixel scaling.
- Create `Camera` concept (even if simple).

**Deliverable:** window resizing keeps aspect ratio; internal coordinates remain consistent.

## Step 4 — Entity framework (the boring part that saves you later)
**Goal:** consistent update/render/collision patterns.
- Create base `Entity` with `pos`, `vel`, `update(dt)`, `render(ctx)`, `alive`.
- Create `EntityManager` with typed lists: `player`, `enemies`, `playerBullets`, `enemyBullets`, `powerups`, `effects`.
- Add object pooling for bullets/effects (optional, but helps).

**Deliverable:** can spawn dummy entities and remove them cleanly.

## Step 5 — Player plane movement + bounds + animation hooks
**Goal:** ship moves and feels responsive.
- Player stats: speed, lives, invulnerability timer, hitbox size.
- Movement: acceleration optional; start simple.
- Clamp to playfield bounds.
- Add basic sprite/placeholder render.

**Deliverable:** player plane moves smoothly; cannot exit the visible playfield.

## Step 6 — Player firing system (single bullet stream)
**Goal:** bullets spawn, move, despawn offscreen.
- Fire rate limiter.
- Bullet speed, hitbox.
- Implement bullet pooling if desired.

**Deliverable:** hold Fire to shoot; bullets travel upward and disappear offscreen.

## Step 7 — Scrolling background (illusion of forward motion)
**Goal:** constant vertical scroll with looping background.
Two options:
- Simple: scroll a repeating texture vertically.
- Fancy: tilemap-based background like the arcade (inspired by report’s background tilemap description).

**Deliverable:** background scrolls continuously at a set speed.

## Step 8 — Basic enemy type A (simple downward flyers)
**Goal:** enemies spawn and can be shot.
- Enemy properties: HP, score value, movement pattern.
- Spawn at top, move down with slight lateral drift.
- On hit: reduce HP; on death: explosion effect + score increment.

**Deliverable:** enemies spawn on a timer; player can destroy them.

## Step 9 — Collision system (AABB/circle) + debug hitboxes
**Goal:** reliable hits without mystery bugs.
- Implement collision checks:
  - playerBullets vs enemies
  - enemyBullets vs player
  - player vs enemies
  - player vs powerups
- Debug toggle: draw hitboxes.

**Deliverable:** collisions feel consistent and debuggable.

## Step 10 — Enemy bullets + patterns (the game starts being a game)
**Goal:** enemies shoot back.
- Create enemy bullet entity.
- Pattern 1: straight shot
- Pattern 2: aimed at player
- Pattern 3: small spread

**Deliverable:** enemies shoot; player can be hit and lose life (with invuln frames).

## Step 11 — HUD: score, lives, stage, high score
**Goal:** visible game state.
- Display score, lives, stage number.
- Track high score in local storage.
- Optional: “1UP/2UP” style labels.

**Deliverable:** HUD updates correctly and persists high score.

## Step 12 — Waves and a lightweight level scripting system
**Goal:** controlled difficulty progression.
- Add `WaveManager` / `ScriptedSpawner`.
- Support patterns like:
  - “spawn 6 enemies in V formation over 3 seconds”
  - “spawn zig-zag squad”
  - “pause spawns until all enemies cleared”
- Keep scripts data-driven (JSON).

**Deliverable:** stage 1 runs a repeatable wave sequence.

## Step 13 — Player “Loop/Barrel Roll” special move
**Goal:** signature mechanic: temporary invulnerability + reposition.
- Triggered by Special button.
- Behavior:
  - short animation window
  - invulnerability during roll
  - optional: slight lateral displacement
  - cooldown or limited uses (choose one)
- Add a UI indicator for readiness.

**Deliverable:** special move can dodge bullets and feels meaningful, not spammy.

## Step 14 — Powerups (POW system)
**Goal:** drops that change player capability.
- Spawn powerup on certain enemy deaths.
- Implement a few types:
  - weapon upgrade (double shot)
  - temporary shield
  - score bonus
  - screen-clear bomb (optional)
- Powerup timer + pickup sound/visual.

**Deliverable:** powerups drop and apply effects with clear feedback.

## Step 15 — More enemy types + movement archetypes
**Goal:** variety.
Add at least 4 additional enemies:
- Kamikaze diver: aims at player and dives fast
- Tanky plane: higher HP, slower, shoots spreads
- Side-entry strafers: enter from left/right
- Mini-bomber: drops bombs downward

**Deliverable:** stage 1–2 worth of variety exists.

## Step 16 — Boss framework + first boss
**Goal:** stage climax.
- Boss entity with multiple weak points or phases.
- Boss health bar.
- Pattern scripting for boss attacks.
- End condition triggers stage transition.

**Deliverable:** defeating boss advances to next stage.

## Step 17 — Continue/Coin flow + game over loop
**Goal:** arcade-like loop.
- On death with no lives:
  - show countdown “Continue?”
  - accept “Coin” (keyboard key) + Start to continue
  - if no continue: game over screen → title
- Keep continues limited/unlimited per your design.

**Deliverable:** full arcade loop from title → play → continue/game over → title.

## Step 18 — Audio system (SFX + music)
**Goal:** feedback and vibe.
- Basic SFX: fire, enemy hit, explosion, powerup, player hit, roll.
- Music layers: title, stage, boss, game over.
- Add mute and volume controls.

**Deliverable:** audio plays reliably, doesn’t clip, and respects user controls.

## Step 19 — Polish pass: feel, readability, fairness shows up
**Goal:** make it *playable*, not just functional.
- Tweak:
  - bullet speed and density
  - enemy HP and spawn rates
  - invulnerability timings
  - hitbox sizes (especially player)
- Add:
  - screen shake (subtle)
  - flash on damage
  - better explosions
  - difficulty ramp
- Add accessibility options:
  - reduced flashing
  - slower mode (optional)

**Deliverable:** game feels coherent, not like a prototype with aspirations.

## Step 20 — Packaging, tooling, and “ship it” checklist
**Goal:** a complete deliverable.
- Add:
  - pause menu
  - controls screen
  - credits
  - settings persistence
- Build tooling:
  - stage editor or JSON wave authoring helpers
  - replay seed logging (optional)
- Final QA checklist:
  - no softlocks
  - no memory leaks (entities cleaned)
  - consistent dt handling
  - mobile/touch controls (optional)

**Deliverable:** playable 1942-style clone with multiple stages and at least one boss.

---

## Handoff instructions for an AI coding agent
If you are an AI agent implementing this:
- Implement steps in order.
- After each step, **provide**:
  1) a short description of what was added,
  2) how to run it,
  3) what to test,
  4) the full updated code (or a patch + file list), and
  5) any TODOs deferred.
- Keep code modular and readable: `Player`, `Enemy`, `WaveManager`, `Collision`, `Audio`, `UI`.
- Do not introduce external dependencies unless necessary.
- Keep placeholder assets simple and generated if needed.

## Suggested folder layout (web/canvas version)
- `index.html`
- `src/main.js`
- `src/game/Game.js`
- `src/game/States.js`
- `src/input/Input.js`
- `src/entities/Entity.js`
- `src/entities/Player.js`
- `src/entities/enemies/*`
- `src/entities/bullets/*`
- `src/systems/Collision.js`
- `src/systems/Waves.js`
- `src/systems/Audio.js`
- `src/ui/HUD.js`
- `assets/`

