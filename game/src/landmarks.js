// Instantiates 5 Solar Beacon landmarks, 4 lantern-lit frontier outposts, geothermal vents, and signal cairns.

import { GEOTHERMAL_VENTS, LANDMARK_SPECS, OUTPOST_SPECS, SIGNAL_CAIRNS } from './config.js';
import { rawGroundHeight, surfaceHeight } from './terrain.js';

export function createLandmarks() {
  return LANDMARK_SPECS.map((spec, index) => {
    const baseY = spec.kind === 'viaduct' ? 22.8 : rawGroundHeight(spec.x, spec.z);
    const bx = spec.x + spec.beaconOffset.x;
    const bz = spec.z + spec.beaconOffset.z;
    const bGround = spec.kind === 'viaduct' ? 22.8 : surfaceHeight(bx, bz);
    return {
      index,
      id: spec.id,
      code: spec.code,
      name: spec.name,
      subtitle: spec.subtitle,
      kind: spec.kind,
      x: spec.x,
      y: baseY,
      z: spec.z,
      beaconX: bx,
      beaconY: bGround + spec.beaconOffset.y,
      beaconZ: bz,
      parkingSpot: {
        x: spec.parkingSpot.x,
        y: surfaceHeight(spec.parkingSpot.x, spec.parkingSpot.z),
        z: spec.parkingSpot.z,
        yaw: spec.parkingSpot.yaw,
      },
      climbRequired: spec.climbRequired,
      accentColor: spec.accentColor,
      lit: false,
      igniteProgress: 0,
      igniting: false,
      discovered: index === 0,
    };
  });
}

export function createOutposts() {
  return OUTPOST_SPECS.map((spec, index) => ({
    index,
    id: spec.id,
    name: spec.name,
    x: spec.x,
    y: surfaceHeight(spec.x, spec.z),
    z: spec.z,
    cabins: spec.cabins,
    hasTurbine: spec.hasTurbine,
    discovered: index === 0,
  }));
}

export function createGeothermalVents() {
  return GEOTHERMAL_VENTS.map((spec, index) => ({
    index,
    id: spec.id,
    name: spec.name,
    x: spec.x,
    y: rawGroundHeight(spec.x, spec.z),
    z: spec.z,
    radius: 28,
    discovered: false,
  }));
}

export function createSignalCairns() {
  return SIGNAL_CAIRNS.map((spec, index) => ({
    index,
    id: spec.id,
    name: spec.name,
    x: spec.x,
    y: surfaceHeight(spec.x, spec.z),
    z: spec.z,
    synced: false,
  }));
}

export function findNearestInteractable(world, px, py, pz, radius) {
  let best = null, bestDist = radius;
  for (const lm of world.landmarks) {
    if (lm.lit) continue;
    const d = Math.hypot(lm.beaconX - px, lm.beaconZ - pz);
    if (d < bestDist && Math.abs(lm.beaconY - py) < 8.0) {
      bestDist = d;
      best = { type: 'beacon', item: lm, dist: d };
    }
  }
  for (const c of world.cairns) {
    if (c.synced) continue;
    const d = Math.hypot(c.x - px, c.z - pz);
    if (d < bestDist) {
      bestDist = d;
      best = { type: 'cairn', item: c, dist: d };
    }
  }
  return best;
}
