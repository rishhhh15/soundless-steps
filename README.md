# Soundless Steps

A single-screen 2D stealth game built with HTML5 Canvas and plain JavaScript.

## Run locally

Open `index.html` directly in a modern browser. No installation or build step is required.

## Controls

- Move: `W`, `A`, `S`, `D` or arrow keys.
- Hide or leave cover: `E` while inside one of the marked dark cover zones.
- Pause or resume: `P` or `Escape`.
- Restart: use the Restart button.
- Reach the cyan exit while background noise masks your footsteps.
- Moving during quiet moments fills the detection meter. Full detection ends the run.
- A pulsing “Risk rising” cue appears while quiet movement raises detection. The meter
  animates smoothly; being spotted by a guard gives a distinct alert, and reaching
  the exit unseen displays a success message.
- Avoid the patrolling guards' vision cones; walls and obstacles block their sight.
- Use the three marked cover zones to hide. Guards keep patrolling but cannot detect
  you while you are hidden; leaving cover inside a clear vision cone is dangerous.
- Guards move at a steady patrol speed and turn at each patrol point. Guard speed,
  detection range and cone width can be adjusted in `game.js` under `guardConfig`.

## Levels

- **Level 1 — Quiet Entry:** a shorter route with fewer obstacles and one slower
  guard. Practice timing movement with LOUD periods, using cover, and avoiding sight.
- **Level 2 — Echo Crossing:** a more complex route with seven obstacles and three
  faster guards. Complete Level 1 and select **Continue to Level 2** to proceed.
- Escape Level 2 unseen to finish the game. Restart restarts the current level;
  **Play again** after the final victory begins a new run.

## Project files

- `index.html` - page structure and Canvas element.
- `style.css` - responsive layout and game appearance.
- `game.js` - Canvas setup and animation loop.
