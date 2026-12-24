// Entrypoint & main loop for SUNLINE: connects WebGL2 renderer, topographic HUD/map, Web Audio synth, and simulation.

import { SunlineAudio } from './audio-synth.js';
import { SunlineHud } from './hud-map.js';
import { createInputController } from './input.js';
import { SunlineRenderer } from './renderer-gl.js';
import { applyShotPreset } from './shots.js';
import { createWorldState, stepWorld } from './world-state.js';

const glCanvas = document.getElementById('gl-canvas');
const hudCanvas = document.getElementById('hud-canvas');
const titleOverlay = document.getElementById('title-overlay');
const endOverlay = document.getElementById('end-overlay');
const endKicker = document.getElementById('end-kicker');
const endTitle = document.getElementById('end-title');
const endStats = document.getElementById('end-stats');
const btnLaunch = document.getElementById('btn-launch');
const btnRestart = document.getElementById('btn-restart');

const params = new URLSearchParams(window.location.search);
const initialSeed = Number(params.get('seed')) || 1;
const shotName = params.get('shot');

let world = createWorldState(initialSeed);
const renderer = new SunlineRenderer(glCanvas);
const hud = new SunlineHud(hudCanvas);
const audio = new SunlineAudio();

function syncCanvasSize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(640, Math.round(window.innerWidth * dpr));
  const height = Math.max(360, Math.round(window.innerHeight * dpr));
  if (glCanvas.width !== width || glCanvas.height !== height) {
    glCanvas.width = width;
    glCanvas.height = height;
    hudCanvas.width = width;
    hudCanvas.height = height;
  }
}

function syncOverlays() {
  titleOverlay.classList.toggle('visible', world.phase === 'title');
  const showEnd = world.phase === 'victory' || world.phase === 'frozen';
  endOverlay.classList.toggle('visible', showEnd);

  if (showEnd) {
    if (world.phase === 'victory') {
      endKicker.textContent = 'SUNLINE RESTORED';
      endTitle.textContent = 'ALL 5 SOLAR BEACONS LIT';
    } else {
      endKicker.textContent = 'POLAR NIGHT FALLEN';
      endTitle.textContent = 'THERMAL CORE DEPLETED';
    }
    const mins = Math.floor(world.elapsed / 60);
    const secs = String(Math.floor(world.elapsed % 60)).padStart(2, '0');
    endStats.textContent = `${mins}:${secs} · ${Math.round(world.distanceTraveled)}m · CAIRNS ${world.cairnsSynced}/5 · LIT ${world.beaconsLit}/5`;
  }
}

function restartExpedition() {
  world = createWorldState(initialSeed);
  world.phase = 'playing';
  syncOverlays();
}

const input = createInputController(hudCanvas, () => world, hud, audio, restartExpedition);

btnLaunch.addEventListener('click', () => {
  audio.unlock();
  world.phase = 'playing';
  syncOverlays();
});

btnRestart.addEventListener('click', () => {
  audio.unlock();
  restartExpedition();
});

window.addEventListener('resize', syncCanvasSize);
syncCanvasSize();

if (shotName) {
  applyShotPreset(world, shotName);
  syncOverlays();
}

// Expose read-only inspection helper for local browser playtest automation.
window.__sunline = {
  getState: () => world,
  applyShot: (name) => {
    applyShotPreset(world, name);
    syncOverlays();
    renderer.render(world);
    hud.render(world);
  },
};

let lastStamp = performance.now();

function frame(now) {
  const dt = (now - lastStamp) / 1000;
  lastStamp = now;

  syncCanvasSize();
  if (!shotName) {
    stepWorld(world, input, dt);
  }
  syncOverlays();
  audio.update(world);
  renderer.render(world);
  hud.render(world);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
