// Core open-world game state: sweeping terminator math, brass crawler & on-foot explorer physics, route planning, and mission progression.

import {
  EXPLORER_CONFIG,
  MAIN_EXPEDITION_ORDER,
  SEA_LEVEL,
  SUNLINE_DIR,
  TERMINATOR_CONFIG,
  VEHICLE_CONFIG,
  WORLD_RADIUS,
} from './config.js';
import { createGeothermalVents, createLandmarks, createSignalCairns, findNearestInteractable } from './landmarks.js';
import { clamp, lerp } from './random.js';
import { isInsideWorldBounds, planRoutePoints, surfaceHeight, surfaceNormal } from './terrain.js';

export function terminatorDistance(x, z, sunlinePos) {
  return x * SUNLINE_DIR.x + z * SUNLINE_DIR.z - sunlinePos;
}

export function daylightFactorAt(x, z, sunlinePos) {
  const d = terminatorDistance(x, z, sunlinePos);
  const hw = TERMINATOR_CONFIG.twilightHalfWidth;
  const t = clamp((d + hw) / (2 * hw), 0, 1);
  return 1 - t * t * (3 - 2 * t);
}

export function createWorldState(seed = 1) {
  const landmarks = createLandmarks();
  const vents = createGeothermalVents();
  const cairns = createSignalCairns();

  const startX = -268;
  const startZ = 150;
  const startY = surfaceHeight(startX, startZ);

  const world = {
    seed,
    phase: 'title', // 'title' | 'playing' | 'victory' | 'frozen'
    elapsed: 0,
    sunlinePos: TERMINATOR_CONFIG.initialPos,
    mode: 'vehicle', // 'vehicle' | 'foot'
    mapOpen: false,
    headlightsOn: true,
    activeTargetLandmark: 0,
    customWaypoint: null,
    plannedRoute: [],
    routeDistance: 0,
    thermal: 94,
    solar: 96,
    beaconsLit: 0,
    cairnsSynced: 0,
    ventsFound: 0,
    distanceTraveled: 0,
    auroraSurge: 0,
    beaconFlash: 0,
    toastText: '',
    toastTimer: 0,
    interactHint: null,
    audioEvents: [],

    crawler: {
      x: startX,
      y: startY,
      z: startZ,
      yaw: -0.48,
      pitch: 0,
      roll: 0,
      speed: 0,
      vx: 0,
      vz: 0,
      steer: 0,
      treadPhase: 0,
      boosting: false,
      dishAngle: 0,
    },

    explorer: {
      x: startX - 3.2,
      y: startY,
      z: startZ + 1.8,
      yaw: -0.48,
      vy: 0,
      speed: 0,
      stridePhase: 0,
      grounded: true,
      cranking: false,
    },

    camera: {
      yaw: -0.48,
      pitch: 0.24,
      distance: 15.5,
      x: startX - 14,
      y: startY + 7,
      z: startZ + 8,
      lookX: startX + 8,
      lookY: startY + 2.5,
      lookZ: startZ - 4,
      override: null,
    },

    landmarks,
    vents,
    cairns,
    tracks: [],
  };

  rebuildActiveRoute(world);
  return world;
}

export function pushToast(world, text, duration = 3.2) {
  world.toastText = text;
  world.toastTimer = duration;
}

export function getActivePosition(world) {
  return world.mode === 'vehicle' ? world.crawler : world.explorer;
}

export function selectNextUnlitLandmark(world) {
  for (const idx of MAIN_EXPEDITION_ORDER) {
    if (!world.landmarks[idx].lit) {
      world.activeTargetLandmark = idx;
      world.customWaypoint = null;
      rebuildActiveRoute(world);
      return idx;
    }
  }
  return world.activeTargetLandmark;
}

export function setTargetLandmark(world, index) {
  if (index < 0 || index >= world.landmarks.length) return;
  world.activeTargetLandmark = index;
  world.customWaypoint = null;
  rebuildActiveRoute(world);
  pushToast(world, `ROUTE LOCKED: ${world.landmarks[index].name}`);
}

export function setCustomWaypoint(world, x, z) {
  world.customWaypoint = {
    x: clamp(x, -WORLD_RADIUS + 25, WORLD_RADIUS - 25),
    z: clamp(z, -WORLD_RADIUS + 25, WORLD_RADIUS - 25),
  };
  rebuildActiveRoute(world);
  pushToast(world, 'CUSTOM EXPEDITION PIN SET');
}

export function rebuildActiveRoute(world) {
  const actor = getActivePosition(world);
  const target = world.customWaypoint ?? world.landmarks[world.activeTargetLandmark];
  const tx = target.beaconX ?? target.x;
  const tz = target.beaconZ ?? target.z;
  const pts = planRoutePoints(actor.x, actor.z, tx, tz);
  world.plannedRoute = pts;
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
  }
  world.routeDistance = total;
}

export function toggleVehicleMode(world) {
  if (world.phase !== 'playing') return false;
  if (world.mode === 'vehicle') {
    const c = world.crawler;
    // Dismount safely on the left side of the crawler cab.
    const sideAngle = c.yaw - Math.PI * 0.5;
    const ex = c.x + Math.cos(sideAngle) * 3.8;
    const ez = c.z + Math.sin(sideAngle) * 3.8;
    world.explorer.x = ex;
    world.explorer.z = ez;
    world.explorer.y = surfaceHeight(ex, ez);
    world.explorer.yaw = c.yaw;
    world.explorer.vy = 0;
    world.explorer.grounded = true;
    world.explorer.cranking = false;
    c.speed *= 0.25;
    c.boosting = false;
    world.mode = 'foot';
    world.audioEvents.push('dismount');
    pushToast(world, 'ON FOOT — CLIMB PLATFORMS & PRESS [F] AT BEACONS');
    rebuildActiveRoute(world);
    return true;
  }

  const distToCrawler = Math.hypot(world.explorer.x - world.crawler.x, world.explorer.z - world.crawler.z);
  if (distToCrawler <= VEHICLE_CONFIG.boardRadius) {
    world.mode = 'vehicle';
    world.explorer.cranking = false;
    world.audioEvents.push('mount');
    pushToast(world, 'BRASS CRAWLER ENGAGED — THERMAL CABIN SEALED');
    rebuildActiveRoute(world);
    return true;
  }

  pushToast(world, `MOVE WITHIN ${VEHICLE_CONFIG.boardRadius}m OF CRAWLER TO BOARD (${Math.round(distToCrawler)}m)`);
  return false;
}

export function triggerInteraction(world) {
  if (world.phase !== 'playing') return false;
  const actor = getActivePosition(world);
  const near = findNearestInteractable(world, actor.x, actor.y, actor.z, EXPLORER_CONFIG.interactRadius);
  if (!near) return false;

  if (near.type === 'beacon') {
    const lm = near.item;
    if (lm.climbRequired && world.mode === 'vehicle') {
      pushToast(world, `PARK & PRESS [E] TO CLIMB ${lm.name} ON FOOT`);
      return false;
    }
    if (!lm.igniting && !lm.lit) {
      lm.igniting = true;
      if (world.mode === 'foot') world.explorer.cranking = true;
      world.audioEvents.push('beacon-start');
      pushToast(world, `IGNITING ${lm.name} SOLAR BEACON...`);
      return true;
    }
  } else if (near.type === 'cairn') {
    syncSignalCairn(world, near.item);
    return true;
  }
  return false;
}

export function syncSignalCairn(world, cairn) {
  if (cairn.synced) return;
  cairn.synced = true;
  world.cairnsSynced += 1;
  world.thermal = clamp(world.thermal + 22, 0, 100);
  world.solar = clamp(world.solar + 25, 0, 100);
  world.sunlinePos = clamp(world.sunlinePos + TERMINATOR_CONFIG.cairnPushback, TERMINATOR_CONFIG.minPos, TERMINATOR_CONFIG.maxPos);
  world.audioEvents.push('cairn');
  pushToast(world, `CAIRN SYNCED: ${cairn.name} (+DAYLIGHT EDGE)`);
}

export function completeBeaconIgnition(world, lm) {
  if (lm.lit) return;
  lm.lit = true;
  lm.igniting = false;
  lm.igniteProgress = 1;
  lm.discovered = true;
  world.beaconsLit += 1;
  world.explorer.cranking = false;
  world.thermal = clamp(world.thermal + 45, 0, 100);
  world.solar = clamp(world.solar + 50, 0, 100);
  world.beaconFlash = 1.0;
  world.sunlinePos = clamp(
    world.sunlinePos + TERMINATOR_CONFIG.beaconPushback,
    TERMINATOR_CONFIG.minPos,
    TERMINATOR_CONFIG.maxPos,
  );

  if (world.beaconsLit >= world.landmarks.length) {
    world.phase = 'victory';
    world.auroraSurge = 1.0;
    world.audioEvents.push('victory');
    pushToast(world, 'ALL 5 SOLAR BEACONS LIT — SUNLINE RESTORED!', 6.0);
  } else {
    world.audioEvents.push('beacon-lit');
    pushToast(world, `${lm.name} LIT (${world.beaconsLit}/5) — SUNLINE PUSHED EAST`, 4.0);
    selectNextUnlitLandmark(world);
  }
}

function updateCrawler(world, input, dt) {
  const c = world.crawler;
  const throttle = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const wantsBoost = Boolean(input.boost && throttle > 0 && world.solar > 3);
  c.boosting = wantsBoost;

  const topSpeed = wantsBoost ? VEHICLE_CONFIG.boostSpeed : VEHICLE_CONFIG.maxSpeed;
  const accel = wantsBoost ? VEHICLE_CONFIG.boostAccel : VEHICLE_CONFIG.accel;

  if (throttle > 0) {
    c.speed += accel * dt;
  } else if (throttle < 0) {
    c.speed -= (c.speed > 0 ? VEHICLE_CONFIG.brakeDecel : accel * 0.65) * dt;
  } else {
    c.speed -= c.speed * VEHICLE_CONFIG.drag * dt;
    if (Math.abs(c.speed) < 0.15) c.speed = 0;
  }
  c.speed = clamp(c.speed, -VEHICLE_CONFIG.reverseSpeed, topSpeed);

  if (wantsBoost) {
    world.solar = clamp(world.solar - VEHICLE_CONFIG.boostSolarDrain * dt, 0, 100);
  }

  c.steer = lerp(c.steer, steerInput, clamp(dt * 8, 0, 1));
  const turnAuthority = 0.45 + 0.55 * clamp(Math.abs(c.speed) / 10, 0, 1);
  const revSign = c.speed < -0.5 ? -1 : 1;
  c.yaw += c.steer * VEHICLE_CONFIG.turnRate * turnAuthority * revSign * dt;

  const fx = Math.cos(c.yaw);
  const fz = Math.sin(c.yaw);
  const nextX = c.x + fx * c.speed * dt;
  const nextZ = c.z + fz * c.speed * dt;

  if (isInsideWorldBounds(nextX, nextZ)) {
    const nextY = surfaceHeight(nextX, nextZ);
    const stepDist = Math.max(0.01, Math.hypot(nextX - c.x, nextZ - c.z));
    const slope = (nextY - c.y) / stepDist;
    const isSea = nextY <= SEA_LEVEL + 0.12 && nextX > 362;
    if (slope <= VEHICLE_CONFIG.maxSlope && !isSea) {
      world.distanceTraveled += stepDist;
      c.x = nextX;
      c.z = nextZ;
      c.y = nextY;
    } else {
      // Gentle slope pushback preserves weighty feel without snagging.
      c.speed *= 0.4;
    }
  } else {
    c.speed *= 0.25;
  }

  // Align crawler chassis pitch and roll to terrain normal.
  const n = surfaceNormal(c.x, c.z);
  const forwardSlope = -(n.x * fx + n.z * fz);
  const rightSlope = n.x * -fz + n.z * fx;
  c.pitch = lerp(c.pitch, clamp(forwardSlope * 0.9, -0.42, 0.42), clamp(dt * 7, 0, 1));
  c.roll = lerp(c.roll, clamp(rightSlope * 0.9, -0.36, 0.36), clamp(dt * 7, 0, 1));
  c.treadPhase += c.speed * dt * 0.85;
  c.dishAngle += dt * (1.2 + Math.abs(c.speed) * 0.04);
  c.vx = fx * c.speed;
  c.vz = fz * c.speed;

  // Keep explorer tucked inside cabin when driving.
  world.explorer.x = c.x;
  world.explorer.y = c.y + 1.2;
  world.explorer.z = c.z;
  world.explorer.yaw = c.yaw;

  // Leave snow tread marks periodically.
  if (Math.abs(c.speed) > 2.5) {
    const last = world.tracks[world.tracks.length - 1];
    if (!last || Math.hypot(last.x - c.x, last.z - c.z) > 4.5) {
      world.tracks.push({ x: c.x, y: c.y + 0.08, z: c.z, yaw: c.yaw });
      if (world.tracks.length > 90) world.tracks.shift();
    }
  }
}

function updateExplorer(world, input, dt) {
  const e = world.explorer;
  const moveF = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const moveR = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  const camYaw = world.camera.yaw;
  const fwdX = Math.cos(camYaw);
  const fwdZ = Math.sin(camYaw);
  const rightX = -fwdZ;
  const rightZ = fwdX;

  let dirX = fwdX * moveF + rightX * moveR;
  let dirZ = fwdZ * moveF + rightZ * moveR;
  const mag = Math.hypot(dirX, dirZ);

  const maxSpd = input.boost ? EXPLORER_CONFIG.sprintSpeed : EXPLORER_CONFIG.walkSpeed;
  if (mag > 0.01) {
    dirX /= mag;
    dirZ /= mag;
    const targetYaw = Math.atan2(dirZ, dirX);
    let diff = targetYaw - e.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    e.yaw += diff * clamp(dt * 12, 0, 1);
    e.speed = lerp(e.speed, maxSpd, clamp(dt * 10, 0, 1));
    e.cranking = false;
  } else {
    e.speed = lerp(e.speed, 0, clamp(dt * 12, 0, 1));
  }

  const nextX = e.x + Math.cos(e.yaw) * e.speed * dt;
  const nextZ = e.z + Math.sin(e.yaw) * e.speed * dt;
  if (isInsideWorldBounds(nextX, nextZ)) {
    const nextGround = surfaceHeight(nextX, nextZ);
    const stepDist = Math.max(0.01, Math.hypot(nextX - e.x, nextZ - e.z));
    const slope = (nextGround - e.y) / stepDist;
    if (slope <= EXPLORER_CONFIG.maxSlope) {
      world.distanceTraveled += stepDist;
      e.x = nextX;
      e.z = nextZ;
    }
  }

  if (input.jump && e.grounded) {
    e.vy = EXPLORER_CONFIG.jumpSpeed;
    e.grounded = false;
  }

  e.vy -= EXPLORER_CONFIG.gravity * dt;
  e.y += e.vy * dt;
  const groundY = surfaceHeight(e.x, e.z);
  if (e.y <= groundY) {
    e.y = groundY;
    e.vy = 0;
    e.grounded = true;
  }

  if (e.grounded && e.speed > 1.2) {
    const prevCycle = Math.floor(e.stridePhase / Math.PI);
    e.stridePhase += e.speed * dt * 0.92;
    if (Math.floor(e.stridePhase / Math.PI) !== prevCycle) {
      world.audioEvents.push('footstep');
    }
  }
}

function updateThermalAndDiscovery(world, dt) {
  const actor = getActivePosition(world);
  const dayFactor = daylightFactorAt(actor.x, actor.z, world.sunlinePos);

  // Check warm oases (lit solar beacons or geothermal vents).
  let inOasis = false;
  for (const lm of world.landmarks) {
    const d = Math.hypot(lm.x - actor.x, lm.z - actor.z);
    if (d < 85 && !lm.discovered) {
      lm.discovered = true;
      pushToast(world, `DISCOVERED: ${lm.name}`);
    }
    if (lm.lit && d < 46) {
      inOasis = true;
    }
  }

  for (const vent of world.vents) {
    const d = Math.hypot(vent.x - actor.x, vent.z - actor.z);
    if (d < vent.radius) {
      inOasis = true;
      if (!vent.discovered) {
        vent.discovered = true;
        world.ventsFound += 1;
        world.audioEvents.push('vent');
        pushToast(world, `GEOTHERMAL WARMTH: ${vent.name}`);
      }
    }
  }

  for (const cairn of world.cairns) {
    if (!cairn.synced && Math.hypot(cairn.x - actor.x, cairn.z - actor.z) < 11) {
      syncSignalCairn(world, cairn);
    }
  }

  // Thermal core & solar charge simulation.
  if (inOasis) {
    world.thermal = clamp(world.thermal + EXPLORER_CONFIG.oasisThermalGain * dt, 0, 100);
    world.solar = clamp(world.solar + 8 * dt, 0, 100);
  } else if (dayFactor > 0.42) {
    world.thermal = clamp(world.thermal + EXPLORER_CONFIG.dayThermalGain * dayFactor * dt, 0, 100);
    world.solar = clamp(world.solar + EXPLORER_CONFIG.daySolarGain * dayFactor * dt, 0, 100);
  } else {
    const nightWeight = 1 - dayFactor;
    const drain = world.mode === 'vehicle' ? VEHICLE_CONFIG.nightThermalDrain : EXPLORER_CONFIG.nightThermalDrain;
    world.thermal = clamp(world.thermal - drain * nightWeight * dt, 0, 100);
  }

  // Advance any currently igniting beacon.
  for (const lm of world.landmarks) {
    if (lm.igniting && !lm.lit) {
      lm.igniteProgress = clamp(lm.igniteProgress + dt / EXPLORER_CONFIG.igniteDuration, 0, 1);
      if (lm.igniteProgress >= 1) {
        completeBeaconIgnition(world, lm);
      }
    }
  }

  // Update contextual interaction prompt.
  const near = findNearestInteractable(world, actor.x, actor.y, actor.z, EXPLORER_CONFIG.interactRadius);
  if (near && near.type === 'beacon') {
    const lm = near.item;
    if (lm.igniting) {
      world.interactHint = `IGNITING ${lm.name} — ${Math.round(lm.igniteProgress * 100)}%`;
    } else if (lm.climbRequired && world.mode === 'vehicle') {
      world.interactHint = `[E] DISMOUNT TO CLIMB ${lm.name}`;
    } else {
      world.interactHint = `[F] IGNITE ${lm.name} BEACON`;
    }
  } else if (near && near.type === 'cairn') {
    world.interactHint = `[F] SYNC ${near.item.name.toUpperCase()}`;
  } else if (world.mode === 'foot') {
    const dCrawl = Math.hypot(world.explorer.x - world.crawler.x, world.explorer.z - world.crawler.z);
    if (dCrawl <= VEHICLE_CONFIG.boardRadius) {
      world.interactHint = '[E] BOARD BRASS CRAWLER';
    } else {
      world.interactHint = null;
    }
  } else {
    world.interactHint = null;
  }

  if (world.thermal <= 0 && world.phase === 'playing') {
    world.phase = 'frozen';
    world.audioEvents.push('freeze');
    pushToast(world, 'THERMAL CORE DEPLETED — PRESS [R] TO RELAUNCH', 6.0);
  }
}

function updateCamera(world, dt) {
  if (world.camera.override) {
    const ov = world.camera.override;
    world.camera.x = ov.x;
    world.camera.y = ov.y;
    world.camera.z = ov.z;
    world.camera.lookX = ov.lookX;
    world.camera.lookY = ov.lookY;
    world.camera.lookZ = ov.lookZ;
    return;
  }

  const actor = getActivePosition(world);
  const cam = world.camera;

  if (world.mode === 'vehicle') {
    // Gently align chase camera behind the crawler while still allowing mouse orbit.
    let diff = world.crawler.yaw - cam.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(world.crawler.speed) > 1.5) {
      cam.yaw += diff * clamp(dt * 1.9, 0, 1);
    }
    cam.distance = lerp(cam.distance, world.crawler.boosting ? 17.8 : 15.2, clamp(dt * 4, 0, 1));
  } else {
    cam.distance = lerp(cam.distance, 8.8, clamp(dt * 5, 0, 1));
  }

  const horiz = Math.cos(cam.pitch) * cam.distance;
  const vert = Math.sin(cam.pitch) * cam.distance + (world.mode === 'vehicle' ? 3.8 : 2.8);
  const desiredX = actor.x - Math.cos(cam.yaw) * horiz;
  const desiredZ = actor.z - Math.sin(cam.yaw) * horiz;
  const minGround = surfaceHeight(desiredX, desiredZ) + 2.2;
  const desiredY = Math.max(actor.y + vert, minGround);

  const smooth = clamp(dt * 7.5, 0, 1);
  cam.x = lerp(cam.x, desiredX, smooth);
  cam.y = lerp(cam.y, desiredY, smooth);
  cam.z = lerp(cam.z, desiredZ, smooth);

  // Frame the distant horizon & landmarks slightly ahead of the player.
  const lead = world.mode === 'vehicle' ? 18 : 9;
  cam.lookX = lerp(cam.lookX, actor.x + Math.cos(cam.yaw) * lead, smooth);
  cam.lookY = lerp(cam.lookY, actor.y + (world.mode === 'vehicle' ? 3.6 : 2.1), smooth);
  cam.lookZ = lerp(cam.lookZ, actor.z + Math.sin(cam.yaw) * lead, smooth);
}

export function stepWorld(world, input, rawDt) {
  const dt = clamp(rawDt, 0, 0.05);
  world.audioEvents.length = 0;

  if (world.toastTimer > 0) {
    world.toastTimer = Math.max(0, world.toastTimer - dt);
  }
  if (world.beaconFlash > 0) {
    world.beaconFlash = Math.max(0, world.beaconFlash - dt * 0.7);
  }

  if (world.phase === 'title') {
    world.elapsed += dt;
    // Gentle scenic camera drift over the sunlit Spire & encroaching blue gorge on title screen.
    const orbit = -0.52 + Math.sin(world.elapsed * 0.14) * 0.12;
    world.camera.yaw = orbit;
    updateCamera(world, dt);
    return;
  }

  if (world.phase === 'playing') {
    world.elapsed += dt;
    world.sunlinePos = clamp(
      world.sunlinePos - TERMINATOR_CONFIG.sweepSpeed * dt,
      TERMINATOR_CONFIG.minPos,
      TERMINATOR_CONFIG.maxPos,
    );

    if (!world.mapOpen) {
      if (world.mode === 'vehicle') {
        updateCrawler(world, input, dt);
      } else {
        updateExplorer(world, input, dt);
      }
      updateThermalAndDiscovery(world, dt);
    }

    // Periodically refresh dynamic route distance from current position.
    if (Math.floor(world.elapsed * 4) !== Math.floor((world.elapsed - dt) * 4)) {
      rebuildActiveRoute(world);
    }
  } else if (world.phase === 'victory') {
    world.elapsed += dt;
    world.auroraSurge = lerp(world.auroraSurge, 1.0, clamp(dt * 1.5, 0, 1));
  }

  updateCamera(world, dt);
}
