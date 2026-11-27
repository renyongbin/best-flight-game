// Sky Courier — the three sorties. Each mission is a different kind of
// flying: rings reward a steady hand, the coastal dash rewards throttle
// discipline against a clock, and the landing rewards a gentle, centred
// arrival. The campaign runs them in order; the score carries across.
import { RING_RADIUS, RUNWAY, SCORE } from './config.js';
import { OUTCOME_LANDED } from './flight.js';

function ring(x, y, z) {
  return { x, y, z, heading: 0 };
}

export const MISSIONS = [
  {
    id: 'rings',
    name: 'Mission 1 — Ring Run',
    briefing: 'Six rings over the island, in order. Steady throttle, gentle banks.',
    timeLimit: 0, // no clock; fly it clean
    start: { x: -240, y: 3.5, z: 1420, yaw: Math.PI / 2, speed: 0, throttle: 0 },
    rings: [
      ring(-60, 90, 1150),
      ring(350, 120, 850),
      ring(700, 150, 350),
      ring(500, 170, -350),
      ring(-100, 160, -700),
      ring(-650, 140, -250),
    ],
    pointsPerRing: SCORE.ring,
  },
  {
    id: 'dash',
    name: 'Mission 2 — Coastal Dash',
    briefing: 'Five gates down the east coast, 150 seconds on the clock. Fast is good; in the sea is not.',
    timeLimit: 150,
    start: { x: 1200, y: 120, z: 900, yaw: Math.PI, speed: 55, throttle: 0.7 },
    rings: [
      ring(1250, 110, 400),
      ring(1150, 120, -150),
      ring(950, 130, -650),
      ring(650, 135, -1050),
      ring(250, 115, -1300),
    ],
    pointsPerRing: SCORE.gate,
  },
  {
    id: 'landing',
    name: 'Mission 3 — Home Runway',
    briefing: 'Bring her home: line up on runway 27, slow below 100 knots, touch down gentle and on the centreline.',
    timeLimit: 0,
    start: { x: -900, y: 70, z: 1420, yaw: Math.PI / 2, speed: 50, throttle: 0.5 },
    rings: [],
    pointsPerRing: 0,
  },
];

// Aim every ring at the pilot arriving from the previous point, so the
// hole faces the flight path instead of the map grid.
for (const mission of MISSIONS) {
  let prev = mission.start;
  for (const r of mission.rings) {
    r.heading = Math.atan2(r.x - prev.x, r.z - prev.z);
    prev = r;
  }
}

// Runs one mission: tracks the next ring, the clock, and the score it earns.
// The caller owns the flight model; this only watches positions and time.
export function createMissionRunner(mission) {
  let nextRing = 0;
  let elapsed = 0;
  let earned = 0;
  let done = false;

  function reset() {
    nextRing = 0;
    elapsed = 0;
    earned = 0;
    done = false;
  }

  // Returns events for this step: { passed, missionDone, timeLeft }.
  function update(dt, flight) {
    if (done) return { passed: false, missionDone: true, timeLeft: 0 };
    elapsed += dt;
    const timeLeft = mission.timeLimit > 0 ? mission.timeLimit - elapsed : Infinity;
    if (mission.timeLimit > 0 && timeLeft <= 0) {
      done = true;
      return { passed: false, missionDone: true, timedOut: true, timeLeft: 0 };
    }
    if (nextRing < mission.rings.length) {
      const target = mission.rings[nextRing];
      const dx = flight.x - target.x;
      const dy = flight.y - target.y;
      const dz = flight.z - target.z;
      if (dx * dx + dy * dy + dz * dz < RING_RADIUS * RING_RADIUS) {
        nextRing += 1;
        earned += mission.pointsPerRing;
        if (nextRing >= mission.rings.length) {
          done = true;
          if (mission.timeLimit > 0) earned += Math.round(timeLeft) * SCORE.timeBonusPerSecond;
          return { passed: true, missionDone: true, timeLeft };
        }
        return { passed: true, missionDone: false, timeLeft };
      }
    } else if (mission.id === 'landing') {
      // The landing mission ends when the flight model says the wheels are
      // down — a crash is not a landing, and must not complete the route.
      done = flight.outcome === OUTCOME_LANDED;
      if (done) {
        earned += SCORE.landingBase + Math.round(SCORE.landingBonus * (flight.landingQuality ?? 0));
        return { passed: false, missionDone: true, timeLeft };
      }
    }
    return { passed: false, missionDone: false, timeLeft };
  }

  function nextTarget() {
    return nextRing < mission.rings.length ? mission.rings[nextRing] : null;
  }

  function progress() {
    return { nextRing, total: mission.rings.length, elapsed, earned, done };
  }

  return { mission, reset, update, nextTarget, progress };
}
