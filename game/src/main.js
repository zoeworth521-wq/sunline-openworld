// Entrypoint & main loop for SUNLINE: connects WebGL2 renderer, topographic HUD/map, Web Audio synth, and simulation.
import { SunlineAudio } from './audio-synth.js';
import { SunlineHud } from './hud-map.js';
import { createInputController } from './input.js';
import { SunlineRenderer } from './renderer-gl.js';
import { applyShotPreset } from './shots.js';
import { createWorldState, stepWorld } from './world-state.js';

const $ = (id) => document.getElementById(id);
const glCanvas = $('gl-canvas'), hudCanvas = $('hud-canvas'), titleOverlay = $('title-overlay'), endOverlay = $('end-overlay');
const endKicker = $('end-kicker'), endTitle = $('end-title'), endStats = $('end-stats');
const params = new URLSearchParams(window.location.search), initialSeed = Number(params.get('seed')) || 1, shotName = params.get('shot');

let world = createWorldState(initialSeed);
const renderer = new SunlineRenderer(glCanvas), hud = new SunlineHud(hudCanvas), audio = new SunlineAudio();

function syncCanvasSize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(640, Math.round(window.innerWidth * dpr)), h = Math.max(360, Math.round(window.innerHeight * dpr));
  if (glCanvas.width !== w || glCanvas.height !== h) { glCanvas.width = hudCanvas.width = w; glCanvas.height = hudCanvas.height = h; }
}
function syncOverlays() {
  titleOverlay.classList.toggle('visible', world.phase === 'title');
  const showEnd = world.phase === 'victory' || world.phase === 'frozen';
  endOverlay.classList.toggle('visible', showEnd);
  if (showEnd) {
    endKicker.textContent = world.phase === 'victory' ? 'SUNLINE RESTORED' : 'POLAR NIGHT FALLEN';
    endTitle.textContent = world.phase === 'victory' ? 'ALL 5 SOLAR BEACONS LIT' : 'THERMAL CORE DEPLETED';
    const m = Math.floor(world.elapsed / 60), s = String(Math.floor(world.elapsed % 60)).padStart(2, '0');
    endStats.textContent = `${m}:${s} · ${Math.round(world.distanceTraveled)}m · CAIRNS ${world.cairnsSynced}/5 · LIT ${world.beaconsLit}/5`;
  }
}
function restartExpedition() { world = createWorldState(initialSeed); world.phase = 'playing'; syncOverlays(); }

const input = createInputController(hudCanvas, () => world, hud, audio, restartExpedition);
$('btn-launch').addEventListener('click', () => { audio.unlock(); world.phase = 'playing'; syncOverlays(); });
$('btn-restart').addEventListener('click', () => { audio.unlock(); restartExpedition(); });
window.addEventListener('resize', syncCanvasSize);
syncCanvasSize();
if (shotName) { applyShotPreset(world, shotName); syncOverlays(); }

window.__sunline = {
  getState: () => world,
  applyShot: (name) => { applyShotPreset(world, name); syncOverlays(); renderer.render(world); hud.render(world); },
};

let lastStamp = performance.now();
function frame(now) {
  const dt = (now - lastStamp) / 1000; lastStamp = now;
  syncCanvasSize();
  if (!shotName) stepWorld(world, input, dt);
  syncOverlays(); audio.update(world); renderer.render(world); hud.render(world);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
