// Keyboard & mouse controller for driving, climbing, gliding, Sunline Shift [Q/Z], Day/Weather [T/Y], winch [V] & map clicks.
import { clamp } from './random.js';
import { cycleTimeOfDay, cycleWeather, pushToast, recoverCrawlerToRoad, shiftSunline, toggleGliderMode, toggleRouteMode, toggleVehicleMode, triggerInteraction } from './world-state.js';

export function createInputController(canvas, getWorld, hud, audio, onRestart) {
  const inp = { forward: false, backward: false, left: false, right: false, boost: false, jump: false };
  let dr = false, lx = 0, ly = 0;
  const setK = (c, d) => {
    if (c === 'KeyW' || c === 'ArrowUp') inp.forward = d;
    if (c === 'KeyS' || c === 'ArrowDown') inp.backward = d;
    if (c === 'KeyA' || c === 'ArrowLeft') inp.left = d;
    if (c === 'KeyD' || c === 'ArrowRight') inp.right = d;
    if (c === 'ShiftLeft' || c === 'ShiftRight') inp.boost = d;
    if (c === 'Space') inp.jump = d;
  };
  const on = (t, ev, fn, o) => t.addEventListener(ev, fn, o);
  on(window, 'keydown', (e) => {
    audio.unlock(); const w = getWorld(), c = e.code;
    if (c === 'Space' || c === 'Tab' || c.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    setK(c, true);
    if (w.phase === 'title' && (c === 'Enter' || c === 'Space')) { w.phase = 'playing'; return; }
    if (c === 'KeyE') toggleVehicleMode(w);
    else if (c === 'KeyG') toggleGliderMode(w);
    else if (c === 'Tab' && w.phase === 'playing') toggleRouteMode(w);
    else if (c === 'KeyQ' && w.phase === 'playing') shiftSunline(w, -1);
    else if (c === 'KeyZ' && w.phase === 'playing') shiftSunline(w, 1);
    else if (c === 'KeyT' && w.phase === 'playing') cycleTimeOfDay(w);
    else if (c === 'KeyY' && w.phase === 'playing') cycleWeather(w);
    else if (c === 'KeyV' && w.phase === 'playing') recoverCrawlerToRoad(w);
    else if (c === 'KeyF') triggerInteraction(w);
    else if (c === 'KeyM' && w.phase === 'playing') w.mapOpen = !w.mapOpen;
    else if (c === 'Escape' && w.mapOpen) w.mapOpen = false;
    else if (c === 'KeyH' && w.phase === 'playing') { w.headlightsOn = !w.headlightsOn; pushToast(w, w.headlightsOn ? 'CRAWLER SEARCHLIGHTS: ON' : 'CRAWLER SEARCHLIGHTS: OFF', 1.8); }
    else if (c === 'KeyR' && w.phase !== 'title') onRestart();
  });
  on(window, 'keyup', (e) => setK(e.code, false));
  on(window, 'blur', () => { Object.assign(inp, { forward: false, backward: false, left: false, right: false, boost: false, jump: false }); dr = false; });
  on(canvas, 'mousedown', (e) => { audio.unlock(); const w = getWorld(); if (w.mapOpen) { hud.handleMapClick(w, e.clientX, e.clientY); return; } dr = true; lx = e.clientX; ly = e.clientY; });
  on(window, 'mousemove', (e) => { if (!dr) return; const w = getWorld(); if (w.mapOpen || w.camera.override) return; w.camera.yaw += (e.clientX - lx) * 0.0055; w.camera.pitch = clamp(w.camera.pitch + (e.clientY - ly) * 0.0045, 0.06, 0.65); lx = e.clientX; ly = e.clientY; });
  on(window, 'mouseup', () => { dr = false; });
  on(canvas, 'wheel', (e) => { const w = getWorld(); if (!w.mapOpen && !w.camera.override) w.camera.distance = clamp(w.camera.distance + e.deltaY * 0.01, 6.5, 28); }, { passive: true });
  return inp;
}