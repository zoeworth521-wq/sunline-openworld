// Keyboard & mouse input controller for driving, climbing, gliding, route strategy, camera orbit & map clicks.
import { clamp } from './random.js';
import { pushToast, toggleGliderMode, toggleRouteMode, toggleVehicleMode, triggerInteraction } from './world-state.js';

export function createInputController(canvas, getWorld, hud, audio, onRestart) {
  const input = { forward: false, backward: false, left: false, right: false, boost: false, jump: false };
  let dragging = false, lastX = 0, lastY = 0;
  const setKey = (code, down) => {
    if (code === 'KeyW' || code === 'ArrowUp') input.forward = down;
    if (code === 'KeyS' || code === 'ArrowDown') input.backward = down;
    if (code === 'KeyA' || code === 'ArrowLeft') input.left = down;
    if (code === 'KeyD' || code === 'ArrowRight') input.right = down;
    if (code === 'ShiftLeft' || code === 'ShiftRight') input.boost = down;
    if (code === 'Space') input.jump = down;
  };
  window.addEventListener('keydown', (e) => {
    audio.unlock(); const w = getWorld();
    if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    setKey(e.code, true);
    if (w.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) { w.phase = 'playing'; return; }
    if (e.code === 'KeyE') toggleVehicleMode(w);
    else if (e.code === 'KeyG') toggleGliderMode(w);
    else if (e.code === 'Tab' && w.phase === 'playing') toggleRouteMode(w);
    else if (e.code === 'KeyF') triggerInteraction(w);
    else if (e.code === 'KeyM' && w.phase === 'playing') w.mapOpen = !w.mapOpen;
    else if (e.code === 'Escape' && w.mapOpen) w.mapOpen = false;
    else if (e.code === 'KeyH' && w.phase === 'playing') { w.headlightsOn = !w.headlightsOn; pushToast(w, w.headlightsOn ? 'CRAWLER SEARCHLIGHTS: ON' : 'CRAWLER SEARCHLIGHTS: OFF', 1.8); }
    else if (e.code === 'KeyR' && w.phase !== 'title') onRestart();
  });
  window.addEventListener('keyup', (e) => setKey(e.code, false));
  window.addEventListener('blur', () => { Object.assign(input, { forward: false, backward: false, left: false, right: false, boost: false, jump: false }); dragging = false; });
  canvas.addEventListener('mousedown', (e) => { audio.unlock(); const w = getWorld(); if (w.mapOpen) { hud.handleMapClick(w, e.clientX, e.clientY); return; } dragging = true; lastX = e.clientX; lastY = e.clientY; });
  window.addEventListener('mousemove', (e) => { if (!dragging) return; const w = getWorld(); if (w.mapOpen || w.camera.override) return; w.camera.yaw += (e.clientX - lastX) * 0.0055; w.camera.pitch = clamp(w.camera.pitch + (e.clientY - lastY) * 0.0045, 0.06, 0.65); lastX = e.clientX; lastY = e.clientY; });
  window.addEventListener('mouseup', () => { dragging = false; });
  canvas.addEventListener('wheel', (e) => { const w = getWorld(); if (!w.mapOpen && !w.camera.override) w.camera.distance = clamp(w.camera.distance + e.deltaY * 0.01, 6.5, 28); }, { passive: true });
  return input;
}
