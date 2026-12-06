"use strict";

const canvas = document.getElementById("gameCanvas");
const context = canvas.getContext("2d");

if (!context) {
  throw new Error("HTML5 Canvas is not supported by this browser.");
}

const state = {
  width: canvas.width,
  height: canvas.height,
};

function update() {
  // Gameplay systems will be added here.
}

function draw() {
  context.clearRect(0, 0, state.width, state.height);
  context.fillStyle = "#1b2230";
  context.fillRect(0, 0, state.width, state.height);

  context.fillStyle = "#f4f6f8";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = "bold 48px system-ui, sans-serif";
  context.fillText("Soundless Steps", state.width / 2, state.height / 2);
}

function gameLoop() {
  update();
  draw();
  requestFrame(gameLoop);
}

const requestFrame =
  typeof window.requestAnimationFrame === "function"
    ? window.requestAnimationFrame.bind(window)
    : function fallbackRequestFrame(callback) {
        return window.setTimeout(callback, 1000 / 60);
      };

requestFrame(gameLoop);
