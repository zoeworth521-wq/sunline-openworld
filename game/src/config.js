// SUNLINE v5 constants: Freeze-Thaw Terminator rules, 5 Beacons, 4 Keeper Outposts & Contracts, Ice Relics, Vents & Road Graph.
export const WORLD_RADIUS = 500, SEA_LEVEL = 2.2, RIVER_LEVEL = 4.8;
export const SUNLINE_DIR = Object.freeze({ x: 0.8799, z: 0.4751 });
export const TERMINATOR_CONFIG = Object.freeze({ initialPos: -45, sweepSpeed: 1.6, minPos: -430, maxPos: 390, beaconPushback: 78, cairnPushback: 32, twilightHalfWidth: 26, shiftStep: 58, shiftCost: 14 });
export const VEHICLE_CONFIG = Object.freeze({ maxSpeed: 39, boostSpeed: 55, reverseSpeed: 16, accel: 27, boostAccel: 44, brakeDecel: 45, drag: 1.45, turnRate: 1.8, maxSlope: 0.56, boardRadius: 22, boostSolarDrain: 17, nightThermalDrain: 1.0 });
export const EXPLORER_CONFIG = Object.freeze({ walkSpeed: 12, sprintSpeed: 18, jumpSpeed: 11.2, gravity: 26, maxSlope: 0.94, nightThermalDrain: 3.2, dayThermalGain: 14, daySolarGain: 16, oasisThermalGain: 28, igniteDuration: 2, interactRadius: 15 });
export const GLIDER_CONFIG = Object.freeze({ cruiseSpeed: 28, boostSpeed: 38, turnRate: 1.9, baseSink: 2.4, updraftLift: 12.2, dayLiftBonus: 2.4, launchBoostY: 9.8, solarDrain: 5.5 });

export const LANDMARK_SPECS = Object.freeze([
  { id: 'solar-spire', code: '01', name: 'SOLAR SPIRE', subtitle: 'Amber Pine Promontory', kind: 'spire', x: -295, z: 165, beaconOffset: { x: 0, y: 3, z: 0 }, parkingSpot: { x: -268, z: 150, yaw: -0.45 }, climbRequired: false, accentColor: '#ffb74d' },
  { id: 'fractured-viaduct', code: '02', name: 'FRACTURED VIADUCT', subtitle: 'Emerald Gorge Archway', kind: 'viaduct', x: -90, z: 55, beaconOffset: { x: 2.5, y: 2.2, z: 4.5 }, parkingSpot: { x: -116, z: 68, yaw: -0.5 }, climbRequired: false, accentColor: '#ff944d' },
  { id: 'frozen-observatory', code: '03', name: 'FROZEN OBSERVATORY', subtitle: 'Northern Glacier Summit', kind: 'observatory', x: 85, z: -145, beaconOffset: { x: -3, y: 4.6, z: 10 }, parkingSpot: { x: 54, z: -118, yaw: -0.78 }, climbRequired: true, accentColor: '#66d9ff' },
  { id: 'geothermal-cistern', code: '04', name: 'GEOTHERMAL CISTERN', subtitle: 'Steaming Oasis Caldera', kind: 'cistern', x: 115, z: 140, beaconOffset: { x: 0, y: 3.4, z: 0 }, parkingSpot: { x: 82, z: 118, yaw: 0.62 }, climbRequired: false, accentColor: '#3ee8c8' },
  { id: 'coastal-lighthouse', code: '05', name: 'COASTAL LIGHTHOUSE', subtitle: 'Polar Sea Headland', kind: 'lighthouse', x: 325, z: -20, beaconOffset: { x: -6, y: 3.2, z: 0 }, parkingSpot: { x: 290, z: -12, yaw: -0.22 }, climbRequired: true, accentColor: '#ffe07a' },
]);

export const OUTPOST_SPECS = Object.freeze([
  { id: 'outpost-timber', name: 'Timber Crossing', x: -144, z: 116, cabins: 4, hasTurbine: true, keeper: 'ORIN', role: 'ROAD WARDEN', quest: 'Ignite Viaduct & chart the frozen Gorge below', targetLm: 1 },
  { id: 'outpost-gorge', name: 'Gorge Watch', x: -18, z: 30, cabins: 3, hasTurbine: true, keeper: 'MAREN', role: 'ICE SURVEYOR', quest: 'Freeze Gorge River to cross, or thaw it to glide', targetLm: 2 },
  { id: 'outpost-summit', name: 'Summit Basecamp', x: 56, z: -124, cabins: 3, hasTurbine: false, keeper: 'TOVA', role: 'ASTRONOMER', quest: 'Climb the Observatory stairs & relight the Dome', targetLm: 2 },
  { id: 'outpost-cape', name: 'Cape Haven', x: 300, z: 10, cabins: 3, hasTurbine: true, keeper: 'SOREN', role: 'HARBOR MASTER', quest: 'Freeze Polar Bay to reach the Sea-Ice Reef Relic', targetLm: 4 },
]);

export const ICE_CROSSINGS = Object.freeze([
  { id: 'ice-gorge', name: 'EMERALD GORGE ICEWAY', x: -78, z: 24, y: RIVER_LEVEL + 0.6 },
  { id: 'ice-bay-north', name: 'CAPE HAVEN SEA-ICE ROAD', x: 368, z: -50, y: SEA_LEVEL + 0.6 },
  { id: 'ice-bay-south', name: 'SOUTHERN PACK-ICE SHORTCUT', x: 374, z: 42, y: SEA_LEVEL + 0.6 },
]);

export const ICE_RELICS = Object.freeze([
  { id: 'relic-gorge', name: 'Gorge Frost Core', x: -74, z: 18, needsIce: true },
  { id: 'relic-reef-n', name: 'Schooner Ice Cache', x: 372, z: -48, needsIce: true },
  { id: 'relic-reef-s', name: 'Harbor Pack-Ice Pod', x: 376, z: 36, needsIce: true },
  { id: 'relic-glacier', name: 'Observatory Sun Shard', x: 116, z: -124, needsIce: false },
]);

export const GEOTHERMAL_VENTS = Object.freeze([
  { id: 'vent-west-pass', name: 'Cinder Fumarole', x: -185, z: 22 }, { id: 'vent-north-gorge', name: 'Rift Steam Vent', x: -24, z: -86 },
  { id: 'vent-mid-basin', name: 'Basin Thermal Pool', x: 38, z: 62 }, { id: 'vent-ice-ridge', name: 'Glacier Chimney', x: 186, z: -98 },
  { id: 'vent-south-arch', name: 'Caldera Outflow', x: 206, z: 92 }, { id: 'vent-sea-shelf', name: 'Headland Geyser', x: 262, z: 28 },
]);

export const SIGNAL_CAIRNS = Object.freeze([
  { id: 'cairn-dawn', name: 'Dawn Overlook Cairn', x: -232, z: 132 }, { id: 'cairn-gorge', name: 'Gorge Watch Cairn', x: -34, z: 14 },
  { id: 'cairn-frost', name: 'Frost Step Cairn', x: 20, z: -64 }, { id: 'cairn-caldera', name: 'Caldera Rim Cairn', x: 158, z: 114 },
  { id: 'cairn-cape', name: 'Polar Cape Cairn', x: 256, z: -56 },
]);

export const ROUTE_NODES = Object.freeze([
  { id: 'n-spire', x: -295, z: 165, landmarkIndex: 0 }, { id: 'n-w1', x: -228, z: 130 }, { id: 'n-v-west', x: -158, z: 92 },
  { id: 'n-viaduct', x: -90, z: 55, landmarkIndex: 1 }, { id: 'n-v-east', x: -22, z: 18 }, { id: 'n-mid-n', x: 18, z: -52 },
  { id: 'n-obs-pad', x: 54, z: -118 }, { id: 'n-observatory', x: 82, z: -135, landmarkIndex: 2 }, { id: 'n-mid-s', x: 42, z: 68 },
  { id: 'n-cistern-in', x: 82, z: 118 }, { id: 'n-cistern', x: 115, z: 140, landmarkIndex: 3 }, { id: 'n-east-s', x: 196, z: 102 },
  { id: 'n-east-mid', x: 254, z: 36 }, { id: 'n-east-n', x: 192, z: -102 }, { id: 'n-cape-n', x: 258, z: -56 },
  { id: 'n-light-pad', x: 290, z: -12 }, { id: 'n-lighthouse', x: 319, z: -20, landmarkIndex: 4 },
]);

export const ROUTE_EDGES = Object.freeze([
  ['n-spire', 'n-w1'], ['n-w1', 'n-v-west'], ['n-v-west', 'n-viaduct'], ['n-viaduct', 'n-v-east'],
  ['n-v-east', 'n-mid-n'], ['n-mid-n', 'n-obs-pad'], ['n-obs-pad', 'n-observatory'],
  ['n-v-east', 'n-mid-s'], ['n-mid-s', 'n-cistern-in'], ['n-cistern-in', 'n-cistern'],
  ['n-obs-pad', 'n-mid-s'], ['n-cistern', 'n-east-s'], ['n-east-s', 'n-east-mid'],
  ['n-east-mid', 'n-light-pad'], ['n-obs-pad', 'n-east-n'], ['n-east-n', 'n-cape-n'],
  ['n-cape-n', 'n-light-pad'], ['n-light-pad', 'n-lighthouse'],
]);

export const MAIN_EXPEDITION_ORDER = Object.freeze([0, 1, 2, 3, 4]);