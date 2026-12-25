// Instantiates 5 Solar Beacon landmarks, 4 lantern-lit frontier outposts, geothermal vents, and signal cairns.
import { GEOTHERMAL_VENTS, LANDMARK_SPECS, OUTPOST_SPECS, SIGNAL_CAIRNS } from './config.js';
import { rawGroundHeight, surfaceHeight } from './terrain.js';

export function createLandmarks() {
  return LANDMARK_SPECS.map((s, index) => {
    const baseY = s.kind === 'viaduct' ? 22.8 : rawGroundHeight(s.x, s.z), bx = s.x + s.beaconOffset.x, bz = s.z + s.beaconOffset.z;
    const bG = s.kind === 'viaduct' ? 22.8 : surfaceHeight(bx, bz);
    return { index, id: s.id, code: s.code, name: s.name, subtitle: s.subtitle, kind: s.kind, x: s.x, y: baseY, z: s.z, beaconX: bx, beaconY: bG + s.beaconOffset.y, beaconZ: bz, parkingSpot: { x: s.parkingSpot.x, y: surfaceHeight(s.parkingSpot.x, s.parkingSpot.z), z: s.parkingSpot.z, yaw: s.parkingSpot.yaw }, climbRequired: s.climbRequired, accentColor: s.accentColor, lit: false, igniteProgress: 0, igniting: false, discovered: index === 0 };
  });
}
export function createOutposts() { return OUTPOST_SPECS.map((s, index) => ({ index, id: s.id, name: s.name, x: s.x, y: surfaceHeight(s.x, s.z), z: s.z, cabins: s.cabins, hasTurbine: s.hasTurbine, discovered: index === 0 })); }
export function createGeothermalVents() { return GEOTHERMAL_VENTS.map((s, index) => ({ index, id: s.id, name: s.name, x: s.x, y: rawGroundHeight(s.x, s.z), z: s.z, radius: 28, discovered: false })); }
export function createSignalCairns() { return SIGNAL_CAIRNS.map((s, index) => ({ index, id: s.id, name: s.name, x: s.x, y: surfaceHeight(s.x, s.z), z: s.z, synced: false })); }

export function findNearestInteractable(world, px, py, pz, radius) {
  let best = null, bestDist = radius;
  for (const lm of world.landmarks) {
    if (lm.lit) continue;
    const d = Math.hypot(lm.beaconX - px, lm.beaconZ - pz);
    if (d < bestDist && Math.abs(lm.beaconY - py) < 8.0) { bestDist = d; best = { type: 'beacon', item: lm, dist: d }; }
  }
  for (const c of world.cairns) {
    if (c.synced) continue;
    const d = Math.hypot(c.x - px, c.z - pz);
    if (d < bestDist) { bestDist = d; best = { type: 'cairn', item: c, dist: d }; }
  }
  return best;
}
