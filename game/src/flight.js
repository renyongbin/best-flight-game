// Sky Courier — the flight model. Pure numbers, no three.js and no DOM, so
// it can be stepped by the game loop and reasoned about on its own. Arcade
// at heart, but with the discipline that makes flying interesting: speed is
// energy, a banked turn is the only way around, below stall speed the wing
// gives up, and a climb costs speed while a dive buys it back.
import { PLANE } from './config.js';
import { onRunway, runwayOffset, terrainHeight } from './terrain.js';

export const OUTCOME_NONE = 0;
export const OUTCOME_LANDED = 1;
export const OUTCOME_CRASHED = 2;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createFlight() {
  const state = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0, // heading, radians; 0 faces +Z, which the HUD calls north
    pitch: 0, // radians, positive is nose up
    roll: 0, // radians, positive is banked right
    speed: 0, // m/s along the nose
    verticalSpeed: 0, // m/s, for the HUD and the landing check
    throttle: 0, // 0..1
    fuel: PLANE.fuelCapacity,
    damage: 0, // 0..100; a hard landing adds to it
    airborne: false,
    outcome: OUTCOME_NONE,
    outcomeReason: '',
  };

  function reset(start) {
    state.x = start.x;
    state.y = start.y;
    state.z = start.z;
    state.yaw = start.yaw;
    state.pitch = 0;
    state.roll = 0;
    state.speed = start.speed ?? 0;
    state.verticalSpeed = 0;
    state.throttle = start.throttle ?? 0;
    state.fuel = PLANE.fuelCapacity;
    state.damage = 0;
    state.hardLanding = false;
    state.landingQuality = 0;
    state.airborne = start.y > terrainHeight(start.x, start.z) + 1.5;
    state.outcome = OUTCOME_NONE;
    state.outcomeReason = '';
  }

  // One step. `ctl` is { pitch, roll, throttleDelta, airbrake } with pitch and
  // roll in -1..1. Returns the outcome for this step, if any.
  function step(dt, ctl) {
    if (state.outcome !== OUTCOME_NONE) return state.outcome;

    // Throttle: the engine answers, unless the tanks are dry.
    if (state.fuel <= 0) {
      state.throttle = 0;
    } else {
      state.throttle = clamp(state.throttle + ctl.throttleDelta * dt, 0, 1);
      state.fuel = Math.max(0, state.fuel - (PLANE.fuelBurnIdle + state.throttle * PLANE.fuelBurnFull) * dt);
    }

    // Control authority grows with airspeed: on the ground the stick is dead.
    const authority = clamp(state.speed / 40, 0, 1);
    state.pitch += ctl.pitch * PLANE.pitchRate * authority * dt;
    state.roll += ctl.roll * PLANE.rollRate * authority * dt;
    // Hands off, the wings level themselves; the nose stays where you left it.
    if (ctl.roll === 0) state.roll *= Math.pow(0.3, dt);
    state.pitch = clamp(state.pitch, -PLANE.maxPitch, PLANE.maxPitch);
    state.roll = clamp(state.roll, -PLANE.maxRoll, PLANE.maxRoll);

    // A banked turn: the heading follows the bank, faster when you are fast.
    // Positive roll is banked right, and a right bank turns the nose right.
    state.yaw -= Math.sin(state.roll) * PLANE.turnRate * clamp(state.speed / 55, 0, 1) * dt;

    // Speed chases the throttle, and a climb spends speed while a dive earns it.
    const target = state.throttle * PLANE.maxSpeed;
    const rate = target > state.speed ? PLANE.accel : PLANE.decel;
    state.speed += clamp(target - state.speed, -rate * dt, rate * dt);
    state.speed -= Math.sin(state.pitch) * 9.8 * 0.9 * dt;
    if (ctl.airbrake) state.speed -= 25 * dt;
    state.speed = clamp(state.speed, 0, 110);

    // Vertical: the wing lifts with speed and pitch, and sinks below stall.
    // The climb is capped at what a small prop can actually sustain.
    let vy = state.speed * Math.sin(state.pitch);
    if (state.speed < PLANE.stallSpeed) vy -= (PLANE.stallSpeed - state.speed) * 0.45;
    vy = clamp(vy, -30, 13);
    state.verticalSpeed = vy;
    state.y += vy * dt;
    state.x += Math.sin(state.yaw) * Math.cos(state.pitch) * state.speed * dt;
    state.z += Math.cos(state.yaw) * Math.cos(state.pitch) * state.speed * dt;

    // Ground and sea. `wasAirborne` is the previous step's state on purpose:
    // a plane that was flying and reaches the ground is judged as a landing
    // or a crash; a plane already sitting on the strip is just taxiing.
    const wasAirborne = state.airborne;
    const ground = terrainHeight(state.x, state.z);
    if (state.y <= ground + 1.5) {
      state.y = ground + 1.5;
      state.airborne = false;
      if (!wasAirborne) {
        // Rough ground away from the strip slows a taxiing plane down.
        if (!onRunway(state.x, state.z)) state.speed = Math.min(state.speed, 15);
        state.verticalSpeed = 0;
        return OUTCOME_NONE;
      }
      if (ground <= 0.5) return crash('ditched in the sea');
      if (onRunway(state.x, state.z)) {
        const gentle = Math.abs(state.verticalSpeed) <= 5.5;
        const slow = state.speed <= 52;
        const level = Math.abs(state.roll) < 0.35 && Math.abs(state.pitch) < 0.25;
        if (gentle && slow && level) return land();
        if (Math.abs(state.verticalSpeed) <= 9 && state.speed <= 70) {
          // A hard arrival: it counts, but the airframe remembers it.
          state.damage += 25;
          state.speed *= 0.55;
          state.hardLanding = true;
          state.verticalSpeed = 0;
          state.pitch = 0;
          state.roll *= 0.5;
          if (state.damage >= 100) return crash('airframe gave out after a hard landing');
          return land();
        }
      }
      return crash('hit the ground');
    }
    state.airborne = true;
    return OUTCOME_NONE;
  }

  function land() {
    state.outcome = OUTCOME_LANDED;
    // Touchdown quality, 0..1: gentle, slow, centred, level.
    const sinkScore = clamp(1 - Math.abs(state.verticalSpeed) / 5.5, 0, 1);
    const speedScore = clamp(1 - state.speed / 52, 0, 1);
    const centreScore = clamp(1 - runwayOffset(state.x, state.z) / (17 + 1), 0, 1);
    const levelScore = clamp(1 - Math.abs(state.roll) / 0.35, 0, 1);
    let quality = (sinkScore + speedScore + centreScore + levelScore) / 4;
    if (state.hardLanding) quality *= 0.5;
    state.landingQuality = quality;
    state.outcomeReason = 'landed';
    return OUTCOME_LANDED;
  }

  function crash(reason) {
    state.outcome = OUTCOME_CRASHED;
    state.outcomeReason = reason;
    state.damage = 100;
    return OUTCOME_CRASHED;
  }

  // After a landing, the rollout: bleed speed on the strip.
  function rollout(dt) {
    state.speed = Math.max(0, state.speed - 14 * dt);
    state.x += Math.sin(state.yaw) * state.speed * dt;
    state.z += Math.cos(state.yaw) * state.speed * dt;
    state.roll *= Math.pow(0.2, dt);
    state.pitch = 0;
  }

  return { state, reset, step, rollout };
}
