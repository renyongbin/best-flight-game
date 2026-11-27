// Sky Courier — shared tuning constants. One place for every number the
// flight model, the world and the missions agree on, so a tweak lands once.
export const WORLD = {
  islandRadius: 1900, // terrain island fades to sea beyond this
  waterLevel: 0,
  size: 4200, // terrain plane spans this many metres
  segments: 128,
};

export const RUNWAY = {
  x: 0, // centre of the strip
  z: 1420,
  length: 520, // along X
  width: 34, // along Z
  height: 2, // flattened terrain height under the strip
};

export const PLANE = {
  maxSpeed: 95, // m/s at full throttle
  stallSpeed: 26, // below this the wing stops flying and the plane sinks
  cruiseSpeed: 55,
  accel: 18, // m/s^2 when the throttle asks for more speed
  decel: 30, // m/s^2 when it asks for less
  pitchRate: 0.75, // rad/s at full stick and full authority
  rollRate: 1.6, // rad/s at full stick and full authority
  turnRate: 0.6, // yaw rad/s per unit of bank
  maxPitch: 0.4,
  maxRoll: 1.0,
  fuelCapacity: 100,
  fuelBurnIdle: 0.12, // units per second
  fuelBurnFull: 0.5, // extra units per second at full throttle
};

export const RING_RADIUS = 18; // metres; fly within this of a ring centre to pass it

export const SCORE = {
  ring: 100,
  gate: 150,
  landingBase: 200,
  landingBonus: 300, // scaled by how gentle and centred the touchdown is
  timeBonusPerSecond: 2,
};

export const COLORS = {
  skyTop: 0x3f7fd0,
  skyHorizon: 0xcfe6f5,
  fog: 0xbfd9ee,
  water: 0x3a7fc0,
  sand: 0xd9c28a,
  grass: 0x5f9e4a,
  grassDry: 0x8aa653,
  rock: 0x8a8578,
  runway: 0x2e3138,
  ring: 0xff8c1a,
  ringNext: 0xffb020,
};
