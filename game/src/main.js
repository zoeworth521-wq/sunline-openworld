// Entrypoint & main loop for SUNLINE v4: WebGL2 HDR renderer, topographic HUD/atlas, Web Audio synth, and simulation.
import { SunlineAudio } from './audio-synth.js';
import { SunlineHud } from './hud-map.js';
import { createInputController } from './input.js';
import { SunlineRenderer } from './renderer-gl.js';
import { applyShotPreset } from './shots.js';
import { createWorldState, stepWorld } from './world-state.js';

const $ = (id) => document.getElementById(id), glC = $('gl-canvas'), hdC = $('hud-canvas'), tOv = $('title-overlay'), eOv = $('end-overlay');
const ps = new URLSearchParams(window.location.search), seed = Number(ps.get('seed')) || 1, shot = ps.get('shot');
let world = createWorldState(seed);
const renderer = new SunlineRenderer(glC), hud = new SunlineHud(hdC), audio = new SunlineAudio();

function syncSize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(640, Math.round(window.innerWidth * dpr)), h = Math.max(360, Math.round(window.innerHeight * dpr));
  if (glC.width !== w || glC.height !== h) { glC.width = hdC.width = w; glC.height = hdC.height = h; }
}
function syncUI() {
  tOv.classList.toggle('visible', world.phase === 'title');
  const end = world.phase === 'victory' || world.phase === 'frozen'; eOv.classList.toggle('visible', end);
  if (end) {
    $('end-kicker').textContent = world.phase === 'victory' ? 'SUNLINE RESTORED' : 'POLAR NIGHT FALLEN';
    $('end-title').textContent = world.phase === 'victory' ? 'ALL 5 SOLAR BEACONS LIT' : 'THERMAL CORE DEPLETED';
    $('end-stats').textContent = `${Math.floor(world.elapsed / 60)}:${String(Math.floor(world.elapsed % 60)).padStart(2, '0')} · ${Math.round(world.distanceTraveled)}m · CAIRNS ${world.cairnsSynced}/5 · LIT ${world.beaconsLit}/5`;
  }
}
const restart = () => { world = createWorldState(seed); world.phase = 'playing'; syncUI(); };
const inp = createInputController(hdC, () => world, hud, audio, restart);
$('btn-launch').addEventListener('click', () => { audio.unlock(); world.phase = 'playing'; syncUI(); });
$('btn-restart').addEventListener('click', () => { audio.unlock(); restart(); });
window.addEventListener('resize', syncSize); syncSize();
if (shot) { applyShotPreset(world, shot); syncUI(); }

window.__sunline = { getState: () => world, applyShot: (n) => { applyShotPreset(world, n); syncUI(); renderer.render(world); hud.render(world); } };
let last = performance.now();
(function frame(now) {
  const dt = (now - last) / 1000; last = now; syncSize();
  if (!shot) stepWorld(world, inp, dt);
  syncUI(); audio.update(world); renderer.render(world); hud.render(world); requestAnimationFrame(frame);
}(last));