# Soundless Steps

A single-screen 2D stealth game built with HTML5 Canvas and plain JavaScript.

## Run locally

Open `index.html` directly in a modern browser. No installation or build step is required.

## Controls

- Move: `W`, `A`, `S`, `D` or arrow keys.
- Hide or leave cover: `E` while inside one of the marked dark cover zones.
- Pause or resume: `P` or `Escape`.
- Toggle generated ambience and effects: use the **Sound On/Sound Off** button.
  Audio starts after the first interaction; the mute choice remains through level
  transitions and run restarts.
- Restart the run: use the Restart button. This returns to Level 1 and resets the run statistics.
- After a loss, Retry Level restarts the current level while retaining run statistics.
- Reach the cyan exit while background noise masks your footsteps.
- Moving during quiet moments fills the detection meter. Full detection ends the run.
- Each run starts with 1000 stealth points. Quiet movement costs 12 points per second;
  each guard detection costs 250 points. Standing still does not cost points, and
  each continuous quiet-movement episode counts as one violation.
- The final victory screen reports score, rating, active completion time, guard
  detections, quiet-movement violations, and levels completed. Paused time is excluded.
- The HUD shows the active run timer; it stops while paused. Level 2 also shows
  progress for both required objectives.
- Ratings: 900–1000 **MASTER STEALTH**, 700–899 **EXPERT**, 400–699 **SURVIVOR**,
  and below 400 **DETECTED TOO OFTEN**.
- A pulsing warning identifies QUIET movement and scanner hits. The meter animates
  smoothly; guard detections and scanner hits provide distinct feedback, and reaching
  the exit unseen displays a success message.
- Avoid the patrolling guards' vision cones; walls and obstacles block their sight.
- Use the three marked cover zones to hide. Guards keep patrolling but cannot detect
  you while you are hidden; leaving cover inside a clear vision cone is dangerous.
- Guards ease into patrol endpoints and turn their vision smoothly. While exposed and
  moving during QUIET noise, the guard vision range extends by 20%; the expanded cone
  is highlighted. Walls still block sight, and hiding still protects the player.
- Guard patrol speed, baseline detection range and cone width can be adjusted in
  `game.js` under `guardConfig`.
- Original Web Audio ambience follows the LOUD/QUIET cycle, with subtle cues for
  noise-state changes; footsteps, warnings, cover, objectives, and game-state
  sounds are generated in `game.js`. Sound Off mutes ambience and effects and
  cancels active effects, so scheduled cues do not play after unmuting. Ambience
  stops at victory or defeat, and the game remains playable when browser audio
  is unavailable. No audio downloads are required.

## Levels

- **Level 1 — Quiet Entry:** a shorter tutorial route with static obstacles and one
  clearly marked guard patrol. Its patrol speed setting is 32 px/s and its baseline
  vision range is 135 px; practice timing movement with LOUD periods, using cover, and
  avoiding its sightline.
- **Level 2 — Echo Crossing:** a more complex route with eight obstacles, three
  guards patrolling at a 44 px/s speed setting with a 168 px baseline detection range,
  and two objectives active together: a keycard and a relay. Its guards are faster and
  see farther than Level 1's guard, while keeping the same cone width. Collect both
  objectives to unlock the exit.
  A moving sweep and scanner follow visible, predictable patrol tracks at 38 and
  43 px/s; the scanner follows a triangular sweep, pausing briefly at its turns.
  Guards have distinct pacing and pause briefly at route endpoints. A nearby scanner
  displays a proximity warning; touching one while exposed raises detection and costs
  stealth points. Use the right-side wall for cover from the third guard's sightline.
  Level 2's targets and scanners reset when the level is retried.
- Escape Level 2 unseen to finish the game. **Play again** after final victory and
  Restart begin a fresh run with all statistics reset; continuing from Level 1 to
  Level 2 and retrying a lost level preserve them.

## Project files

- `index.html` - page structure and Canvas element.
- `style.css` - responsive layout and game appearance.
- `game.js` - Canvas setup and animation loop.
