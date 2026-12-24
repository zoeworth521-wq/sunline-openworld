// Core simulation constants, landmark definitions, road graph, and camera presets for SUNLINE.

export const WORLD_RADIUS = 500;
export const SEA_LEVEL = 0.0;

// Normalized vector pointing from golden daylight (West-Southwest) into polar night (East-Northeast).
export const SUNLINE_DIR = Object.freeze({ x: 0.8799, z: 0.4751 });

export const TERMINATOR_CONFIG = Object.freeze({
  initialPos: -40,       // Starts cutting near the western valley
  sweepSpeed: 1.85,      // Meters per second westward advance of polar night
  minPos: -430,
  maxPos: 390,
  beaconPushback: 78,    // Each lit Solar Beacon pushes polar night back
  cairnPushback: 32,
  twilightHalfWidth: 34, // World-space meters of golden-coral sunset seam
});

export const VEHICLE_CONFIG = Object.freeze({
  maxSpeed: 38,
  boostSpeed: 54,
  reverseSpeed: 16,
  accel: 26,
  boostAccel: 42,
  brakeDecel: 44,
  drag: 1.45,
  turnRate: 1.75,
  maxSlope: 0.56,
  boardRadius: 20,
  boostSolarDrain: 18,
  nightThermalDrain: 1.05,
});

export const EXPLORER_CONFIG = Object.freeze({
  walkSpeed: 11.5,
  sprintSpeed: 17.5,
  jumpSpeed: 10.5,
  gravity: 26,
  maxSlope: 0.92,
  nightThermalDrain: 3.4,
  dayThermalGain: 14,
  daySolarGain: 15,
  oasisThermalGain: 28,
  igniteDuration: 2.0,
  interactRadius: 15,
});

export const LANDMARK_SPECS = Object.freeze([
  {
    id: 'solar-spire',
    code: '01',
    name: 'SOLAR SPIRE',
    subtitle: 'Western Sunlit Promontory',
    kind: 'spire',
    x: -295,
    z: 165,
    plateauRadius: 34,
    beaconOffset: { x: 0, y: 3.0, z: 0 },
    parkingSpot: { x: -268, z: 150, yaw: -0.45 },
    climbRequired: false,
    accentColor: '#ffb74d',
  },
  {
    id: 'fractured-viaduct',
    code: '02',
    name: 'FRACTURED VIADUCT',
    subtitle: 'Glacial Gorge Archway',
    kind: 'viaduct',
    x: -90,
    z: 55,
    plateauRadius: 20,
    beaconOffset: { x: 2.5, y: 2.2, z: 4.5 },
    parkingSpot: { x: -112, z: 66, yaw: -0.5 },
    climbRequired: false,
    accentColor: '#ff944d',
  },
  {
    id: 'frozen-observatory',
    code: '03',
    name: 'FROZEN OBSERVATORY',
    subtitle: 'Northern Glacier Summit',
    kind: 'observatory',
    x: 85,
    z: -145,
    plateauRadius: 36,
    beaconOffset: { x: -3, y: 4.6, z: 10 },
    parkingSpot: { x: 54, z: -118, yaw: -0.78 },
    climbRequired: true,
    accentColor: '#66d9ff',
  },
  {
    id: 'geothermal-cistern',
    code: '04',
    name: 'GEOTHERMAL CISTERN',
    subtitle: 'Steaming Basalt Caldera',
    kind: 'cistern',
    x: 115,
    z: 140,
    plateauRadius: 42,
    beaconOffset: { x: 0, y: 3.4, z: 0 },
    parkingSpot: { x: 82, z: 118, yaw: 0.62 },
    climbRequired: false,
    accentColor: '#3ee8c8',
  },
  {
    id: 'coastal-lighthouse',
    code: '05',
    name: 'COASTAL LIGHTHOUSE',
    subtitle: 'Polar Sea Headland',
    kind: 'lighthouse',
    x: 325,
    z: -20,
    plateauRadius: 38,
    beaconOffset: { x: -6, y: 3.2, z: 0 },
    parkingSpot: { x: 290, z: -12, yaw: -0.22 },
    climbRequired: true,
    accentColor: '#ffe07a',
  },
]);

export const GEOTHERMAL_VENTS = Object.freeze([
  { id: 'vent-west-pass', name: 'Cinder Fumarole', x: -185, z: 22 },
  { id: 'vent-north-gorge', name: 'Rift Steam Vent', x: -24, z: -86 },
  { id: 'vent-mid-basin', name: 'Basin Thermal Pool', x: 38, z: 62 },
  { id: 'vent-ice-ridge', name: 'Glacier Chimney', x: 186, z: -98 },
  { id: 'vent-south-arch', name: 'Caldera Outflow', x: 206, z: 92 },
  { id: 'vent-sea-shelf', name: 'Headland Geyser', x: 262, z: 28 },
]);

export const SIGNAL_CAIRNS = Object.freeze([
  { id: 'cairn-dawn', name: 'Dawn Overlook Cairn', x: -232, z: 132 },
  { id: 'cairn-gorge', name: 'Gorge Watch Cairn', x: -34, z: 14 },
  { id: 'cairn-frost', name: 'Frost Step Cairn', x: 20, z: -64 },
  { id: 'cairn-caldera', name: 'Caldera Rim Cairn', x: 158, z: 114 },
  { id: 'cairn-cape', name: 'Polar Cape Cairn', x: 256, z: -56 },
]);

// Road network nodes and edges shared by terrain grading, 3D glowing route ribbon, and 2D maps.
export const ROUTE_NODES = Object.freeze([
  { id: 'n-spire', x: -295, z: 165, landmarkIndex: 0 },
  { id: 'n-w1', x: -228, z: 130 },
  { id: 'n-v-west', x: -158, z: 92 },
  { id: 'n-viaduct', x: -90, z: 55, landmarkIndex: 1 },
  { id: 'n-v-east', x: -22, z: 18 },
  { id: 'n-mid-n', x: 18, z: -52 },
  { id: 'n-obs-pad', x: 54, z: -118 },
  { id: 'n-observatory', x: 82, z: -135, landmarkIndex: 2 },
  { id: 'n-mid-s', x: 42, z: 68 },
  { id: 'n-cistern-in', x: 82, z: 118 },
  { id: 'n-cistern', x: 115, z: 140, landmarkIndex: 3 },
  { id: 'n-east-s', x: 196, z: 102 },
  { id: 'n-east-mid', x: 254, z: 36 },
  { id: 'n-east-n', x: 192, z: -102 },
  { id: 'n-cape-n', x: 258, z: -56 },
  { id: 'n-light-pad', x: 290, z: -12 },
  { id: 'n-lighthouse', x: 319, z: -20, landmarkIndex: 4 },
]);

export const ROUTE_EDGES = Object.freeze([
  ['n-spire', 'n-w1'],
  ['n-w1', 'n-v-west'],
  ['n-v-west', 'n-viaduct'],
  ['n-viaduct', 'n-v-east'],
  ['n-v-east', 'n-mid-n'],
  ['n-mid-n', 'n-obs-pad'],
  ['n-obs-pad', 'n-observatory'],
  ['n-v-east', 'n-mid-s'],
  ['n-mid-s', 'n-cistern-in'],
  ['n-cistern-in', 'n-cistern'],
  ['n-obs-pad', 'n-mid-s'],
  ['n-cistern', 'n-east-s'],
  ['n-east-s', 'n-east-mid'],
  ['n-east-mid', 'n-light-pad'],
  ['n-obs-pad', 'n-east-n'],
  ['n-east-n', 'n-cape-n'],
  ['n-cape-n', 'n-light-pad'],
  ['n-light-pad', 'n-lighthouse'],
]);

export const MAIN_EXPEDITION_ORDER = Object.freeze([0, 1, 2, 3, 4]);
