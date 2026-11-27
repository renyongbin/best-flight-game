// Sky Courier — the screenshot scenes behind ?shot=cover|rings|mission|landing.
// Each one stages a real moment of a real flight — a chosen mission, a chosen
// number of rings already flown, and the aircraft placed, aimed and trimmed
// exactly where the camera wants it — then freezes the physics so the frame
// is the same every time. The shot script waits for window.__shotReady.
const PRESETS = {
  // Chase view, first ring ahead, runway beyond it, whole island in frame.
  cover: {
    mission: 0,
    ringsPassed: 0,
    flight: { x: 150, y: 120, z: 800, yaw: 0.15, pitch: 0.04, roll: 0.08, speed: 55, throttle: 0.65 },
  },
  // Mid-course: two rings flown, the third ahead, banked into the turn.
  rings: {
    mission: 0,
    ringsPassed: 2,
    flight: { x: 400, y: 125, z: 780, yaw: 0.7, pitch: 0.02, roll: 0.25, speed: 60, throttle: 0.7 },
  },
  // Coastal dash at full chat: low over the east shore, next gate ahead.
  mission: {
    mission: 1,
    ringsPassed: 1,
    flight: { x: 1180, y: 95, z: 100, yaw: Math.PI, pitch: 0, roll: -0.1, speed: 70, throttle: 0.8 },
  },
  // Final approach: runway 27 ahead, slow, low, lined up on the centreline.
  landing: {
    mission: 2,
    ringsPassed: 0,
    flight: { x: -700, y: 55, z: 1420, yaw: Math.PI / 2, pitch: -0.03, roll: 0, speed: 45, throttle: 0.35 },
  },
};

export function stageShot(name, game) {
  const preset = PRESETS[name] ?? PRESETS.cover;
  game.setMissionForShot(preset.mission, preset.ringsPassed);
  game.placePlaneForShot(preset.flight);
}
