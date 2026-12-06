"use strict";

const canvas = document.getElementById("gameCanvas");
const context = canvas.getContext("2d");

if (!context) {
  throw new Error("HTML5 Canvas is not supported by this browser.");
}

const state = {
  width: canvas.width,
  height: canvas.height,
  mode: "start",
  paused: false,
  detection: 0,
  noisePhaseElapsed: 0,
  noiseIsLoud: true,
  loudDuration: 5,
  quietDuration: 3,
  noiseWarningDuration: 1.5,
  lastTime: 0,
};

const player = {
  x: 94,
  y: 270,
  radius: 14,
  speed: 150,
};

const startingPoint = { x: 94, y: 270, radius: 28 };

const exit = {
  x: 840,
  y: 234,
  width: 58,
  height: 72,
};

const obstacles = [
  { x: 250, y: 95, width: 40, height: 210 },
  { x: 250, y: 355, width: 40, height: 90 },
  { x: 430, y: 95, width: 165, height: 38 },
  { x: 555, y: 95, width: 40, height: 235 },
  { x: 430, y: 390, width: 165, height: 38 },
  { x: 705, y: 210, width: 42, height: 205 },
];

const keys = new Set();
const noiseStatus = document.getElementById("noiseStatus");
const noiseCountdown = document.getElementById("noiseCountdown");
const detectionFill = document.getElementById("detectionFill");
const detectionMeter = document.querySelector(".meter");
const startScreen = document.getElementById("startScreen");
const pauseScreen = document.getElementById("pauseScreen");
const endScreen = document.getElementById("endScreen");
const endEyebrow = document.getElementById("endEyebrow");
const endTitle = document.getElementById("endTitle");
const endMessage = document.getElementById("endMessage");

function resetGame() {
  player.x = startingPoint.x;
  player.y = startingPoint.y;
  state.detection = 0;
  state.noisePhaseElapsed = 0;
  state.noiseIsLoud = true;
  state.paused = false;
  state.mode = "playing";
  state.lastTime = performance.now();
  keys.clear();
  pauseScreen.classList.add("hidden");
  endScreen.classList.add("hidden");
  startScreen.classList.add("hidden");
  document.getElementById("pauseButton").textContent = "Pause";
  updateHud();
}

function updateNoise(deltaTime) {
  state.noisePhaseElapsed += deltaTime;

  let duration = state.noiseIsLoud
    ? state.loudDuration
    : state.quietDuration;
  while (state.noisePhaseElapsed >= duration) {
    state.noisePhaseElapsed -= duration;
    state.noiseIsLoud = !state.noiseIsLoud;
    duration = state.noiseIsLoud
      ? state.loudDuration
      : state.quietDuration;
  }
}

function circleIntersectsRectangle(circle, rectangle) {
  const closestX = Math.max(
    rectangle.x,
    Math.min(circle.x, rectangle.x + rectangle.width),
  );
  const closestY = Math.max(
    rectangle.y,
    Math.min(circle.y, rectangle.y + rectangle.height),
  );
  const distanceX = circle.x - closestX;
  const distanceY = circle.y - closestY;
  return (
    distanceX * distanceX + distanceY * distanceY <
    circle.radius * circle.radius
  );
}

function movePlayer(deltaTime) {
  let horizontal = 0;
  let vertical = 0;

  if (keys.has("ArrowLeft") || keys.has("KeyA")) horizontal -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) horizontal += 1;
  if (keys.has("ArrowUp") || keys.has("KeyW")) vertical -= 1;
  if (keys.has("ArrowDown") || keys.has("KeyS")) vertical += 1;

  if (horizontal === 0 && vertical === 0) return false;

  const length = Math.hypot(horizontal, vertical);
  const movementX = (horizontal / length) * player.speed * deltaTime;
  const movementY = (vertical / length) * player.speed * deltaTime;
  const previousX = player.x;
  const previousY = player.y;

  const testX = {
    x: player.x + movementX,
    y: player.y,
    radius: player.radius,
  };
  if (
    testX.x - player.radius >= 0 &&
    testX.x + player.radius <= state.width &&
    !obstacles.some((obstacle) =>
      circleIntersectsRectangle(testX, obstacle),
    )
  ) {
    player.x = testX.x;
  }

  const testY = {
    x: player.x,
    y: player.y + movementY,
    radius: player.radius,
  };
  if (
    testY.y - player.radius >= 0 &&
    testY.y + player.radius <= state.height &&
    !obstacles.some((obstacle) =>
      circleIntersectsRectangle(testY, obstacle),
    )
  ) {
    player.y = testY.y;
  }

  return player.x !== previousX || player.y !== previousY;
}

function updateDetection(deltaTime, isMoving) {
  if (isMoving && !state.noiseIsLoud) {
    state.detection += 28 * deltaTime;
  } else if (isMoving && state.noiseIsLoud) {
    state.detection = Math.max(0, state.detection - 4 * deltaTime);
  } else if (!isMoving) {
    state.detection = Math.max(0, state.detection - 9 * deltaTime);
  }

  state.detection = Math.min(100, state.detection);
  if (state.detection >= 100) endGame(false);
}

function updateHud() {
  noiseStatus.textContent = state.noiseIsLoud ? "LOUD" : "QUIET";
  const phaseDuration = state.noiseIsLoud
    ? state.loudDuration
    : state.quietDuration;
  const timeRemaining = phaseDuration - state.noisePhaseElapsed;
  const warning = state.mode === "playing" &&
    timeRemaining <= state.noiseWarningDuration;

  noiseStatus.className = `noise-status ${state.noiseIsLoud ? "loud" : "quiet"}${warning ? " warning" : ""}`;
  noiseCountdown.textContent = warning
    ? `NEXT: ${state.noiseIsLoud ? "QUIET" : "LOUD"} · ${timeRemaining.toFixed(1)}s`
    : "";
  detectionFill.style.width = `${state.detection}%`;
  detectionFill.style.backgroundColor =
    state.detection >= 70
      ? "#e56b73"
      : state.detection >= 40
        ? "#d5aa72"
        : "#66d6a3";
  detectionMeter.setAttribute(
    "aria-valuenow",
    String(Math.round(state.detection)),
  );
  detectionMeter.setAttribute(
    "aria-valuetext",
    `${Math.round(state.detection)}% detection risk`,
  );
}

function playerReachedExit() {
  return (
    player.x + player.radius >= exit.x &&
    player.x - player.radius <= exit.x + exit.width &&
    player.y + player.radius >= exit.y &&
    player.y - player.radius <= exit.y + exit.height
  );
}

function endGame(won) {
  if (state.mode !== "playing") return;

  state.mode = won ? "won" : "lost";
  keys.clear();
  endEyebrow.textContent = won ? "Mission complete" : "Detected";
  endTitle.textContent = won ? "You escaped." : "You were caught.";
  endMessage.textContent = won
    ? "The exit was reached before detection peaked."
    : "Move during LOUD moments to stay below the detection meter.";
  endScreen.classList.remove("hidden");
}

function update(deltaTime) {
  if (state.mode !== "playing" || state.paused) return;

  updateNoise(deltaTime);
  const isMoving = movePlayer(deltaTime);
  updateDetection(deltaTime, isMoving);
  if (playerReachedExit()) endGame(true);
}

function drawGround() {
  context.fillStyle = "#17202d";
  context.fillRect(0, 0, state.width, state.height);

  context.strokeStyle = "rgba(137, 164, 188, 0.08)";
  context.lineWidth = 1;
  for (let x = 0; x <= state.width; x += 48) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, state.height);
    context.stroke();
  }
  for (let y = 0; y <= state.height; y += 48) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(state.width, y);
    context.stroke();
  }
}

function drawStartingPoint() {
  context.save();
  context.setLineDash([8, 8]);
  context.strokeStyle = "#90a6ba";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(
    startingPoint.x,
    startingPoint.y,
    startingPoint.radius,
    0,
    Math.PI * 2,
  );
  context.stroke();
  context.restore();

  context.fillStyle = "#aebbc7";
  context.font = "700 13px system-ui";
  context.textAlign = "center";
  context.fillText("START", startingPoint.x, startingPoint.y + 48);
}

function drawExit() {
  context.fillStyle = "rgba(102, 214, 163, 0.18)";
  context.fillRect(
    exit.x - 8,
    exit.y - 8,
    exit.width + 16,
    exit.height + 16,
  );
  context.fillStyle = "#66d6a3";
  context.fillRect(exit.x, exit.y, exit.width, exit.height);
  context.fillStyle = "#091812";
  context.font = "800 14px system-ui";
  context.textAlign = "center";
  context.fillText(
    "EXIT",
    exit.x + exit.width / 2,
    exit.y + exit.height / 2 + 5,
  );
}

function drawObstacles() {
  for (const obstacle of obstacles) {
    context.fillStyle = "#465269";
    context.fillRect(
      obstacle.x,
      obstacle.y,
      obstacle.width,
      obstacle.height,
    );
    context.fillStyle = "#5f6b80";
    context.fillRect(obstacle.x, obstacle.y, obstacle.width, 6);
  }
}

function drawPlayer() {
  context.beginPath();
  context.arc(player.x, player.y, player.radius + 7, 0, Math.PI * 2);
  context.fillStyle = state.noiseIsLoud
    ? "rgba(102, 214, 163, 0.15)"
    : "rgba(213, 170, 114, 0.20)";
  context.fill();

  context.beginPath();
  context.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  context.fillStyle =
    state.detection >= 70 ? "#e56b73" : "#edf4f7";
  context.fill();
  context.strokeStyle = "#0b1017";
  context.lineWidth = 4;
  context.stroke();
}

function draw() {
  drawGround();
  drawStartingPoint();
  drawExit();
  drawObstacles();
  drawPlayer();
  updateHud();
}

function togglePause() {
  if (state.mode !== "playing") return;

  state.paused = !state.paused;
  keys.clear();
  pauseScreen.classList.toggle("hidden", !state.paused);
  document.getElementById("pauseButton").textContent =
    state.paused ? "Resume" : "Pause";
  state.lastTime = performance.now();
}

window.addEventListener("keydown", (event) => {
  if (
    [
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
    ].includes(event.code)
  ) {
    event.preventDefault();
  }

  if (
    (event.code === "KeyP" || event.code === "Escape") &&
    !event.repeat
  ) {
    togglePause();
  }

  keys.add(event.code);
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

window.addEventListener("blur", () => {
  keys.clear();
  if (state.mode === "playing" && !state.paused) togglePause();
});

document.getElementById("playButton").addEventListener("click", resetGame);
document
  .getElementById("playAgainButton")
  .addEventListener("click", resetGame);
document
  .getElementById("restartButton")
  .addEventListener("click", resetGame);
document
  .getElementById("resumeButton")
  .addEventListener("click", togglePause);
document
  .getElementById("pauseButton")
  .addEventListener("click", togglePause);

const requestFrame =
  typeof window.requestAnimationFrame === "function"
    ? window.requestAnimationFrame.bind(window)
    : function fallbackRequestFrame(callback) {
        return window.setTimeout(callback, 1000 / 60);
      };

function gameLoop(timestamp) {
  if (!state.lastTime) state.lastTime = timestamp;
  const deltaTime = Math.min(
    (timestamp - state.lastTime) / 1000,
    0.05,
  );
  state.lastTime = timestamp;

  update(deltaTime);
  draw();
  requestFrame(gameLoop);
}

updateHud();
draw();
requestFrame(gameLoop);
