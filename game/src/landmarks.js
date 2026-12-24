// Instantiates the 5 Solar Beacon landmarks, geothermal thermal vents, and discovery signal cairns.

import { GEOTHERMAL_VENTS, LANDMARK_SPECS, SIGNAL_CAIRNS } from './config.js';
import { rawGroundHeight, surfaceHeight } from './terrain.js';

export function createLandmarks() {
  return LANDMARK_SPECS.map((spec, index) => {
    const baseY = spec.kind === 'viaduct' ? 22.8 : rawGroundHeight(spec.x, spec.z);
    const beaconX = spec.x + spec.beaconOffset.x;
    const beaconZ = spec.z + spec.beaconOffset.z;
    const beaconGroundY = spec.kind === 'viaduct' ? 22.8 : surfaceHeight(beaconX, beaconZ);
    const beaconY = beaconGroundY + spec.beaconOffset.y;
    const parkY = surfaceHeight(spec.parkingSpot.x, spec.parkingSpot.z);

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
      beaconX,
      beaconY,
      beaconZ,
      parkingSpot: {
        x: spec.parkingSpot.x,
        y: parkY,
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

export function createGeothermalVents() {
  return GEOTHERMAL_VENTS.map((spec, index) => ({
    index,
    id: spec.id,
    name: spec.name,
    x: spec.x,
    y: rawGroundHeight(spec.x, spec.z),
    z: spec.z,
    radius: 26,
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
  let best = null;
  let bestDist = radius;

  for (const lm of world.landmarks) {
    if (lm.lit) continue;
    const d = Math.hypot(lm.beaconX - px, lm.beaconZ - pz);
    const dy = Math.abs(lm.beaconY - py);
    if (d < bestDist && dy < 7.5) {
      bestDist = d;
      best = { type: 'beacon', item: lm, dist: d };
    }
  }

  for (const cairn of world.cairns) {
    if (cairn.synced) continue;
    const d = Math.hypot(cairn.x - px, cairn.z - pz);
    if (d < bestDist) {
      bestDist = d;
      best = { type: 'cairn', item: cairn, dist: d };
    }
  }

  return best;
}
