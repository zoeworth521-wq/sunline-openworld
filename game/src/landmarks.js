// Instantiates 5 Solar Beacons, 4 Keeper Outposts + Contracts, 4 Ice/Sun Relics, Vents & Cairns.
import { GEOTHERMAL_VENTS, ICE_RELICS, LANDMARK_SPECS, OUTPOST_SPECS, RIVER_LEVEL, SEA_LEVEL, SIGNAL_CAIRNS } from './config.js';
import { rawGroundHeight, surfaceHeight } from './terrain.js';

export function createLandmarks() {
  return LANDMARK_SPECS.map((s, index) => {
    const baseY = s.kind === 'viaduct' ? 22.8 : rawGroundHeight(s.x, s.z), bx = s.x + s.beaconOffset.x, bz = s.z + s.beaconOffset.z;
    const bG = s.kind === 'viaduct' ? 22.8 : surfaceHeight(bx, bz);
    return { index, id: s.id, code: s.code, name: s.name, subtitle: s.subtitle, kind: s.kind, x: s.x, y: baseY, z: s.z, beaconX: bx, beaconY: bG + s.beaconOffset.y, beaconZ: bz, parkingSpot: { x: s.parkingSpot.x, y: surfaceHeight(s.parkingSpot.x, s.parkingSpot.z), z: s.parkingSpot.z, yaw: s.parkingSpot.yaw }, climbRequired: s.climbRequired, accentColor: s.accentColor, lit: false, igniteProgress: 0, igniting: false, discovered: index === 0 };
  });
}
export function createOutposts() {
  return OUTPOST_SPECS.map((s, index) => {
    const kx = s.x + 3.2, kz = s.z - 2.4;
    return { index, id: s.id, name: s.name, x: s.x, y: surfaceHeight(s.x, s.z), z: s.z, kx, ky: surfaceHeight(kx, kz), kz, keeper: s.keeper, role: s.role, quest: s.quest, targetLm: s.targetLm, cabins: s.cabins, hasTurbine: s.hasTurbine, discovered: index === 0, spoken: false, completed: false };
  });
}
export function createIceRelics() {
  return ICE_RELICS.map((s, index) => {
    const y = s.needsIce ? (s.x > 300 ? SEA_LEVEL + 0.25 : RIVER_LEVEL + 0.25) : surfaceHeight(s.x, s.z);
    return { index, id: s.id, name: s.name, x: s.x, y, z: s.z, needsIce: s.needsIce, collected: false };
  });
}
export const createGeothermalVents = () => GEOTHERMAL_VENTS.map((s, index) => ({ index, id: s.id, name: s.name, x: s.x, y: rawGroundHeight(s.x, s.z), z: s.z, radius: 28, discovered: false }));
export const createSignalCairns = () => SIGNAL_CAIRNS.map((s, index) => ({ index, id: s.id, name: s.name, x: s.x, y: surfaceHeight(s.x, s.z), z: s.z, synced: false }));

export function findNearestInteractable(w, px, py, pz, radius) {
  let best = null, bD = radius;
  for (const lm of w.landmarks) {
    if (lm.lit) continue;
    const d = Math.hypot(lm.beaconX - px, lm.beaconZ - pz);
    if (d < bD && Math.abs(lm.beaconY - py) < 8) { bD = d; best = { type: 'beacon', item: lm, dist: d }; }
  }
  for (const op of w.outposts) {
    if (op.spoken) continue;
    const d = Math.hypot(op.kx - px, op.kz - pz);
    if (d < bD && Math.abs(op.ky - py) < 7) { bD = d; best = { type: 'keeper', item: op, dist: d }; }
  }
  for (const r of w.relics) {
    if (r.collected) continue;
    const d = Math.hypot(r.x - px, r.z - pz);
    if (d < bD) { bD = d; best = { type: 'relic', item: r, dist: d }; }
  }
  for (const c of w.cairns) {
    if (c.synced) continue;
    const d = Math.hypot(c.x - px, c.z - pz);
    if (d < bD) { bD = d; best = { type: 'cairn', item: c, dist: d }; }
  }
  return best;
}