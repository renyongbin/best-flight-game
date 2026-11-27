// Sky Courier — terrain. A small seeded value-noise field drives the island
// hills, so the ground the pilot sees and the ground the physics hits are the
// same function. Nothing here touches three.js: flight.js imports it too.
import { RUNWAY, WORLD } from './config.js';

// Deterministic 2D value noise: hash the integer lattice, smooth-step the
// blend. Same input, same output, every run, every machine.
function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >> 16)) >>> 0;
  return h / 4294967295;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

export function noise2(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  const u = smooth(fx);
  const v = smooth(fz);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

function clamp01(t) {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

// Raw hill height before the island falloff and the runway flattening.
// Noise is remapped to [0, 1] and stacked on a 12 m base, so the island
// interior is always land: a noise sum centred on zero would drown half the
// island at sea level.
function hillHeight(x, z) {
  const n01 = (v) => v * 0.5 + 0.5;
  let h = 12;
  h += 220 * n01(noise2(x * 0.0006 + 3.1, z * 0.0006 + 8.7));
  h += 90 * n01(noise2(x * 0.002 + 7.3, z * 0.002 + 3.9));
  h += 25 * n01(noise2(x * 0.008 + 1.7, z * 0.008 + 11.2));
  return h;
}

// The one true ground height, in metres above sea level.
export function terrainHeight(x, z) {
  const d = Math.hypot(x, z);
  // Island: full height inside ~900 m, fading to the sea by ~1900 m.
  const island = 1 - clamp01((d - 900) / (WORLD.islandRadius - 900));
  let h = hillHeight(x, z) * island;
  // The airfield is bulldozed flat so the runway sits on level ground:
  // fully flat on the strip itself, feathering out over 90 m.
  h = flattenRect(h, x, z, RUNWAY.x - RUNWAY.length / 2, RUNWAY.x + RUNWAY.length / 2, RUNWAY.z - RUNWAY.width / 2, RUNWAY.z + RUNWAY.width / 2, 90);
  // A clear, flat approach west of the threshold, so the final approach
  // comes in over level ground instead of a ridge.
  h = flattenRect(h, x, z, -1000, RUNWAY.x - RUNWAY.length / 2, RUNWAY.z - 55, RUNWAY.z + 55, 55);
  return Math.max(0, h);
}

// Blend a height toward the runway's level inside a rectangle, feathering
// out over `feather` metres beyond its edges. Fully flat inside the box.
function flattenRect(h, x, z, x1, x2, z1, z2, feather) {
  const dx = Math.max(0, Math.max(x1 - x, x - x2));
  const dz = Math.max(0, Math.max(z1 - z, z - z2));
  const d = Math.hypot(dx, dz);
  const f = 1 - clamp01(d / feather);
  const smooth = f * f * (3 - 2 * f);
  return h * (1 - smooth) + RUNWAY.height * smooth;
}

// Is this point on the runway strip itself?
export function onRunway(x, z) {
  return (
    Math.abs(x - RUNWAY.x) <= RUNWAY.length / 2 &&
    Math.abs(z - RUNWAY.z) <= RUNWAY.width / 2
  );
}

// Distance from the runway centreline, in metres (0 on the line).
export function runwayOffset(x, z) {
  return Math.abs(z - RUNWAY.z);
}
