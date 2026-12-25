// Deterministic showcase shots for SUNLINE v5 (Freeze-Thaw ice/water split, Keepers, Ice Relics, tracks & footprints).
import { surfaceHeight } from './terrain.js';
import { rebuildActiveRoute, stampTrailMark } from './world-state.js';

const ov = (w, c) => { w.camera.override = c; Object.assign(w.camera, c); };

export function applyShotPreset(w, s) {
  if (!s) return false;
  w.trails.length = 0; w.dialogue = null;
  if (s === 'cover') {
    Object.assign(w, { phase: 'playing', elapsed: 14.5, mode: 'vehicle', routeMode: 'fast', mapOpen: false, headlightsOn: true, thermal: 88, solar: 92, outpostsFound: 2, cairnsSynced: 1, ventsFound: 1, relicsFound: 1, questsDone: 1, auroraSurge: 0.42, beaconsLit: 1, activeTargetLandmark: 1, sunlinePos: -66, targetSunline: -66 });
    Object.assign(w.env, { timeVal: 0.46, targetTime: 0.46, weatherVal: 0.14, targetWeather: 0.14, autoCycle: false });
    w.cairns[0].synced = w.outposts[0].completed = w.outposts[0].spoken = w.outposts[1].discovered = w.relics[3].collected = true;
    Object.assign(w.landmarks[0], { lit: true, igniteProgress: 1, discovered: true });
    Object.assign(w.wildlife.airships[0], { x: -42, y: 54, z: 2, yaw: -0.58 }); Object.assign(w.wildlife.convoy, { x: -48, y: surfaceHeight(-48, 32, -66), z: 32, yaw: -0.5 });
    const cx = -150, cz = 87.6, cy = surfaceHeight(cx, cz, -66), yw = -0.5, fx = Math.cos(yw), fz = Math.sin(yw), rx = -fz, rz = fx;
    Object.assign(w.crawler, { x: cx, y: cy, z: cz, yaw: yw, pitch: 0, roll: 0, speed: 34, boosting: true, dishAngle: 1.1 });
    Object.assign(w.explorer, { x: cx, y: cy + 1.2, z: cz, yaw: yw });
    for (let k = 1; k <= 16; k++) { const bx = cx - fx * k * 1.4, bz = cz - fz * k * 1.4; stampTrailMark(w, bx - rx * 1.62, bz - rz * 1.62, yw, 0); stampTrailMark(w, bx + rx * 1.62, bz + rz * 1.62, yw, 0); }
    w.camera.yaw = -0.46; ov(w, { x: cx - 22, y: cy + 11.4, z: cz + 16.5, lookX: -82, lookY: 23.5, lookZ: 47 }); rebuildActiveRoute(w); return true;
  }
  if (s === 'observatory') {
    Object.assign(w, { phase: 'playing', elapsed: 42, mode: 'foot', routeMode: 'fast', mapOpen: false, headlightsOn: true, thermal: 74, solar: 82, outpostsFound: 3, cairnsSynced: 2, ventsFound: 2, relicsFound: 2, questsDone: 2, auroraSurge: 0.62, beaconsLit: 2, activeTargetLandmark: 2, interactHint: 'IGNITING FROZEN OBSERVATORY — 78%', sunlinePos: -200, targetSunline: -200 });
    Object.assign(w.env, { timeVal: 0.94, targetTime: 0.94, weatherVal: 0.48, targetWeather: 0.48, autoCycle: false });
    w.cairns[0].synced = w.cairns[1].synced = w.outposts[1].discovered = w.outposts[2].discovered = w.outposts[0].completed = w.outposts[1].completed = true;
    w.landmarks[0].lit = w.landmarks[1].lit = w.landmarks[0].discovered = w.landmarks[1].discovered = w.landmarks[2].discovered = true;
    w.landmarks[2].igniting = true; w.landmarks[2].igniteProgress = 0.78;
    w.dialogue = { speaker: 'KEEPER TOVA', role: 'ASTRONOMER · SUMMIT BASECAMP', text: 'Climb the Observatory stairs & relight the Dome — ice roads are frozen east!', timer: 5 };
    Object.assign(w.wildlife.airships[1], { x: 132, y: 74, z: -176, yaw: 0.4 });
    const px = 69, pz = -106, py = surfaceHeight(px, pz, -200), lm = w.landmarks[2], ex = lm.beaconX - 3, ez = lm.beaconZ + 4;
    Object.assign(w.crawler, { x: px, y: py, z: pz, yaw: -1.15, pitch: 0.04, roll: 0, speed: 0 });
    Object.assign(w.explorer, { x: ex, y: surfaceHeight(lm.beaconX, lm.beaconZ, -200) + 0.85, z: ez, yaw: -0.55, speed: 0, bank: 0, cranking: true });
    for (let k = 1; k <= 18; k++) { const t = k / 19, sd = k % 2 ? -0.42 : 0.42; stampTrailMark(w, 69 + (ex - 69) * t + sd, -108 + (ez + 108) * t + sd * 0.5, -1.25, 1); }
    for (let k = 1; k <= 10; k++) { stampTrailMark(w, px - k * 0.6, pz + k * 1.25 - 1.5, -1.15, 0); stampTrailMark(w, px - k * 0.6 + 2.8, pz + k * 1.25 + 0.5, -1.15, 0); }
    w.camera.yaw = -0.68; ov(w, { x: 43, y: 45.6, z: -86, lookX: 78, lookY: 51.4, lookZ: -136 }); rebuildActiveRoute(w); return true;
  }
  if (s === 'map') {
    Object.assign(w, { phase: 'playing', elapsed: 68, mode: 'vehicle', routeMode: 'thermal', mapOpen: true, headlightsOn: true, thermal: 82, solar: 86, outpostsFound: 3, cairnsSynced: 3, ventsFound: 3, relicsFound: 2, questsDone: 3, auroraSurge: 0.35, beaconsLit: 3, activeTargetLandmark: 3, sunlinePos: 10, targetSunline: 10 });
    Object.assign(w.env, { timeVal: 0.14, targetTime: 0.14, weatherVal: 0.1, targetWeather: 0.1, autoCycle: false });
    for (let i = 0; i < 3; i++) w.cairns[i].synced = w.landmarks[i].lit = true;
    w.outposts[1].discovered = w.outposts[2].discovered = true;
    const cx = 56, cz = -16, cy = surfaceHeight(cx, cz, 10);
    Object.assign(w.crawler, { x: cx, y: cy, z: cz, yaw: 1.25, speed: 18 }); Object.assign(w.explorer, { x: cx, y: cy + 1.2, z: cz });
    w.camera.yaw = 1.1; ov(w, { x: cx - 18, y: cy + 14, z: cz - 14, lookX: 115, lookY: 20, lookZ: 120 }); rebuildActiveRoute(w); return true;
  }
  if (s === 'victory') {
    Object.assign(w, { phase: 'victory', elapsed: 116.4, mode: 'glider', routeMode: 'fast', mapOpen: false, headlightsOn: true, thermal: 100, solar: 100, outpostsFound: 4, cairnsSynced: 4, ventsFound: 4, relicsFound: 3, questsDone: 4, distanceTraveled: 2140, auroraSurge: 1, beaconsLit: 5, activeTargetLandmark: 4, sunlinePos: -240, targetSunline: -240 });
    Object.assign(w.env, { timeVal: 0.96, targetTime: 0.96, weatherVal: 0.35, targetWeather: 0.35, autoCycle: false });
    for (const lm of w.landmarks) { lm.lit = lm.discovered = true; lm.igniteProgress = 1; }
    for (const op of w.outposts) op.discovered = op.spoken = op.completed = true;
    Object.assign(w.wildlife.airships[2], { x: 326, y: 80, z: -96, yaw: -0.4 });
    const cx = 286, cz = 4, cy = surfaceHeight(cx, cz, -240);
    Object.assign(w.crawler, { x: cx, y: cy, z: cz, yaw: -0.42, pitch: 0.04, speed: 0 });
    Object.assign(w.explorer, { x: 273, y: 56.8, z: 13, yaw: -0.56, pitch: 0.08, bank: -0.26, speed: 30, grounded: false, cranking: false });
    w.camera.yaw = -0.56; ov(w, { x: 240, y: 61, z: 36, lookX: 332, lookY: 61.5, lookZ: -24 }); rebuildActiveRoute(w); return true;
  }
  return false;
}