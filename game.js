"use strict";

const STARTING_STEALTH_SCORE = 1000;
const QUIET_MOVEMENT_SCORE_PENALTY_PER_SECOND = 12;
const QUIET_MOVEMENT_DETECTION_PER_SECOND = 20;
const GUARD_DETECTION_SCORE_PENALTY = 250;
const QUIET_GUARD_VISION_MULTIPLIER = 1.2;
const GUARD_TURN_RATE = Math.PI * 2.5;
const GUARD_PATROL_EASE_FACTOR = 0.9;
const SCANNER_TURN_RATE = Math.PI * 4;
const SCANNER_WARNING_DISTANCE = 42;
const HAZARD_COLLISION_SCORE_PENALTY = 80;
const HAZARD_COLLISION_DETECTION = 24;
const FOOTSTEP_INTERVAL = 0.38;
const MAX_ACTIVE_SOUND_EFFECTS = 8;
const MASTER_AUDIO_VOLUME = 0.35;
const SOUND_CUE_COOLDOWNS = {
  "audio-unmuted": 0.2,
  "cover-enter": 0.12,
  "cover-exit": 0.12,
  "risk-warning": 0.45,
  "guard-alert": 0.6,
  "hazard-alert": 0.35,
  "target-collected": 0.12,
  "game-over": 0.6,
  "level-complete": 0.6,
  "final-victory": 0.8,
  "noise-loud": 0.4,
  "noise-quiet": 0.4,
  pause: 0.12,
  resume: 0.12,
  restart: 0.25,
};
const PLAYER_COLLISION_STEP = 6;
const MAX_SIMULATION_STEP = 0.05;
const GUARD_VISION_SAMPLE_COUNT = 24;
const MOVEMENT_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
]);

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
  playerIsMoving: false,
  levelIndex: 0,
  detection: 0,
  noisePhaseElapsed: 0,
  noiseIsLoud: true,
  noiseVisualBlend: 1,
  noiseHudState: "",
  noiseCountdownText: "",
  loudDuration: 5,
  quietDuration: 3,
  noiseWarningDuration: 1.5,
  riskWarningTimer: 0,
  detectionTrend: "steady",
  detectionTrendTimer: 0,
  detectionHudSignature: "",
  announcedDetectionTrend: "steady",
  hazardWarningTimer: 0,
  lastHazardLabel: "",
  scannerProximityActive: false,
  objectiveNoticeText: "",
  objectiveNoticeTimer: 0,
  lastGuardDetectionWasQuietMovement: false,
  lastTime: 0,
};

const runStats = {
  stealthScore: STARTING_STEALTH_SCORE,
  elapsedSeconds: 0,
  detections: 0,
  quietMovementViolations: 0,
  levelsCompleted: 0,
  quietMovementActive: false,
};

const player = {
  x: 94,
  y: 270,
  radius: 14,
  speed: 150,
  hidden: false,
};

const startingPoint = { x: 94, y: 270, radius: 28 };

let exit = {
  x: 840,
  y: 234,
  width: 58,
  height: 72,
};

const levels = [
  {
    name: "Quiet Entry",
    exit: { x: 840, y: 234, width: 58, height: 72 },
    guardConfig: {
      patrolSpeed: 32,
      detectionRange: 135,
      visionAngle: Math.PI / 2.5,
    },
    obstacles: [
      { x: 250, y: 95, width: 40, height: 210 },
      { x: 250, y: 355, width: 40, height: 90 },
      { x: 430, y: 95, width: 165, height: 38 },
      { x: 555, y: 95, width: 40, height: 235 },
      { x: 705, y: 210, width: 42, height: 205 },
    ],
    hidingZones: [
      { x: 130, y: 304, width: 80, height: 54 },
      { x: 320, y: 313, width: 80, height: 54 },
      { x: 785, y: 146, width: 80, height: 54 },
    ],
    patrols: [[{ x: 340, y: 175 }, { x: 405, y: 175 }]],
    objectives: [],
    hazards: [],
  },
  {
    name: "Echo Crossing",
    exit: { x: 850, y: 145, width: 58, height: 72 },
    guardConfig: {
      patrolSpeed: 44,
      detectionRange: 168,
      visionAngle: Math.PI / 2.5,
    },
    obstacles: [
      { x: 220, y: 75, width: 42, height: 190 },
      { x: 220, y: 340, width: 42, height: 145 },
      { x: 355, y: 80, width: 175, height: 38 },
      { x: 355, y: 420, width: 175, height: 38 },
      { x: 525, y: 115, width: 42, height: 203 },
      { x: 660, y: 205, width: 42, height: 210 },
      { x: 760, y: 280, width: 40, height: 140 },
      { x: 850, y: 235, width: 24, height: 220 },
    ],
    hidingZones: [
      { x: 130, y: 280, width: 72, height: 50 },
      { x: 420, y: 350, width: 74, height: 52 },
      { x: 575, y: 435, width: 75, height: 52 },
    ],
    patrols: [
      [{ x: 300, y: 155 }, { x: 365, y: 155 }],
      [{ x: 580, y: 100 }, { x: 640, y: 100 }],
      [{ x: 915, y: 460 }, { x: 915, y: 520 }],
    ],
    guardPatrolProfiles: [
      { speedMultiplier: 1, endpointPause: 0.5 },
      { speedMultiplier: 1.12, endpointPause: 0.35 },
      { speedMultiplier: 0.92, endpointPause: 0.7 },
    ],
    objectives: [
      {
        id: "keycard",
        label: "KEYCARD",
        shape: "card",
        x: 310,
        y: 300,
        radius: 14,
      },
      {
        id: "relay",
        label: "RELAY",
        shape: "diamond",
        x: 610,
        y: 360,
        radius: 14,
      },
    ],
    hazards: [
      {
        label: "SWEEP",
        kind: "sweep",
        patrolPoints: [{ x: 585, y: 165 }, { x: 635, y: 165 }],
        speed: 38,
        radius: 12,
      },
      {
        label: "SCANNER",
        kind: "scanner",
        patrolPoints: [
          { x: 716, y: 250 },
          { x: 730, y: 230 },
          { x: 744, y: 250 },
        ],
        speed: 43,
        radius: 11,
        turnPause: 0.3,
        warningDistance: 150,
      },
    ],
  },
];

const obstacles = [];
const hidingZones = [];
const objectives = [];
const hazards = [];
const guardConfig = {};
const guards = [];

const keys = new Set();
const noiseStatus = document.getElementById("noiseStatus");
const noiseCountdown = document.getElementById("noiseCountdown");
const noisePanel = document.querySelector(".noise-panel");
const scoreIndicator = document.getElementById("scoreIndicator");
const timerIndicator = document.getElementById("timerIndicator");
const targetProgress = document.getElementById("targetProgress");
const hud = document.querySelector(".hud");
const detectionPanel = document.querySelector(".detection-panel");
const pauseButton = document.getElementById("pauseButton");
const objectiveIndicators = document.getElementById("objectiveIndicators");
const exitStatus = document.getElementById("exitStatus");
const keycardIndicator = document.getElementById("keycardIndicator");
const relayIndicator = document.getElementById("relayIndicator");
const audioButton = document.getElementById("audioButton");
const detectionFill = document.getElementById("detectionFill");
const detectionMeter = document.getElementById("detectionMeter");
const riskWarning = document.getElementById("riskWarning");
const riskTrendAnnouncement = document.getElementById(
  "riskTrendAnnouncement",
);
const objectiveProgressMeter = document.getElementById(
  "objectiveProgressMeter",
);
const objectiveProgressFill = document.getElementById(
  "objectiveProgressFill",
);
const startScreen = document.getElementById("startScreen");
const pauseScreen = document.getElementById("pauseScreen");
const endScreen = document.getElementById("endScreen");
const endEyebrow = document.getElementById("endEyebrow");
const endTitle = document.getElementById("endTitle");
const endMessage = document.getElementById("endMessage");
const victoryStats = document.getElementById("victoryStats");
const finalScore = document.getElementById("finalScore");
const performanceRating = document.getElementById("performanceRating");
const completionTime = document.getElementById("completionTime");
const detectionCount = document.getElementById("detectionCount");
const quietViolationCount = document.getElementById("quietViolationCount");
const levelsCompleted = document.getElementById("levelsCompleted");
const levelIndicator = document.getElementById("levelIndicator");
const continueButton = document.getElementById("continueButton");
const playAgainButton = document.getElementById("playAgainButton");
const coverStatus = document.getElementById("coverStatus");
const coverPrompt = document.getElementById("coverPrompt");
let coverUiState = null;
let audioContext = null;
let masterGainNode = null;
let ambienceGainNode = null;
let ambienceNoiseGainNode = null;
let ambienceNoiseSource = null;
let ambienceNoiseBuffer = null;
let ambienceOscillators = [];
let audioMuted = false;
let audioUnavailable = false;
let footstepElapsed = 0;
const activeSoundEffects = new Set();
const lastCueTimes = new Map();

function getAudioContextConstructor() {
  return window.AudioContext || window.webkitAudioContext || null;
}

function updateAudioButton() {
  if (!getAudioContextConstructor() || audioUnavailable) {
    audioButton.textContent = "Audio N/A";
    audioButton.disabled = true;
    audioButton.setAttribute("aria-label", "Game audio unavailable");
    audioButton.setAttribute("aria-pressed", "false");
    audioButton.title = "Game audio is unavailable in this browser.";
    return;
  }

  audioButton.disabled = false;
  audioButton.textContent = audioMuted ? "Sound Off" : "Sound On";
  audioButton.setAttribute(
    "aria-label",
    audioMuted
      ? "Game audio is off. Click to unmute."
      : "Game audio is on. Click to mute.",
  );
  audioButton.setAttribute("aria-pressed", String(!audioMuted));
  audioButton.title = audioMuted
    ? "Game audio is off; click to unmute."
    : "Game audio is on; click to mute.";
}

function createNoiseBuffer(context) {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = Math.random() * 2 - 1;
  }
  return buffer;
}

function setAmbienceNoiseLevel() {
  if (!audioContext || !ambienceNoiseGainNode) return;
  ambienceNoiseGainNode.gain.setTargetAtTime(
    state.noiseIsLoud ? 0.024 : 0.006,
    audioContext.currentTime,
    0.3,
  );
}

function addAmbientTone(frequency, volume) {
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = frequency;
  gainNode.gain.value = volume;
  oscillator.connect(gainNode);
  gainNode.connect(ambienceGainNode);
  oscillator.start();
  ambienceOscillators.push(oscillator);
}

function startAmbience() {
  if (!audioContext || !masterGainNode || ambienceNoiseSource) return;

  ambienceGainNode = audioContext.createGain();
  ambienceGainNode.gain.value = 0.55;
  ambienceGainNode.connect(masterGainNode);

  ambienceNoiseBuffer = createNoiseBuffer(audioContext);
  ambienceNoiseSource = audioContext.createBufferSource();
  ambienceNoiseSource.buffer = ambienceNoiseBuffer;
  ambienceNoiseSource.loop = true;
  const ambienceFilter = audioContext.createBiquadFilter();
  ambienceFilter.type = "lowpass";
  ambienceFilter.frequency.value = 700;
  ambienceNoiseGainNode = audioContext.createGain();
  ambienceNoiseGainNode.gain.value = state.noiseIsLoud ? 0.024 : 0.006;
  ambienceNoiseSource.connect(ambienceFilter);
  ambienceFilter.connect(ambienceNoiseGainNode);
  ambienceNoiseGainNode.connect(ambienceGainNode);
  ambienceNoiseSource.start();

  addAmbientTone(74, 0.008);
  addAmbientTone(111, 0.004);
}

function stopAmbience() {
  if (ambienceNoiseSource) {
    ambienceNoiseSource.stop();
    ambienceNoiseSource.disconnect();
    ambienceNoiseSource = null;
  }
  for (const oscillator of ambienceOscillators) {
    oscillator.stop();
    oscillator.disconnect();
  }
  ambienceOscillators = [];
  if (ambienceNoiseGainNode) ambienceNoiseGainNode.disconnect();
  if (ambienceGainNode) ambienceGainNode.disconnect();
  ambienceNoiseGainNode = null;
  ambienceGainNode = null;
  ambienceNoiseBuffer = null;
}

function stopActiveSoundEffects() {
  for (const source of activeSoundEffects) {
    source.stop();
    source.disconnect();
  }
  activeSoundEffects.clear();
  footstepElapsed = 0;
}

function ensureAudioStarted() {
  const AudioContextConstructor = getAudioContextConstructor();
  if (!AudioContextConstructor || audioUnavailable) {
    updateAudioButton();
    return false;
  }

  if (!audioContext) {
    try {
      audioContext = new AudioContextConstructor();
      masterGainNode = audioContext.createGain();
      masterGainNode.gain.value = audioMuted ? 0 : MASTER_AUDIO_VOLUME;
      masterGainNode.connect(audioContext.destination);
    } catch (error) {
      console.warn("Soundless Steps could not initialize audio:", error);
      audioUnavailable = true;
      const failedContext = audioContext;
      audioContext = null;
      masterGainNode = null;
      if (failedContext) {
        failedContext.close().catch((closeError) =>
          console.warn("Soundless Steps audio could not close:", closeError),
        );
      }
      updateAudioButton();
      return false;
    }

  }

  const gameHasEnded = state.mode === "won" || state.mode === "lost";
  if (!ambienceNoiseSource && !gameHasEnded) {
    try {
      startAmbience();
    } catch (error) {
      console.warn("Soundless Steps could not start ambience:", error);
      audioUnavailable = true;
      closeAudio();
      updateAudioButton();
      return false;
    }
  }

  if (audioContext.state === "suspended") {
    audioContext
      .resume()
      .catch((error) =>
        console.warn("Soundless Steps audio could not resume:", error),
      );
  }
  updateAudioButton();
  return true;
}

function playTone(startFrequency, endFrequency, duration, volume, delay = 0) {
  if (
    !audioContext ||
    audioMuted ||
    activeSoundEffects.size >= MAX_ACTIVE_SOUND_EFFECTS
  ) {
    return;
  }

  const startTime = audioContext.currentTime + delay;
  const oscillator = audioContext.createOscillator();
  const envelope = audioContext.createGain();
  oscillator.type = "triangle";
  oscillator.frequency.setValueAtTime(startFrequency, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(
    endFrequency,
    startTime + duration,
  );
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
  envelope.gain.exponentialRampToValueAtTime(
    0.0001,
    startTime + duration,
  );
  oscillator.connect(envelope);
  envelope.connect(masterGainNode);
  activeSoundEffects.add(oscillator);
  oscillator.onended = () => {
    activeSoundEffects.delete(oscillator);
    oscillator.disconnect();
    envelope.disconnect();
  };
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.01);
}

function playFootstep() {
  if (
    !audioContext ||
    audioMuted ||
    activeSoundEffects.size >= MAX_ACTIVE_SOUND_EFFECTS
  ) {
    return;
  }

  const source = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const envelope = audioContext.createGain();
  const startTime = audioContext.currentTime;
  source.buffer = ambienceNoiseBuffer;
  filter.type = "lowpass";
  filter.frequency.value = state.noiseIsLoud ? 420 : 1050;
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(
    state.noiseIsLoud ? 0.04 : 0.095,
    startTime + 0.006,
  );
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.085);
  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(masterGainNode);
  activeSoundEffects.add(source);
  source.onended = () => {
    activeSoundEffects.delete(source);
    source.disconnect();
    filter.disconnect();
    envelope.disconnect();
  };
  source.start(startTime, Math.random() * 0.8, 0.085);
  playTone(
    state.noiseIsLoud ? 105 : 135,
    58,
    0.075,
    state.noiseIsLoud ? 0.02 : 0.035,
  );
}

function updateFootsteps(deltaTime, isMoving) {
  if (!isMoving || player.hidden || audioMuted || !audioContext) {
    footstepElapsed = 0;
    return;
  }

  footstepElapsed += deltaTime;
  if (footstepElapsed >= FOOTSTEP_INTERVAL) {
    footstepElapsed %= FOOTSTEP_INTERVAL;
    playFootstep();
  }
}

function playCue(cue, delay = 0) {
  if (
    !audioContext ||
    audioMuted ||
    activeSoundEffects.size >= MAX_ACTIVE_SOUND_EFFECTS
  ) {
    return;
  }

  const cooldown = SOUND_CUE_COOLDOWNS[cue] || 0;
  const now = audioContext.currentTime;
  const lastPlayedAt = lastCueTimes.get(cue);
  if (lastPlayedAt !== undefined && now - lastPlayedAt < cooldown) return;
  lastCueTimes.set(cue, now);

  switch (cue) {
    case "audio-unmuted":
      playTone(520, 680, 0.1, 0.018, delay);
      break;
    case "cover-enter":
      playTone(520, 360, 0.15, 0.04, delay);
      break;
    case "cover-exit":
      playTone(360, 560, 0.15, 0.04, delay);
      break;
    case "risk-warning":
      playTone(760, 520, 0.12, 0.035, delay);
      break;
    case "guard-alert":
      playTone(920, 640, 0.12, 0.055, delay);
      playTone(620, 420, 0.14, 0.04, delay + 0.14);
      break;
    case "hazard-alert":
      playTone(680, 460, 0.16, 0.045, delay);
      break;
    case "target-collected":
      playTone(520, 820, 0.16, 0.04, delay);
      break;
    case "game-over":
      playTone(300, 110, 0.4, 0.07, delay);
      break;
    case "level-complete":
      playTone(500, 720, 0.18, 0.05, delay);
      playTone(700, 900, 0.2, 0.04, delay + 0.17);
      break;
    case "final-victory":
      playTone(440, 660, 0.18, 0.055, delay);
      playTone(660, 880, 0.2, 0.05, delay + 0.15);
      playTone(880, 1100, 0.25, 0.045, delay + 0.32);
      break;
    case "pause":
      playTone(360, 260, 0.11, 0.03, delay);
      break;
    case "resume":
      playTone(360, 520, 0.12, 0.03, delay);
      break;
    case "restart":
      playTone(440, 330, 0.12, 0.035, delay);
      break;
    case "noise-loud":
      playTone(620, 790, 0.11, 0.018, delay);
      break;
    case "noise-quiet":
      playTone(480, 370, 0.11, 0.018, delay);
      break;
    default:
      break;
  }
}

function toggleAudioMute() {
  audioMuted = !audioMuted;
  if (audioMuted) stopActiveSoundEffects();
  if (!ensureAudioStarted()) return;

  const now = audioContext.currentTime;
  const gain = masterGainNode.gain;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(gain.value, now);
  gain.linearRampToValueAtTime(
    audioMuted ? 0 : MASTER_AUDIO_VOLUME,
    now + 0.035,
  );
  updateAudioButton();
  if (!audioMuted) playCue("audio-unmuted", 0.04);
}

function closeAudio() {
  if (!audioContext) return;

  const contextToClose = audioContext;
  stopActiveSoundEffects();
  stopAmbience();
  audioContext = null;
  masterGainNode = null;
  lastCueTimes.clear();
  contextToClose
    .close()
    .catch((error) =>
      console.warn("Soundless Steps audio could not close:", error),
    );
}

function loadLevel() {
  const level = levels[state.levelIndex];
  exit = { ...level.exit };
  obstacles.splice(0, obstacles.length, ...level.obstacles);
  for (const patrol of level.patrols) {
    if (!patrolRouteIsClear(patrol, 13)) {
      throw new Error(
        `Guard patrol in ${level.name} intersects an obstacle or map boundary.`,
      );
    }
  }
  for (const hazard of level.hazards) {
    if (!patrolRouteIsClear(hazard.patrolPoints, hazard.radius)) {
      throw new Error(
        `${hazard.label} route in ${level.name} intersects an obstacle or map boundary.`,
      );
    }
  }
  hidingZones.splice(0, hidingZones.length, ...level.hidingZones);
  objectives.splice(
    0,
    objectives.length,
    ...level.objectives.map((objective) => ({
      ...objective,
      collected: false,
    })),
  );
  hazards.splice(
    0,
    hazards.length,
    ...level.hazards.map((hazard) => {
      const patrolPoints = hazard.patrolPoints.map((point) => ({ ...point }));
      return {
        ...hazard,
        patrolPoints,
        patrolTarget: 1,
        patrolSegmentProgress: 0,
        patrolPauseRemaining: 0,
        playerNear: false,
        isTurning: false,
        x: patrolPoints[0].x,
        y: patrolPoints[0].y,
        angle: Math.atan2(
          patrolPoints[1].y - patrolPoints[0].y,
          patrolPoints[1].x - patrolPoints[0].x,
        ),
        playerWasTouching: false,
      };
    }),
  );
  Object.assign(guardConfig, level.guardConfig);
  guards.splice(
    0,
    guards.length,
    ...level.patrols.map((points, index) => {
      const profile = level.guardPatrolProfiles
        ? level.guardPatrolProfiles[index]
        : null;
      return {
        patrolPoints: points.map((point) => ({ ...point })),
        patrolTarget: 1,
        patrolPhase: 0,
        patrolSpeedMultiplier: profile ? profile.speedMultiplier : 1,
        patrolEndpointPause: profile ? profile.endpointPause : 0,
        patrolPauseRemaining: 0,
        x: points[0].x,
        y: points[0].y,
        angle: Math.atan2(
          points[1].y - points[0].y,
          points[1].x - points[0].x,
        ),
        seesPlayer: false,
      };
    }),
  );
}

function resetGame() {
  stopActiveSoundEffects();
  loadLevel();
  player.x = startingPoint.x;
  player.y = startingPoint.y;
  player.hidden = false;
  state.detection = 0;
  state.detectionTrend = "steady";
  state.detectionTrendTimer = 0;
  state.detectionHudSignature = "";
  state.announcedDetectionTrend = "steady";
  riskTrendAnnouncement.textContent = "";
  state.noisePhaseElapsed = 0;
  state.noiseIsLoud = true;
  state.noiseVisualBlend = 1;
  if (audioContext) stopAmbience();
  setAmbienceNoiseLevel();
  state.riskWarningTimer = 0;
  state.hazardWarningTimer = 0;
  state.lastHazardLabel = "";
  state.scannerProximityActive = false;
  state.objectiveNoticeText = "";
  state.objectiveNoticeTimer = 0;
  state.lastGuardDetectionWasQuietMovement = false;
  state.paused = false;
  state.playerIsMoving = false;
  state.mode = "playing";
  state.lastTime = performance.now();
  runStats.quietMovementActive = false;
  resetGuards();
  keys.clear();
  pauseScreen.classList.add("hidden");
  endScreen.classList.add("hidden");
  endScreen.classList.remove(
    "guard-caught",
    "risk-caught",
    "hazard-caught",
    "success",
    "final-victory",
  );
  victoryStats.classList.add("hidden");
  document.getElementById("continueButton").classList.add("hidden");
  playAgainButton.classList.add("hidden");
  startScreen.classList.add("hidden");
  pauseButton.textContent = "Pause";
  pauseButton.setAttribute("aria-label", "Pause game");
  pauseButton.setAttribute("aria-pressed", "false");
  updateHud();
  updateCoverUI();
}

function resetRunStats() {
  runStats.stealthScore = STARTING_STEALTH_SCORE;
  runStats.elapsedSeconds = 0;
  runStats.detections = 0;
  runStats.quietMovementViolations = 0;
  runStats.levelsCompleted = 0;
  runStats.quietMovementActive = false;
}

function startNewRun() {
  state.levelIndex = 0;
  resetRunStats();
  resetGame();
}

function resetGuards() {
  for (const guard of guards) {
    const [start, next] = guard.patrolPoints;
    guard.x = start.x;
    guard.y = start.y;
    guard.patrolTarget = 1;
    guard.patrolPhase = 0;
    guard.patrolPauseRemaining = 0;
    guard.angle = Math.atan2(next.y - start.y, next.x - start.x);
    guard.seesPlayer = false;
  }
}

function updateNoise(deltaTime) {
  const wasLoud = state.noiseIsLoud;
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
  const targetBlend = state.noiseIsLoud ? 1 : 0;
  state.noiseVisualBlend +=
    (targetBlend - state.noiseVisualBlend) * Math.min(1, deltaTime * 5);
  if (state.noiseIsLoud !== wasLoud) {
    setAmbienceNoiseLevel();
    playCue(state.noiseIsLoud ? "noise-loud" : "noise-quiet");
  }
  updateNoiseFeedback();
}

function updateNoiseFeedback() {
  const phaseDuration = state.noiseIsLoud
    ? state.loudDuration
    : state.quietDuration;
  const timeRemaining = Math.max(
    0,
    phaseDuration - state.noisePhaseElapsed,
  );
  const warning =
    state.mode === "playing" &&
    timeRemaining <= state.noiseWarningDuration;
  const phaseKey = `${state.noiseIsLoud}:${warning}`;
  const nextPhase = state.noiseIsLoud ? "QUIET" : "LOUD";
  const statusText = state.noiseIsLoud
    ? "LOUD · MOVE"
    : "QUIET · STOP/HIDE";
  const statusLabel = state.noiseIsLoud
    ? "LOUD: safe to move"
    : "QUIET: stop or hide to avoid detection";

  if (state.noiseHudState !== phaseKey) {
    state.noiseHudState = phaseKey;
    noisePanel.classList.toggle("noise-is-loud", state.noiseIsLoud);
    noisePanel.classList.toggle("noise-is-quiet", !state.noiseIsLoud);
    noiseStatus.className =
      `noise-status ${state.noiseIsLoud ? "loud" : "quiet"}${warning ? " warning" : ""}`;
    noiseStatus.textContent = statusText;
    noiseStatus.setAttribute(
      "aria-label",
      warning
        ? `${statusLabel}. Noise changes to ${nextPhase} soon.`
        : statusLabel,
    );
  }

  const countdownText = warning
    ? `NEXT: ${nextPhase} · ${timeRemaining.toFixed(1)}s`
    : "";
  if (state.noiseCountdownText !== countdownText) {
    state.noiseCountdownText = countdownText;
    noiseCountdown.textContent = countdownText;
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

function canPlayerOccupy(x, y) {
  return (
    x - player.radius >= 0 &&
    x + player.radius <= state.width &&
    y - player.radius >= 0 &&
    y + player.radius <= state.height &&
    !obstacles.some((obstacle) =>
      circleIntersectsRectangle(
        { x, y, radius: player.radius },
        obstacle,
      ),
    )
  );
}

function patrolRouteIsClear(points, radius) {
  if (points.length < 2) return false;

  let routeLength = 0;
  for (let index = 0; index < points.length; index += 1) {
    const start = points[index];
    const end = points[(index + 1) % points.length];
    const segmentLength = Math.hypot(end.x - start.x, end.y - start.y);
    if (segmentLength === 0) return false;
    routeLength += segmentLength;

    const sampleCount = Math.ceil(segmentLength / PLAYER_COLLISION_STEP);
    for (let sample = 0; sample <= sampleCount; sample += 1) {
      const progress = sample / sampleCount;
      const x = start.x + (end.x - start.x) * progress;
      const y = start.y + (end.y - start.y) * progress;
      if (
        x - radius < 0 ||
        x + radius > state.width ||
        y - radius < 0 ||
        y + radius > state.height ||
        obstacles.some((obstacle) =>
          circleIntersectsRectangle({ x, y, radius }, obstacle),
        )
      ) {
        return false;
      }
    }
  }

  return routeLength > 0;
}

// Returns the first segment fraction that intersects a rectangle, or null.
function segmentRectangleIntersection(start, end, rectangle) {
  let entry = 0;
  let exitFraction = 1;
  const axes = [
    {
      start: start.x,
      delta: end.x - start.x,
      min: rectangle.x,
      max: rectangle.x + rectangle.width,
    },
    {
      start: start.y,
      delta: end.y - start.y,
      min: rectangle.y,
      max: rectangle.y + rectangle.height,
    },
  ];

  for (const axis of axes) {
    if (axis.delta === 0) {
      if (axis.start < axis.min || axis.start > axis.max) return null;
      continue;
    }

    let near = (axis.min - axis.start) / axis.delta;
    let far = (axis.max - axis.start) / axis.delta;
    if (near > far) [near, far] = [far, near];
    entry = Math.max(entry, near);
    exitFraction = Math.min(exitFraction, far);
    if (entry > exitFraction) return null;
  }

  return entry;
}

function isPointInGuardVision(guard, target) {
  const offsetX = target.x - guard.x;
  const offsetY = target.y - guard.y;
  const distance = Math.hypot(offsetX, offsetY);
  if (distance > getGuardVisionRange()) return false;

  const targetAngle = Math.atan2(offsetY, offsetX);
  const angleDifference = Math.atan2(
    Math.sin(targetAngle - guard.angle),
    Math.cos(targetAngle - guard.angle),
  );
  if (Math.abs(angleDifference) > guardConfig.visionAngle / 2) return false;

  const guardPosition = { x: guard.x, y: guard.y };
  return !obstacles.some((obstacle) => {
    const intersection = segmentRectangleIntersection(
      guardPosition,
      target,
      obstacle,
    );
    return intersection !== null && intersection < 1;
  });
}

function guardSeesPlayer(guard) {
  if (player.hidden) return false;
  if (isPointInGuardVision(guard, player)) return true;

  // Check the player's edge too, so partial cover does not count as fully hidden.
  for (let index = 0; index < GUARD_VISION_SAMPLE_COUNT; index += 1) {
    const angle = (index / GUARD_VISION_SAMPLE_COUNT) * Math.PI * 2;
    const target = {
      x: player.x + Math.cos(angle) * player.radius,
      y: player.y + Math.sin(angle) * player.radius,
    };
    if (isPointInGuardVision(guard, target)) return true;
  }

  return false;
}

function updateGuards(deltaTime) {
  for (const guard of guards) {
    advanceGuardPatrol(guard, guardConfig.patrolSpeed, deltaTime);
    guard.seesPlayer = guardSeesPlayer(guard);
  }
}

function getGuardVisionRange() {
  const quietMovement = state.playerIsMoving && !state.noiseIsLoud;
  return guardConfig.detectionRange *
    (quietMovement ? QUIET_GUARD_VISION_MULTIPLIER : 1);
}

function rotateAngleTowards(current, target, maxDelta) {
  const difference = Math.atan2(
    Math.sin(target - current),
    Math.cos(target - current),
  );
  if (Math.abs(difference) <= maxDelta) return target;
  return current + Math.sign(difference) * maxDelta;
}

function advancePatrol(entity, speed, deltaTime) {
  let remainingDistance = speed * deltaTime;
  const patrolLength = entity.patrolPoints.reduce((length, point, index) => {
    const nextPoint = entity.patrolPoints[
      (index + 1) % entity.patrolPoints.length
    ];
    return length + Math.hypot(nextPoint.x - point.x, nextPoint.y - point.y);
  }, 0);
  if (patrolLength > 0 && remainingDistance >= patrolLength) {
    remainingDistance %= patrolLength;
  }

  let reachedPoints = 0;
  while (remainingDistance > 0 && reachedPoints < entity.patrolPoints.length) {
    const target = entity.patrolPoints[entity.patrolTarget];
    const offsetX = target.x - entity.x;
    const offsetY = target.y - entity.y;
    const distance = Math.hypot(offsetX, offsetY);

    if (distance <= remainingDistance) {
      entity.x = target.x;
      entity.y = target.y;
      remainingDistance -= distance;
      entity.patrolTarget =
        (entity.patrolTarget + 1) % entity.patrolPoints.length;
      reachedPoints += 1;
    } else {
      entity.x += (offsetX / distance) * remainingDistance;
      entity.y += (offsetY / distance) * remainingDistance;
      remainingDistance = 0;
    }
  }

  const nextPoint = entity.patrolPoints[entity.patrolTarget];
  entity.angle = Math.atan2(nextPoint.y - entity.y, nextPoint.x - entity.x);
}

function advanceScannerPatrol(scanner, deltaTime) {
  const points = scanner.patrolPoints;
  if (points.length < 2) return;

  if (scanner.patrolPauseRemaining > 0) {
    scanner.patrolPauseRemaining = Math.max(
      0,
      scanner.patrolPauseRemaining - deltaTime,
    );
    scanner.isTurning = true;
  } else {
    const targetIndex = scanner.patrolTarget;
    const startIndex = (targetIndex + points.length - 1) % points.length;
    const start = points[startIndex];
    const target = points[targetIndex];
    const segmentLength = Math.hypot(
      target.x - start.x,
      target.y - start.y,
    );
    if (segmentLength === 0) return;

    const nextProgress =
      scanner.patrolSegmentProgress + (scanner.speed * deltaTime) / segmentLength;
    if (nextProgress >= 1) {
      scanner.x = target.x;
      scanner.y = target.y;
      scanner.patrolTarget = (targetIndex + 1) % points.length;
      scanner.patrolSegmentProgress = 0;
      scanner.patrolPauseRemaining = scanner.turnPause || 0;
    } else {
      scanner.patrolSegmentProgress = nextProgress;
      const progress =
        nextProgress * nextProgress * (3 - 2 * nextProgress);
      scanner.x = start.x + (target.x - start.x) * progress;
      scanner.y = start.y + (target.y - start.y) * progress;
    }
    scanner.isTurning = scanner.patrolPauseRemaining > 0;
  }

  const nextTarget = points[scanner.patrolTarget];
  const targetAngle = Math.atan2(
    nextTarget.y - scanner.y,
    nextTarget.x - scanner.x,
  );
  scanner.angle = rotateAngleTowards(
    scanner.angle,
    targetAngle,
    SCANNER_TURN_RATE * deltaTime,
  );
}

function advanceGuardPatrol(guard, speed, deltaTime) {
  const points = guard.patrolPoints;
  const patrolSpeed = speed * (guard.patrolSpeedMultiplier || 1);
  if (points.length !== 2) {
    const previousAngle = guard.angle;
    advancePatrol(guard, patrolSpeed, deltaTime);
    guard.angle = rotateAngleTowards(
      previousAngle,
      guard.angle,
      GUARD_TURN_RATE * deltaTime,
    );
    return;
  }

  const [start, end] = points;
  const offsetX = end.x - start.x;
  const offsetY = end.y - start.y;
  const routeLength = Math.hypot(offsetX, offsetY);
  if (routeLength === 0) return;

  if (guard.patrolPauseRemaining > 0) {
    guard.patrolPauseRemaining = Math.max(
      0,
      guard.patrolPauseRemaining - deltaTime,
    );
  } else {
    const nextPhase = guard.patrolPhase +
      (patrolSpeed * deltaTime * GUARD_PATROL_EASE_FACTOR) / routeLength;
    if (guard.patrolPhase < 1 && nextPhase >= 1) {
      guard.patrolPhase = 1;
      guard.patrolPauseRemaining = guard.patrolEndpointPause || 0;
    } else if (guard.patrolPhase >= 1 && nextPhase >= 2) {
      guard.patrolPhase = 0;
      guard.patrolPauseRemaining = guard.patrolEndpointPause || 0;
    } else {
      guard.patrolPhase = nextPhase % 2;
    }
  }

  const movingForward = guard.patrolPhase < 1;
  const legProgress = movingForward
    ? guard.patrolPhase
    : guard.patrolPhase - 1;
  const easedProgress =
    legProgress * legProgress * (3 - 2 * legProgress);
  const progress = movingForward ? easedProgress : 1 - easedProgress;

  guard.x = start.x + offsetX * progress;
  guard.y = start.y + offsetY * progress;
  guard.patrolTarget = movingForward ? 1 : 0;
  guard.isPausing = guard.patrolPauseRemaining > 0;

  const direction = movingForward ? 1 : -1;
  const targetAngle = Math.atan2(offsetY * direction, offsetX * direction);
  guard.angle = rotateAngleTowards(
    guard.angle,
    targetAngle,
    GUARD_TURN_RATE * deltaTime,
  );
}

function updateObjectives() {
  let collectedAny = false;
  const collectedLabels = [];
  for (const objective of objectives) {
    if (
      !objective.collected &&
      Math.hypot(player.x - objective.x, player.y - objective.y) <=
        player.radius + objective.radius
    ) {
      objective.collected = true;
      objective.collectedAt = performance.now();
      collectedAny = true;
      collectedLabels.push(objective.label);
      playCue("target-collected");
    }
  }

  if (collectedAny) {
    const remaining = objectives.filter(
      (objective) => !objective.collected,
    ).length;
    state.objectiveNoticeText = remaining === 0
      ? "BOTH TARGETS SECURED · EXIT OPEN"
      : `${collectedLabels.join(" + ")} SECURED · ${remaining} TARGET LEFT`;
    state.objectiveNoticeTimer = 2;
    updateHud();
  }
}

function updateHazards(deltaTime) {
  const wasScannerProximityActive = state.scannerProximityActive;
  state.scannerProximityActive = false;
  for (const hazard of hazards) {
    if (hazard.kind === "scanner") {
      advanceScannerPatrol(hazard, deltaTime);
    } else {
      advancePatrol(hazard, hazard.speed, deltaTime);
    }

    const distance = Math.hypot(player.x - hazard.x, player.y - hazard.y);
    const warningDistance =
      hazard.warningDistance || SCANNER_WARNING_DISTANCE;
    hazard.playerNear =
      hazard.kind === "scanner" &&
      !player.hidden &&
      distance <=
        player.radius + hazard.radius + warningDistance;
    if (hazard.playerNear) state.scannerProximityActive = true;

    const touchingPlayer =
      !player.hidden && distance <= player.radius + hazard.radius;
    if (!touchingPlayer) {
      hazard.playerWasTouching = false;
      continue;
    }
    if (hazard.playerWasTouching) continue;

    hazard.playerWasTouching = true;
    const previousDetection = state.detection;
    state.detection = Math.min(
      100,
      state.detection + HAZARD_COLLISION_DETECTION,
    );
    if (state.detection > previousDetection) {
      state.detectionTrend = "rising";
      state.detectionTrendTimer = 0.7;
    }
    state.riskWarningTimer = 1.2;
    state.hazardWarningTimer = 1.2;
    state.lastHazardLabel = hazard.label;
    runStats.stealthScore = Math.max(
      0,
      runStats.stealthScore - HAZARD_COLLISION_SCORE_PENALTY,
    );
    updateHud();
    if (state.detection >= 100) {
      endGame(false, "hazard");
      return;
    }
    playCue("hazard-alert");
  }
  if (state.scannerProximityActive !== wasScannerProximityActive) {
    updateHud();
  }
}

function movePlayer(deltaTime) {
  if (state.mode !== "playing" || state.paused || player.hidden) return false;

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

  const stepCount = Math.max(
    1,
    Math.ceil(Math.hypot(movementX, movementY) / PLAYER_COLLISION_STEP),
  );
  const stepX = movementX / stepCount;
  const stepY = movementY / stepCount;

  for (let index = 0; index < stepCount; index += 1) {
    if (canPlayerOccupy(player.x + stepX, player.y)) {
      player.x += stepX;
    }
    if (canPlayerOccupy(player.x, player.y + stepY)) {
      player.y += stepY;
    }
  }

  return player.x !== previousX || player.y !== previousY;
}

function getHidingZoneAtPlayer() {
  return hidingZones.find((zone) =>
    circleIntersectsRectangle(player, zone),
  );
}

function toggleHiding() {
  if (state.mode !== "playing" || state.paused) return;

  const wasHidden = player.hidden;
  if (player.hidden) {
    player.hidden = false;
  } else if (getHidingZoneAtPlayer()) {
    player.hidden = true;
  } else {
    return;
  }

  playCue(wasHidden ? "cover-exit" : "cover-enter");
  keys.clear();
  state.playerIsMoving = false;
  updateCoverUI();
}

function updateCoverUI() {
  const isNearCover = Boolean(getHidingZoneAtPlayer());
  const nextCoverUiState = player.hidden
    ? "hidden"
    : isNearCover
      ? "available"
      : "none";
  if (nextCoverUiState === coverUiState) return;
  coverUiState = nextCoverUiState;

  if (player.hidden) {
    coverStatus.classList.remove("hidden");
    coverPrompt.textContent = "HIDDEN · PRESS E TO EXIT COVER";
    coverPrompt.classList.remove("hidden");
    return;
  }

  coverStatus.classList.add("hidden");
  if (isNearCover) {
    coverPrompt.textContent = "PRESS E TO HIDE";
    coverPrompt.classList.remove("hidden");
  } else {
    coverPrompt.classList.add("hidden");
  }
}

function updateDetection(deltaTime, isMoving) {
  const previousDetection = state.detection;
  const wasRiskWarningActive = state.riskWarningTimer > 0;
  const quietMovement = isMoving && !state.noiseIsLoud;

  if (quietMovement) {
    if (!runStats.quietMovementActive) {
      runStats.quietMovementViolations += 1;
    }
    runStats.quietMovementActive = true;
    runStats.stealthScore = Math.max(
      0,
      runStats.stealthScore -
        QUIET_MOVEMENT_SCORE_PENALTY_PER_SECOND * deltaTime,
    );
    state.detection += QUIET_MOVEMENT_DETECTION_PER_SECOND * deltaTime;
  } else {
    runStats.quietMovementActive = false;
  }

  if (isMoving && state.noiseIsLoud) {
    state.detection = Math.max(0, state.detection - 4 * deltaTime);
  } else if (!isMoving) {
    state.detection = Math.max(0, state.detection - 9 * deltaTime);
  }

  state.detection = Math.min(100, state.detection);
  if (state.detection > previousDetection) {
    state.detectionTrend = "rising";
    state.detectionTrendTimer = 0.7;
    state.riskWarningTimer = 0.55;
    if (!wasRiskWarningActive) playCue("risk-warning");
  } else if (state.detection < previousDetection) {
    state.detectionTrend = "falling";
    state.detectionTrendTimer = 0.7;
    state.riskWarningTimer = Math.max(
      0,
      state.riskWarningTimer - deltaTime,
    );
  } else {
    state.detectionTrendTimer = Math.max(
      0,
      state.detectionTrendTimer - deltaTime,
    );
    state.riskWarningTimer = Math.max(
      0,
      state.riskWarningTimer - deltaTime,
    );
    if (state.detectionTrendTimer === 0) {
      state.detectionTrend = "steady";
    }
  }

  if (state.detection >= 100) endGame(false, "risk");
}

function updateHud() {
  const levelNumber = state.levelIndex + 1;
  const displayedScore = Math.floor(runStats.stealthScore);
  const hasObjectives = objectives.length > 0;
  const collectedObjectives = objectives.filter(
    (objective) => objective.collected,
  ).length;
  levelIndicator.textContent = `LEVEL ${levelNumber}`;
  levelIndicator.setAttribute(
    "aria-label",
    `Current level ${levelNumber}: ${levels[state.levelIndex].name}`,
  );
  scoreIndicator.textContent = String(displayedScore);
  scoreIndicator.setAttribute("aria-label", `Stealth score ${displayedScore}`);
  timerIndicator.textContent = formatElapsedTime(runStats.elapsedSeconds);
  timerIndicator.setAttribute(
    "aria-label",
    `Elapsed time ${timerIndicator.textContent}`,
  );
  hud.classList.toggle("has-objectives", hasObjectives);
  targetProgress.classList.toggle("hidden", !hasObjectives);
  objectiveIndicators.classList.toggle("hidden", !hasObjectives);
  if (hasObjectives) {
    const exitUnlocked = collectedObjectives === objectives.length;
    const progressPercent =
      objectives.length > 0
        ? (collectedObjectives / objectives.length) * 100
        : 0;
    targetProgress.textContent =
      `TARGETS ${collectedObjectives}/${objectives.length}`;
    targetProgress.setAttribute(
      "aria-label",
      `Objectives collected: ${collectedObjectives} of ${objectives.length}. Exit ${exitUnlocked ? "unlocked" : "locked"}.`,
    );
    exitStatus.textContent = exitUnlocked ? "EXIT OPEN" : "EXIT LOCKED";
    exitStatus.classList.toggle("unlocked", exitUnlocked);
    exitStatus.setAttribute(
      "aria-label",
      exitUnlocked
        ? "Exit open; both objectives secured."
        : "Exit locked; collect both objectives.",
    );
    objectiveProgressFill.style.width = `${progressPercent}%`;
    objectiveProgressMeter.setAttribute(
      "aria-valuemax",
      String(objectives.length),
    );
    objectiveProgressMeter.setAttribute(
      "aria-valuenow",
      String(collectedObjectives),
    );
    objectiveProgressMeter.setAttribute(
      "aria-valuetext",
      `${collectedObjectives} of ${objectives.length} objectives collected`,
    );
  }
  updateObjectiveIndicator(
    keycardIndicator,
    objectives.find((objective) => objective.id === "keycard"),
  );
  updateObjectiveIndicator(
    relayIndicator,
    objectives.find((objective) => objective.id === "relay"),
  );
  updateNoiseFeedback();
  updateDetectionFeedback();
}

function updateDetectionFeedback() {
  const displayedDetection = Math.round(state.detection);
  const riskLevel = state.detection >= 70
    ? "high"
    : state.detection >= 40
      ? "caution"
      : "low";
  const riskLabel = riskLevel === "high"
    ? "HIGH"
    : riskLevel === "caution"
      ? "CAUTION"
      : "LOW";
  const trend = state.detectionTrendTimer > 0
    ? state.detectionTrend
    : "steady";
  const hazardHit = state.hazardWarningTimer > 0;
  let warningText = "RISK RISING";
  if (hazardHit) {
    warningText = `${state.lastHazardLabel || "HAZARD"} HIT`;
  } else if (state.scannerProximityActive) {
    warningText = "SCANNER NEAR";
  } else if (runStats.quietMovementActive) {
    warningText = "QUIET = RISK";
  } else if (trend === "falling") {
    warningText = "RISK EASING";
  }
  const warningVisible =
    state.mode === "playing" &&
    (state.riskWarningTimer > 0 ||
      hazardHit ||
      state.scannerProximityActive ||
      state.detectionTrendTimer > 0);
  const warningSignature = `${warningText}:${warningVisible}:${state.scannerProximityActive}:${trend}`;
  const signature =
    `${displayedDetection}:${riskLevel}:${warningSignature}`;

  if (state.detectionHudSignature === signature) return;
  state.detectionHudSignature = signature;

  detectionFill.style.width = `${displayedDetection}%`;
  detectionFill.style.backgroundColor =
    riskLevel === "high"
      ? "#e56b73"
      : riskLevel === "caution"
        ? "#d5aa72"
        : "#66d6a3";
  detectionPanel.dataset.riskLevel = riskLevel;
  detectionPanel.dataset.riskLabel =
    `${riskLabel} ${displayedDetection}%`;
  detectionPanel.dataset.riskTrend = trend;
  detectionPanel.classList.toggle("danger", riskLevel === "high");
  detectionMeter.setAttribute(
    "aria-valuenow",
    String(displayedDetection),
  );
  detectionMeter.setAttribute(
    "aria-valuetext",
    `${displayedDetection}% detection risk, ${trend}`,
  );

  riskWarning.textContent = warningText;
  riskWarning.classList.toggle(
    "scanner-near",
    state.scannerProximityActive && !hazardHit,
  );
  riskWarning.classList.toggle(
    "recovering",
    trend === "falling" &&
      !hazardHit &&
      !state.scannerProximityActive,
  );
  riskWarning.classList.toggle("hidden", !warningVisible);

  if (state.announcedDetectionTrend !== trend) {
    state.announcedDetectionTrend = trend;
    riskTrendAnnouncement.textContent =
      trend === "rising"
        ? "Detection risk is increasing."
        : trend === "falling"
          ? "Detection risk is decreasing."
          : "";
  }
}

function updateObjectiveIndicator(indicator, objective) {
  const collected = Boolean(objective && objective.collected);
  indicator.classList.toggle("collected", collected);
  indicator.setAttribute(
    "aria-label",
    objective
      ? `${objective.label}: ${collected ? "collected" : "not collected"}`
      : "Objective inactive",
  );
}

function getPerformanceRating(score) {
  if (score >= 900) return "MASTER STEALTH";
  if (score >= 700) return "EXPERT";
  if (score >= 400) return "SURVIVOR";
  return "DETECTED TOO OFTEN";
}

function formatElapsedTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function updateVictoryStats() {
  const score = Math.floor(runStats.stealthScore);
  finalScore.textContent = String(score);
  performanceRating.textContent = getPerformanceRating(score);
  completionTime.textContent = formatElapsedTime(runStats.elapsedSeconds);
  detectionCount.textContent = String(runStats.detections);
  quietViolationCount.textContent = String(runStats.quietMovementViolations);
  levelsCompleted.textContent = String(runStats.levelsCompleted);
}

function playerReachedExit() {
  if (objectives.some((objective) => !objective.collected)) return false;
  return (
    player.x + player.radius >= exit.x &&
    player.x - player.radius <= exit.x + exit.width &&
    player.y + player.radius >= exit.y &&
    player.y - player.radius <= exit.y + exit.height
  );
}

function endGame(won, reason = "risk") {
  if (state.mode !== "playing") return;

  stopActiveSoundEffects();
  keys.clear();
  state.playerIsMoving = false;
  runStats.quietMovementActive = false;
  endScreen.classList.remove(
    "guard-caught",
    "risk-caught",
    "hazard-caught",
    "success",
    "final-victory",
  );
  victoryStats.classList.add("hidden");

  if (won && state.levelIndex < levels.length - 1) {
    runStats.levelsCompleted += 1;
    playCue("level-complete");
    state.mode = "level-complete";
    endEyebrow.textContent = `Level ${state.levelIndex + 1} complete`;
    endTitle.textContent = `Next: Level ${state.levelIndex + 2}`;
    endMessage.textContent =
      "You reached the exit unseen. Continue when you're ready for a harder route and more guards.";
    endScreen.classList.add("success");
    playAgainButton.classList.add("hidden");
    continueButton.classList.remove("hidden");
  } else if (won) {
    state.mode = "won";
    playCue("final-victory");
    stopAmbience();
    endEyebrow.textContent = "Success · Exit reached unseen";
    endTitle.textContent = "Final victory!";
    endMessage.textContent =
      "You escaped both levels without being caught. Well played.";
    endScreen.classList.add("success");
    endScreen.classList.add("final-victory");
    runStats.levelsCompleted += 1;
    updateVictoryStats();
    victoryStats.classList.remove("hidden");
    playAgainButton.textContent = "Play again";
    playAgainButton.classList.remove("hidden");
    continueButton.classList.add("hidden");
  } else {
    state.mode = "lost";
    const defeatDelay =
      reason === "guard" ? 0.32 : reason === "hazard" ? 0.2 : 0.12;
    if (reason === "guard") playCue("guard-alert");
    if (reason === "hazard") playCue("hazard-alert");
    playCue("game-over", defeatDelay);
    stopAmbience();
    if (reason === "guard") {
      endEyebrow.textContent = "Guard alert";
      endTitle.textContent = "You were spotted!";
      endMessage.textContent = state.lastGuardDetectionWasQuietMovement
        ? "Quiet movement exposed your position to a nearby guard. Move during LOUD noise or hide in marked cover."
        : "A guard saw you outside cover. Stay out of amber vision cones or hide.";
      endScreen.classList.add("guard-caught");
    } else if (reason === "hazard") {
      endEyebrow.textContent = "Moving hazard";
      endTitle.textContent = `${state.lastHazardLabel || "Hazard"} alert!`;
      endMessage.textContent =
        `The ${state.lastHazardLabel.toLowerCase() || "hazard"} filled your detection meter. Time its path and choose another route.`;
      endScreen.classList.add("hazard-caught");
    } else {
      endEyebrow.textContent = "Detection maximum";
      endTitle.textContent = "Risk reached 100%.";
      endMessage.textContent =
        "You made too much noise. Stop during QUIET moments and move during LOUD ones.";
      endScreen.classList.add("risk-caught");
    }

    playAgainButton.textContent = `Retry Level ${state.levelIndex + 1}`;
    playAgainButton.classList.remove("hidden");
    continueButton.classList.add("hidden");
  }

  endScreen.classList.remove("hidden");
}

function continueToNextLevel() {
  if (
    state.mode !== "level-complete" ||
    state.levelIndex >= levels.length - 1
  ) {
    return;
  }

  state.levelIndex += 1;
  resetGame();
}

function replayFromEnd() {
  if (state.mode !== "won" && state.mode !== "lost") return;

  if (state.mode === "won") {
    startNewRun();
  } else {
    resetGame();
  }
}

function update(deltaTime) {
  if (state.mode !== "playing" || state.paused) return;

  runStats.elapsedSeconds += deltaTime;
  state.hazardWarningTimer = Math.max(
    0,
    state.hazardWarningTimer - deltaTime,
  );
  state.objectiveNoticeTimer = Math.max(
    0,
    state.objectiveNoticeTimer - deltaTime,
  );
  updateNoise(deltaTime);
  const isMoving = movePlayer(deltaTime);
  state.playerIsMoving = isMoving;
  updateFootsteps(deltaTime, isMoving);
  updateDetection(deltaTime, isMoving);
  if (state.mode !== "playing") return;

  updateObjectives();
  updateHazards(deltaTime);
  if (state.mode !== "playing") return;
  updateDetectionFeedback();

  updateGuards(deltaTime);
  if (guards.some((guard) => guard.seesPlayer)) {
    state.lastGuardDetectionWasQuietMovement =
      state.playerIsMoving && !state.noiseIsLoud;
    runStats.detections += 1;
    runStats.stealthScore = Math.max(
      0,
      runStats.stealthScore - GUARD_DETECTION_SCORE_PENALTY,
    );
    state.detection = 100;
    state.detectionTrend = "rising";
    state.detectionTrendTimer = 0.7;
    state.riskWarningTimer = 0;
    updateHud();
    endGame(false, "guard");
    return;
  }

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

  const blend = state.noiseVisualBlend;
  const tintRed = Math.round(213 + (102 - 213) * blend);
  const tintGreen = Math.round(170 + (214 - 170) * blend);
  const tintBlue = Math.round(114 + (163 - 114) * blend);
  context.fillStyle = `rgba(${tintRed}, ${tintGreen}, ${tintBlue}, 0.045)`;
  context.fillRect(0, 0, state.width, state.height);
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
  const locked = objectives.some((objective) => !objective.collected);
  const pulse = (Math.sin(runStats.elapsedSeconds * 3) + 1) / 2;
  context.save();
  context.shadowColor = locked
    ? "rgba(213, 170, 114, 0.7)"
    : "rgba(102, 214, 163, 0.75)";
  context.shadowBlur = 7 + pulse * 7;
  context.fillStyle = locked
    ? "rgba(213, 170, 114, 0.18)"
    : "rgba(102, 214, 163, 0.18)";
  context.fillRect(
    exit.x - 8,
    exit.y - 8,
    exit.width + 16,
    exit.height + 16,
  );
  context.restore();

  context.fillStyle = locked ? "#d5aa72" : "#66d6a3";
  context.fillRect(exit.x, exit.y, exit.width, exit.height);
  context.strokeStyle = locked ? "#ffe4b9" : "#d9ffec";
  context.lineWidth = 2;
  context.strokeRect(exit.x + 1, exit.y + 1, exit.width - 2, exit.height - 2);
  context.strokeStyle = locked
    ? "rgba(45, 30, 16, 0.55)"
    : "rgba(9, 24, 18, 0.6)";
  context.lineWidth = 1;
  context.strokeRect(exit.x + 5, exit.y + 5, exit.width - 10, exit.height - 10);
  context.fillStyle = locked ? "#2d1e10" : "#091812";
  context.font = "800 14px system-ui";
  context.textAlign = "center";
  context.fillText(
    locked ? "LOCKED" : "EXIT",
    exit.x + exit.width / 2,
    exit.y + exit.height / 2 + 5,
  );
}

function drawObjectives() {
  for (const objective of objectives) {
    if (objective.collected && Number.isFinite(objective.collectedAt)) {
      const progress = (performance.now() - objective.collectedAt) / 700;
      if (progress >= 0 && progress < 1) {
        context.beginPath();
        context.arc(
          objective.x,
          objective.y,
          objective.radius + 6 + progress * 24,
          0,
          Math.PI * 2,
        );
        context.strokeStyle = `rgba(156, 224, 182, ${(1 - progress) * 0.8})`;
        context.lineWidth = 2.5;
        context.stroke();
      }
    }

    context.save();
    context.translate(objective.x, objective.y);

    const pulse =
      (Math.sin(runStats.elapsedSeconds * 3 + objective.x) + 1) / 2;
    const objectiveColor = objective.shape === "card"
      ? "#77c4e6"
      : "#d5aa72";
    context.beginPath();
    context.arc(
      0,
      0,
      objective.radius + 7 + (objective.collected ? 0 : pulse * 3),
      0,
      Math.PI * 2,
    );
    context.shadowColor = objective.collected
      ? "rgba(102, 214, 163, 0.8)"
      : objective.shape === "card"
        ? "rgba(119, 196, 230, 0.75)"
        : "rgba(213, 170, 114, 0.75)";
    context.shadowBlur = 12 + pulse * 5;
    context.fillStyle = objective.collected
      ? "rgba(102, 214, 163, 0.16)"
      : objective.shape === "card"
        ? "rgba(119, 196, 230, 0.16)"
        : "rgba(213, 170, 114, 0.18)";
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = objective.collected ? "#66d6a3" : objectiveColor;
    context.lineWidth = 2;
    context.stroke();

    if (objective.collected) {
      context.beginPath();
      context.arc(0, 0, objective.radius, 0, Math.PI * 2);
      context.fillStyle = "rgba(102, 214, 163, 0.22)";
      context.fill();
      context.strokeStyle = "#66d6a3";
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-6, 0);
      context.lineTo(-1, 5);
      context.lineTo(7, -6);
      context.stroke();
    } else if (objective.shape === "card") {
      context.fillStyle = "#77c4e6";
      context.strokeStyle = "#d9f3ff";
      context.lineWidth = 2;
      context.fillRect(-15, -10, 30, 20);
      context.strokeRect(-15, -10, 30, 20);
      context.fillStyle = "#183347";
      context.fillRect(-10, -5, 7, 7);
      context.fillRect(2, -4, 9, 2);
      context.fillRect(2, 2, 7, 2);
    } else {
      context.rotate(Math.PI / 4);
      context.fillStyle = "#d5aa72";
      context.strokeStyle = "#ffe4b9";
      context.lineWidth = 2;
      context.fillRect(-12, -12, 24, 24);
      context.strokeRect(-12, -12, 24, 24);
      context.fillStyle = "#523a20";
      context.fillRect(-4, -4, 8, 8);
    }

    context.restore();
    const label = objective.collected ? "SECURED" : objective.label;
    context.font = "900 11px system-ui";
    const labelWidth = context.measureText(label).width + 12;
    context.fillStyle = "rgba(8, 13, 20, 0.96)";
    context.strokeStyle = objective.collected ? "#66d6a3" : objectiveColor;
    context.lineWidth = 1.5;
    context.fillRect(
      objective.x - labelWidth / 2,
      objective.y + 20,
      labelWidth,
      16,
    );
    context.strokeRect(
      objective.x - labelWidth / 2,
      objective.y + 20,
      labelWidth,
      16,
    );
    context.fillStyle = objective.collected
      ? "#9ce0b6"
      : objective.shape === "card"
        ? "#d9f3ff"
        : "#ffe4b9";
    context.textAlign = "center";
    context.fillText(label, objective.x, objective.y + 32);
  }
}

function drawObjectiveNotice() {
  if (state.levelIndex !== 1 || state.objectiveNoticeTimer <= 0) return;

  context.save();
  context.font = "900 14px system-ui";
  context.textAlign = "center";
  const width = context.measureText(state.objectiveNoticeText).width + 28;
  const x = (state.width - width) / 2;
  const alpha = Math.min(1, state.objectiveNoticeTimer / 0.25);
  context.globalAlpha = alpha;
  context.shadowColor = "rgba(102, 214, 163, 0.45)";
  context.shadowBlur = 12;
  context.fillStyle = "rgba(8, 22, 18, 0.96)";
  context.fillRect(x, 14, width, 32);
  context.shadowBlur = 0;
  context.strokeStyle = "#9ce0b6";
  context.lineWidth = 2;
  context.strokeRect(x + 1, 15, width - 2, 30);
  context.fillStyle = "#d9ffea";
  context.fillText(state.objectiveNoticeText, state.width / 2, 35);
  context.restore();
}

function drawPatrolArrow(start, end, progress, color) {
  const x = start.x + (end.x - start.x) * progress;
  const y = start.y + (end.y - start.y) * progress;
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.beginPath();
  context.moveTo(5, 0);
  context.lineTo(-4, -4);
  context.lineTo(-4, 4);
  context.closePath();
  context.fillStyle = color;
  context.fill();
  context.restore();
}

function drawBidirectionalRouteArrows(points, color) {
  for (let index = 0; index < points.length - 1; index += 1) {
    drawPatrolArrow(points[index], points[index + 1], 0.28, color);
    drawPatrolArrow(points[index + 1], points[index], 0.28, color);
  }
}

function drawLoopRouteArrows(points, color) {
  for (let index = 0; index < points.length; index += 1) {
    drawPatrolArrow(
      points[index],
      points[(index + 1) % points.length],
      0.5,
      color,
    );
  }
}

function drawHazardRoutes() {
  for (const hazard of hazards) {
    const isScanner = hazard.kind === "scanner";
    const routeColor = isScanner ? "#e8a4f3" : "#ffd08e";
    context.save();
    context.beginPath();
    context.moveTo(hazard.patrolPoints[0].x, hazard.patrolPoints[0].y);
    for (let index = 1; index < hazard.patrolPoints.length; index += 1) {
      context.lineTo(hazard.patrolPoints[index].x, hazard.patrolPoints[index].y);
    }
    if (isScanner) context.closePath();
    context.strokeStyle = isScanner
      ? "rgba(203, 121, 222, 0.18)"
      : "rgba(240, 163, 95, 0.18)";
    context.lineWidth = 9;
    context.stroke();
    context.strokeStyle = routeColor;
    context.lineWidth = 2.5;
    context.setLineDash([8, 5]);
    context.stroke();
    context.setLineDash([]);
    if (isScanner) {
      drawLoopRouteArrows(hazard.patrolPoints, routeColor);
    } else {
      drawBidirectionalRouteArrows(hazard.patrolPoints, routeColor);
    }

    for (const point of hazard.patrolPoints) {
      context.beginPath();
      context.arc(point.x, point.y, 5, 0, Math.PI * 2);
      context.fillStyle = isScanner ? "#351f3b" : "#3d2c1d";
      context.fill();
      context.strokeStyle = routeColor;
      context.lineWidth = 2;
      context.stroke();
    }

    context.restore();
  }
}

function drawGuardPatrolRoutes() {
  for (const guard of guards) {
    context.save();
    context.beginPath();
    context.moveTo(guard.patrolPoints[0].x, guard.patrolPoints[0].y);
    for (let index = 1; index < guard.patrolPoints.length; index += 1) {
      context.lineTo(guard.patrolPoints[index].x, guard.patrolPoints[index].y);
    }
    if (guard.patrolPoints.length > 2) context.closePath();

    context.strokeStyle = "rgba(119, 196, 230, 0.12)";
    context.lineWidth = 7;
    context.stroke();
    context.strokeStyle = "rgba(151, 214, 240, 0.78)";
    context.lineWidth = 1.75;
    context.setLineDash([5, 6]);
    context.stroke();
    context.setLineDash([]);
    drawBidirectionalRouteArrows(
      guard.patrolPoints,
      "rgba(184, 234, 255, 0.95)",
    );

    for (const point of guard.patrolPoints) {
      context.beginPath();
      context.arc(point.x, point.y, 4, 0, Math.PI * 2);
      context.fillStyle = "#182b38";
      context.fill();
      context.strokeStyle = "#b8eaff";
      context.lineWidth = 1.5;
      context.stroke();
    }

    if (state.levelIndex === 0) {
      const midpoint = guard.patrolPoints.reduce(
        (sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }),
        { x: 0, y: 0 },
      );
      midpoint.x /= guard.patrolPoints.length;
      midpoint.y /= guard.patrolPoints.length;
      context.font = "800 8px system-ui";
      context.textAlign = "center";
      const label = "GUARD ROUTE";
      const labelWidth = context.measureText(label).width + 10;
      context.fillStyle = "rgba(16, 29, 39, 0.92)";
      context.fillRect(
        midpoint.x - labelWidth / 2,
        midpoint.y + 13,
        labelWidth,
        13,
      );
      context.fillStyle = "#c8edff";
      context.fillText(label, midpoint.x, midpoint.y + 22);
    }
    context.restore();
  }
}

function drawHazards() {
  for (const hazard of hazards) {
    const isScanner = hazard.kind === "scanner";
    const isTurning = isScanner && hazard.isTurning;
    const accent = isScanner ? "#d984ec" : "#f0a35f";
    const highlight = isScanner ? "#f5d2ff" : "#fff0d6";
    const ringFill = isScanner
      ? "rgba(217, 132, 236, 0.13)"
      : "rgba(240, 163, 95, 0.14)";
    const ringStroke = isScanner
      ? "rgba(245, 210, 255, 0.84)"
      : "rgba(255, 224, 181, 0.86)";
    const labelFill = isScanner
      ? "rgba(42, 24, 49, 0.96)"
      : "rgba(48, 34, 20, 0.96)";
    context.beginPath();
    context.arc(
      hazard.x,
      hazard.y,
      hazard.radius + player.radius,
      0,
      Math.PI * 2,
    );
    context.fillStyle = ringFill;
    context.fill();
    context.strokeStyle = ringStroke;
    context.lineWidth = 2;
    context.setLineDash([5, 4]);
    context.stroke();
    context.setLineDash([]);

    if (isScanner) {
      const warningDistance =
        hazard.warningDistance || SCANNER_WARNING_DISTANCE;
      context.beginPath();
      context.arc(
        hazard.x,
        hazard.y,
        hazard.radius + player.radius + warningDistance,
        0,
        Math.PI * 2,
      );
      context.strokeStyle = hazard.playerNear
        ? "rgba(245, 210, 255, 0.72)"
        : "rgba(217, 132, 236, 0.2)";
      context.lineWidth = hazard.playerNear ? 2 : 1;
      context.setLineDash(hazard.playerNear ? [4, 3] : [8, 8]);
      context.stroke();
      context.setLineDash([]);
    }

    context.save();
    context.translate(hazard.x, hazard.y);
    context.rotate(hazard.angle);
    if (isScanner) context.rotate(Math.PI / 4);

    context.beginPath();
    context.arc(0, 0, hazard.radius + 6, 0, Math.PI * 2);
    context.fillStyle = isScanner
      ? "rgba(217, 132, 236, 0.34)"
      : "rgba(240, 163, 95, 0.34)";
    context.fill();
    context.strokeStyle = ringStroke;
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(0, 0, hazard.radius + 5, 0, Math.PI * 2);
    context.stroke();
    context.shadowColor = accent;
    context.shadowBlur = 11;
    context.fillStyle = accent;
    context.fillRect(
      -hazard.radius,
      -hazard.radius,
      hazard.radius * 2,
      hazard.radius * 2,
    );
    context.strokeStyle = highlight;
    context.lineWidth = 2;
    context.shadowBlur = 0;
    context.strokeRect(
      -hazard.radius,
      -hazard.radius,
      hazard.radius * 2,
      hazard.radius * 2,
    );
    context.fillStyle = isScanner ? "#3d2146" : "#4a3019";
    if (isScanner) {
      context.beginPath();
      context.arc(0, 0, isTurning ? 5 : 3.5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = highlight;
      context.lineWidth = 1.5;
      context.stroke();
    } else {
      context.fillRect(1, -3, hazard.radius + 4, 6);
    }

    context.restore();
    context.font = "900 9px system-ui";
    context.textAlign = "center";
    const labelWidth = context.measureText(hazard.label).width + 12;
    context.fillStyle = labelFill;
    context.strokeStyle = accent;
    context.lineWidth = 1.5;
    context.fillRect(
      hazard.x - labelWidth / 2,
      hazard.y - hazard.radius - 24,
      labelWidth,
      16,
    );
    context.strokeRect(
      hazard.x - labelWidth / 2,
      hazard.y - hazard.radius - 24,
      labelWidth,
      16,
    );
    context.fillStyle = highlight;
    context.fillText(hazard.label, hazard.x, hazard.y - hazard.radius - 12);
  }
}

function drawObstacles() {
  for (const obstacle of obstacles) {
    context.save();
    context.shadowColor = "rgba(0, 0, 0, 0.42)";
    context.shadowBlur = 8;
    context.shadowOffsetY = 3;
    context.fillStyle = "#3d4d63";
    context.fillRect(
      obstacle.x,
      obstacle.y,
      obstacle.width,
      obstacle.height,
    );
    context.shadowBlur = 0;
    context.shadowOffsetY = 0;
    context.strokeStyle = "#a3b4ca";
    context.lineWidth = 2;
    context.strokeRect(
      obstacle.x + 0.75,
      obstacle.y + 0.75,
      obstacle.width - 1.5,
      obstacle.height - 1.5,
    );
    context.save();
    context.beginPath();
    context.rect(
      obstacle.x + 2,
      obstacle.y + 2,
      obstacle.width - 4,
      obstacle.height - 4,
    );
    context.clip();
    context.strokeStyle = "rgba(210, 224, 240, 0.12)";
    context.lineWidth = 1;
    for (
      let offset = -obstacle.height;
      offset < obstacle.width;
      offset += 22
    ) {
      context.beginPath();
      context.moveTo(obstacle.x + offset, obstacle.y + obstacle.height);
      context.lineTo(
        obstacle.x + offset + obstacle.height,
        obstacle.y,
      );
      context.stroke();
    }
    context.restore();

    context.fillStyle = "#91a6c0";
    context.fillRect(obstacle.x, obstacle.y, obstacle.width, 6);
    context.fillStyle = "rgba(15, 23, 35, 0.5)";
    context.fillRect(
      obstacle.x + 5,
      obstacle.y + 11,
      2,
      Math.max(0, obstacle.height - 22),
    );
    context.restore();
  }
}

function drawHidingZones() {
  for (const zone of hidingZones) {
    context.save();
    context.shadowColor = "rgba(102, 214, 163, 0.36)";
    context.shadowBlur = 11;
    context.fillStyle = "rgba(11, 28, 23, 0.98)";
    context.fillRect(zone.x, zone.y, zone.width, zone.height);
    context.shadowBlur = 0;
    context.strokeStyle = "#9ce0b6";
    context.lineWidth = 3;
    context.setLineDash([5, 4]);
    context.strokeRect(zone.x + 1, zone.y + 1, zone.width - 2, zone.height - 2);
    context.setLineDash([]);

    context.fillStyle = "#355746";
    context.fillRect(zone.x + 9, zone.y + 8, zone.width - 18, zone.height - 22);
    context.strokeStyle = "#a0d4b4";
    context.lineWidth = 2;
    context.strokeRect(zone.x + 9, zone.y + 8, zone.width - 18, zone.height - 22);
    context.strokeStyle = "rgba(196, 232, 207, 0.72)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(zone.x + 16, zone.y + 13);
    context.lineTo(zone.x + 16, zone.y + zone.height - 19);
    context.moveTo(zone.x + zone.width - 16, zone.y + 13);
    context.lineTo(zone.x + zone.width - 16, zone.y + zone.height - 19);
    context.stroke();

    context.fillStyle = "#e2ffea";
    context.font = "900 10px system-ui";
    context.textAlign = "center";
    context.fillText("E · HIDE", zone.x + zone.width / 2, zone.y + zone.height - 5);
    context.restore();
  }
}

function rayEndBeforeObstacles(guard, angle) {
  const visionRange = getGuardVisionRange();
  const rayEnd = {
    x: guard.x + Math.cos(angle) * visionRange,
    y: guard.y + Math.sin(angle) * visionRange,
  };
  let nearestIntersection = 1;

  for (const obstacle of obstacles) {
    const intersection = segmentRectangleIntersection(
      guard,
      rayEnd,
      obstacle,
    );
    if (intersection !== null && intersection < nearestIntersection) {
      nearestIntersection = intersection;
    }
  }

  return {
    x: guard.x + (rayEnd.x - guard.x) * nearestIntersection,
    y: guard.y + (rayEnd.y - guard.y) * nearestIntersection,
  };
}

function drawGuardVision() {
  const rayCount = 44;
  const halfAngle = guardConfig.visionAngle / 2;
  const quietMovement = state.playerIsMoving && !state.noiseIsLoud;

  for (const guard of guards) {
    const coneStart = guard.angle - halfAngle;
    const coneStep = guardConfig.visionAngle / rayCount;
    context.beginPath();
    context.moveTo(guard.x, guard.y);

    for (let index = 0; index <= rayCount; index += 1) {
      const rayAngle = coneStart + coneStep * index;
      const endpoint = rayEndBeforeObstacles(guard, rayAngle);
      context.lineTo(endpoint.x, endpoint.y);
    }

    context.closePath();
    context.fillStyle = guard.seesPlayer
      ? "rgba(229, 107, 115, 0.44)"
      : quietMovement
        ? "rgba(255, 156, 112, 0.3)"
        : "rgba(238, 190, 103, 0.3)";
    context.fill();
    context.strokeStyle = guard.seesPlayer
      ? "rgba(255, 151, 158, 0.94)"
      : quietMovement
        ? "rgba(255, 207, 165, 0.96)"
        : "rgba(255, 211, 135, 0.86)";
    context.lineWidth = 2;
    context.stroke();
  }
}

function drawGuardBodies() {
  for (const guard of guards) {
    context.save();
    const pulse = (Math.sin(runStats.elapsedSeconds * 3) + 1) / 2;
    const guardColor = guard.seesPlayer ? "#e56b73" : "#f0bf68";
    context.beginPath();
    context.arc(guard.x, guard.y, 21 + pulse * 2, 0, Math.PI * 2);
    context.fillStyle = guard.seesPlayer
      ? "rgba(229, 107, 115, 0.13)"
      : "rgba(240, 191, 104, 0.1)";
    context.fill();
    context.strokeStyle = guard.seesPlayer
      ? "rgba(255, 151, 158, 0.58)"
      : "rgba(255, 211, 135, 0.48)";
    context.lineWidth = 1.5;
    context.stroke();

    context.beginPath();
    context.arc(guard.x, guard.y, 15, 0, Math.PI * 2);
    context.shadowColor = guardColor;
    context.shadowBlur = 9;
    context.fillStyle = guardColor;
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = "#18202b";
    context.lineWidth = 4;
    context.stroke();
    context.strokeStyle = "#fff1c8";
    context.lineWidth = 1.5;
    context.stroke();

    context.beginPath();
    context.moveTo(
      guard.x + Math.cos(guard.angle) * 6,
      guard.y + Math.sin(guard.angle) * 6,
    );
    context.lineTo(
      guard.x + Math.cos(guard.angle) * 21,
      guard.y + Math.sin(guard.angle) * 21,
    );
    context.strokeStyle = "#18202b";
    context.lineWidth = 5;
    context.stroke();
    context.strokeStyle = "#fff1c8";
    context.lineWidth = 1.5;
    context.stroke();

    context.font = "900 9px system-ui";
    context.textAlign = "center";
    const labelWidth = context.measureText("GUARD").width + 8;
    context.fillStyle = "rgba(20, 23, 30, 0.88)";
    context.fillRect(guard.x - labelWidth / 2, guard.y - 35, labelWidth, 14);
    context.fillStyle = guard.seesPlayer ? "#ffc2c6" : "#ffe5b5";
    context.fillText("GUARD", guard.x, guard.y - 25);
    context.restore();
  }
}

function drawPlayer() {
  context.save();
  const noiseBlend = state.noiseVisualBlend;
  const haloRed = Math.round(213 + (102 - 213) * noiseBlend);
  const haloGreen = Math.round(170 + (214 - 170) * noiseBlend);
  const haloBlue = Math.round(114 + (163 - 114) * noiseBlend);
  context.beginPath();
  context.arc(player.x, player.y, player.radius + 7, 0, Math.PI * 2);
  context.fillStyle = player.hidden
    ? "rgba(102, 214, 163, 0.12)"
    : `rgba(${haloRed}, ${haloGreen}, ${haloBlue}, 0.18)`;
  context.fill();

  const movementFeedbackActive =
    state.mode === "playing" &&
    !state.paused &&
    state.playerIsMoving &&
    !player.hidden;
  if (movementFeedbackActive) {
    const pulse = (Math.sin(runStats.elapsedSeconds * 10) + 1) / 2;
    context.beginPath();
    context.arc(
      player.x,
      player.y,
      player.radius + 4 + pulse * 3,
      0,
      Math.PI * 2,
    );
    const movementColor = state.noiseIsLoud
      ? "rgba(102, 214, 163, 0.8)"
      : "rgba(229, 107, 115, 0.85)";
    context.shadowColor = movementColor;
    context.shadowBlur = 8;
    context.strokeStyle = state.noiseIsLoud
      ? `rgba(102, 214, 163, ${0.5 + pulse * 0.25})`
      : `rgba(229, 107, 115, ${0.6 + pulse * 0.25})`;
    context.lineWidth = state.noiseIsLoud ? 2 : 2.5;
    if (!state.noiseIsLoud) context.setLineDash([4, 3]);
    context.stroke();
    context.setLineDash([]);
    context.shadowBlur = 0;
  }

  context.beginPath();
  context.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  context.fillStyle = player.hidden
    ? "#354b43"
    : state.detection >= 70
      ? "#e56b73"
      : "#edf4f7";
  context.fill();
  context.strokeStyle = "#071017";
  context.lineWidth = 5;
  context.stroke();
  context.strokeStyle = player.hidden ? "#b9e8c8" : "#ffffff";
  context.lineWidth = 1.5;
  context.stroke();

  if (player.hidden) {
    context.fillStyle = "#b9e8c8";
    context.font = "800 10px system-ui";
    context.textAlign = "center";
    context.fillText("HIDDEN", player.x, player.y - player.radius - 12);
  }
  context.restore();
}

function drawLevelOneTip() {
  if (state.levelIndex !== 0 || state.mode !== "playing" || state.paused) {
    return;
  }

  const isLoud = state.noiseIsLoud;
  const message = isLoud
    ? "LEVEL 1 TIP · LOUD = MOVE"
    : "LEVEL 1 TIP · QUIET = STOP OR HIDE";
  const color = isLoud ? "#9ce0b6" : "#ffe4b9";
  context.save();
  context.font = "800 12px system-ui";
  context.textAlign = "left";
  const width = context.measureText(message).width + 20;
  context.fillStyle = isLoud
    ? "rgba(12, 35, 27, 0.94)"
    : "rgba(48, 34, 19, 0.94)";
  context.fillRect(12, 12, width, 28);
  context.strokeStyle = color;
  context.lineWidth = 1.5;
  context.strokeRect(12.75, 12.75, width - 1.5, 26.5);
  context.fillStyle = color;
  context.fillText(message, 22, 31);
  context.restore();
}

function draw() {
  drawGround();
  drawStartingPoint();
  drawExit();
  drawHidingZones();
  drawHazardRoutes();
  drawGuardVision();
  drawGuardPatrolRoutes();
  drawObstacles();
  drawHazards();
  drawGuardBodies();
  drawObjectives();
  drawObjectiveNotice();
  drawPlayer();
  drawLevelOneTip();
  updateHud();
  updateCoverUI();
}

function togglePause() {
  if (state.mode !== "playing") return;

  state.paused = !state.paused;
  playCue(state.paused ? "pause" : "resume");
  keys.clear();
  state.playerIsMoving = false;
  runStats.quietMovementActive = false;
  pauseScreen.classList.toggle("hidden", !state.paused);
  pauseButton.textContent = state.paused ? "Resume" : "Pause";
  pauseButton.setAttribute(
    "aria-label",
    state.paused ? "Resume game" : "Pause game",
  );
  pauseButton.setAttribute("aria-pressed", String(state.paused));
  state.lastTime = performance.now();
}

window.addEventListener("keydown", (event) => {
  if (!event.repeat) ensureAudioStarted();

  if (event.code === "KeyE") {
    if (!event.repeat) toggleHiding();
    return;
  }

  if (MOVEMENT_KEYS.has(event.code)) {
    event.preventDefault();
    if (
      !event.repeat &&
      state.mode === "playing" &&
      !state.paused &&
      !player.hidden
    ) {
      keys.add(event.code);
    }
    return;
  }

  if (
    (event.code === "KeyP" || event.code === "Escape") &&
    !event.repeat
  ) {
    togglePause();
  }
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

window.addEventListener("blur", () => {
  keys.clear();
  if (state.mode === "playing" && !state.paused) togglePause();
});

window.addEventListener("pagehide", closeAudio);

document.getElementById("playButton").addEventListener("click", () => {
  startNewRun();
  ensureAudioStarted();
});
playAgainButton.addEventListener("click", () => {
  replayFromEnd();
  ensureAudioStarted();
  playCue("restart");
});
continueButton.addEventListener("click", () => {
  continueToNextLevel();
  ensureAudioStarted();
});
document
  .getElementById("restartButton")
  .addEventListener("click", () => {
    startNewRun();
    ensureAudioStarted();
    playCue("restart");
  });
document
  .getElementById("resumeButton")
  .addEventListener("click", () => {
    ensureAudioStarted();
    togglePause();
  });
pauseButton.addEventListener("click", () => {
  ensureAudioStarted();
  togglePause();
});
audioButton.addEventListener("click", toggleAudioMute);

const requestFrame =
  typeof window.requestAnimationFrame === "function"
    ? window.requestAnimationFrame.bind(window)
    : function fallbackRequestFrame(callback) {
        return window.setTimeout(callback, 1000 / 60);
      };

function updateInSteps(deltaTime) {
  if (deltaTime <= 0) return;

  const stepCount = Math.ceil(deltaTime / MAX_SIMULATION_STEP);
  const stepDuration = deltaTime / stepCount;
  for (let index = 0; index < stepCount; index += 1) {
    update(stepDuration);
    if (state.mode !== "playing" || state.paused) break;
  }
}

function gameLoop(timestamp) {
  if (!state.lastTime) state.lastTime = timestamp;
  const deltaTime = Math.max(0, (timestamp - state.lastTime) / 1000);
  state.lastTime = timestamp;

  updateInSteps(deltaTime);
  draw();
  requestFrame(gameLoop);
}

loadLevel();
resetGuards();
updateAudioButton();
updateHud();
draw();
requestFrame(gameLoop);
