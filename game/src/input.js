// Keyboard & mouse input controller for driving, climbing, camera horizon orbit, and interactive map rerouting.

import { clamp } from './random.js';
import { pushToast, toggleGliderMode, toggleVehicleMode, triggerInteraction } from './world-state.js';

export function createInputController(canvas, getWorld, hud, audio, onRestart) {
  const input = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    boost: false,
    jump: false,
  };

  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  const setKey = (code, down) => {
    if (code === 'KeyW' || code === 'ArrowUp') input.forward = down;
    if (code === 'KeyS' || code === 'ArrowDown') input.backward = down;
    if (code === 'KeyA' || code === 'ArrowLeft') input.left = down;
    if (code === 'KeyD' || code === 'ArrowRight') input.right = down;
    if (code === 'ShiftLeft' || code === 'ShiftRight') input.boost = down;
    if (code === 'Space') input.jump = down;
  };

  window.addEventListener('keydown', (e) => {
    audio.unlock();
    const world = getWorld();

    if (e.code === 'Space' || e.code.startsWith('Arrow')) {
      e.preventDefault();
    }

    if (e.repeat) return;
    setKey(e.code, true);

    if (world.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      world.phase = 'playing';
      return;
    }

    if (e.code === 'KeyE') {
      toggleVehicleMode(world);
    } else if (e.code === 'KeyG') {
      toggleGliderMode(world);
    } else if (e.code === 'KeyF') {
      triggerInteraction(world);
    } else if (e.code === 'KeyM' && world.phase === 'playing') {
      world.mapOpen = !world.mapOpen;
    } else if (e.code === 'Escape' && world.mapOpen) {
      world.mapOpen = false;
    } else if (e.code === 'KeyH' && world.phase === 'playing') {
      world.headlightsOn = !world.headlightsOn;
      pushToast(world, world.headlightsOn ? 'CRAWLER SEARCHLIGHTS: ON' : 'CRAWLER SEARCHLIGHTS: OFF', 1.8);
    } else if (e.code === 'KeyR' && world.phase !== 'title') {
      onRestart();
    }
  });

  window.addEventListener('keyup', (e) => {
    setKey(e.code, false);
  });

  window.addEventListener('blur', () => {
    input.forward = false;
    input.backward = false;
    input.left = false;
    input.right = false;
    input.boost = false;
    input.jump = false;
    dragging = false;
  });

  canvas.addEventListener('mousedown', (e) => {
    audio.unlock();
    const world = getWorld();
    if (world.mapOpen) {
      hud.handleMapClick(world, e.clientX, e.clientY);
      return;
    }
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const world = getWorld();
    if (world.mapOpen || world.camera.override) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    world.camera.yaw += dx * 0.0055;
    world.camera.pitch = clamp(world.camera.pitch + dy * 0.0045, 0.06, 0.65);
  });

  window.addEventListener('mouseup', () => {
    dragging = false;
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      const world = getWorld();
      if (world.mapOpen || world.camera.override) return;
      world.camera.distance = clamp(world.camera.distance + e.deltaY * 0.01, 6.5, 28);
    },
    { passive: true },
  );

  return input;
}
