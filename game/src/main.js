// Sky Courier — boot and the one loop. The game moves between four screens:
// title, play, paused and end of sortie. While playing, input steers the
// flight model in fixed steps, the missions watch the aircraft, the camera
// chases, and the HUD reads the state back out.
//
// ?shot=cover|rings|mission|landing stages that scene instead of running the
// loop, paints it twice and sets window.__shotReady for a screenshot.
import { MISSIONS, createMissionRunner } from './missions.js';
import { OUTCOME_CRASHED, OUTCOME_LANDED, createFlight } from './flight.js';
import { createWorld } from './world.js';
import { createAircraft } from './aircraft.js';
import { createHud } from './hud.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const THREE = window.THREE;
const BEST_KEY = 'sky-courier.best';
const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const world = createWorld(THREE);
const aircraft = createAircraft(THREE);
world.group.add(aircraft.group);
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 9000);

const flight = createFlight();
const hud = createHud(document);
const input = createInput();
const audio = createAudio();

let screen = 'title'; // title | play | paused | over
let missionIndex = 0;
let runner = null;
let score = 0;
let best = readBest();
let accumulator = 0;
let last = performance.now();
let elapsed = 0;
let fuelWarned = false;
let fuelEmptyWarned = false;
let overKind = ''; // 'crash' | 'landed' | 'complete' | 'timeout' | 'incomplete'

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function currentMission() {
  return MISSIONS[missionIndex];
}

function startMission(index) {
  missionIndex = index;
  const mission = currentMission();
  flight.reset(mission.start);
  runner = createMissionRunner(mission);
  world.setRings(mission.rings);
  if (mission.rings.length > 0) world.markRing(0, 'next');
  fuelWarned = false;
  fuelEmptyWarned = false;
  hud.banner(mission.name);
  hud.toast(mission.briefing, 260);
  hud.announce(`${mission.name}. ${mission.briefing}`);
}

function startCampaign() {
  score = 0;
  startMission(0);
  screen = 'play';
  hud.hideOverlays();
  audio.ensure();
  hud.announce('Flying. Mission 1, Ring Run.');
}

function endSortie(kind, title, lines) {
  overKind = kind;
  screen = 'over';
  if (score > best) {
    best = score;
    saveBest(best);
  }
  hud.showOver(title, [...lines, `Score ${score}. Best ${best}.`, 'Enter — retry this mission. R — restart the route.']);
  hud.announce(`${title} Score ${score}.`);
}

function completeRoute() {
  endSortie('complete', 'ROUTE COMPLETE!', [
    'All three sorties flown. Rings, dash and a landing on runway 27.',
    'The courier route is yours.',
  ]);
}

function handleMissionDone(result) {
  const earned = runner.progress().earned;
  score += earned;
  if (result.timedOut) {
    endSortie('timeout', 'OUT OF TIME', [
      `The clock ran out on ${currentMission().name}.`,
      `You banked ${earned} points on this sortie.`,
    ]);
    return;
  }
  if (missionIndex >= MISSIONS.length - 1) {
    completeRoute();
    return;
  }
  hud.toast(`Mission complete! +${earned} points`, 200);
  audio.ring();
  startMission(missionIndex + 1);
}

function stepFlight(dt) {
  const outcome = flight.step(dt, input.controls());
  const result = runner.update(dt, flight.state);
  if (result.passed) {
    const p = runner.progress();
    audio.ring();
    world.markRing(p.nextRing - 1, 'done');
    if (p.nextRing < p.total) world.markRing(p.nextRing, 'next');
    hud.toast(`RING ${p.nextRing} / ${p.total}  +${runner.mission.pointsPerRing}`, 120);
  }
  if (result.missionDone) {
    handleMissionDone(result);
    return;
  }
  if (outcome === OUTCOME_LANDED) {
    if (currentMission().id === 'landing') {
      audio.thud();
      // The runner scores the touchdown and ends the mission.
      const landing = runner.update(0, flight.state);
      if (landing.missionDone) handleMissionDone(landing);
    } else {
      audio.thud();
      endSortie('incomplete', 'LANDED — SORTIE OVER', [
        'Wheels down on runway 27, but the mission was not finished.',
        'A courier sortie ends when the job is done.',
      ]);
    }
    return;
  }
  if (outcome === OUTCOME_CRASHED) {
    audio.crash();
    endSortie('crash', 'CRASHED', [
      `The Courier went down: ${flight.state.outcomeReason}.`,
      'Throttle discipline and a gentle bank keep you flying.',
    ]);
    return;
  }
  // Fuel warnings, once each.
  if (!fuelWarned && flight.state.fuel < 25 && flight.state.fuel > 0) {
    fuelWarned = true;
    hud.toast('LOW FUEL — head for the runway', 200);
  }
  if (!fuelEmptyWarned && flight.state.fuel <= 0) {
    fuelEmptyWarned = true;
    hud.toast('FUEL EMPTY — glide to the runway!', 240);
  }
}

function handleActions() {
  const actions = input.takeActions();
  if (actions & ACTION_MUTE) {
    const muted = audio.toggleMute();
    hud.toast(muted ? 'Sound off' : 'Sound on', 90);
  }
  if (screen === 'title' || screen === 'over') {
    if (actions & ACTION_CONFIRM) {
      if (screen === 'over' && overKind !== 'complete') startMission(missionIndex);
      else startCampaign();
      screen = 'play';
      hud.hideOverlays();
      audio.ensure();
    } else if (actions & ACTION_RESTART) {
      startCampaign();
    } else if (actions & ACTION_PAUSE && screen === 'over') {
      screen = 'title';
      hud.showTitle(best);
    }
  } else if (screen === 'play') {
    if (actions & ACTION_PAUSE) {
      screen = 'paused';
      hud.showPaused();
      hud.announce('Paused.');
    } else if (actions & ACTION_RESTART) {
      startMission(missionIndex);
      hud.toast('Mission restarted', 120);
    }
  } else if (screen === 'paused') {
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      screen = 'play';
      hud.hidePaused();
      hud.announce('Flying.');
    } else if (actions & ACTION_RESTART) {
      startMission(missionIndex);
      screen = 'play';
      hud.hidePaused();
    }
  }
}

const _fwd = new THREE.Vector3();
const _desired = new THREE.Vector3();
const _look = new THREE.Vector3();
const _up = new THREE.Vector3();

function updateCamera(dt, snap) {
  const f = flight.state;
  _fwd.set(Math.sin(f.yaw) * Math.cos(f.pitch), Math.sin(f.pitch), Math.cos(f.yaw) * Math.cos(f.pitch));
  _desired.set(f.x, f.y, f.z).addScaledVector(_fwd, -15).add(new THREE.Vector3(0, 4.5, 0));
  if (snap) camera.position.copy(_desired);
  else camera.position.lerp(_desired, 1 - Math.exp(-5 * dt));
  _look.set(f.x, f.y, f.z).addScaledVector(_fwd, 25).add(new THREE.Vector3(0, 1, 0));
  _up.set(0, 1, 0).applyAxisAngle(_fwd, f.roll * 0.25);
  camera.up.copy(_up);
  camera.lookAt(_look);
  const targetFov = 62 + Math.min(1, f.speed / 95) * 10;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = targetFov;
    camera.updateProjectionMatrix();
  }
}

function renderFrame(dt) {
  const f = flight.state;
  aircraft.update(dt, f.throttle, f);
  world.update(dt, elapsed, f);
  updateCamera(dt, false);
  renderer.render(world.scene, camera);
  const p = runner ? runner.progress() : { nextRing: 0, total: 0, earned: 0 };
  const mission = currentMission();
  hud.update({
    flight: f,
    mission,
    // While flying, the score shows what is banked plus what this sortie
    // has earned so far. Once the sortie is over, the banked score already
    // holds the sortie's points — adding them again would double-count.
    score: screen === 'play' ? score + (runner ? p.earned : 0) : score,
    timeLeft: mission.timeLimit > 0 ? mission.timeLimit - p.elapsed : Infinity,
    ringsText: mission.rings.length > 0 ? `RINGS ${p.nextRing}/${p.total}` : 'LAND ON RUNWAY 27',
  });
  if (screen === 'play') audio.update(f.throttle, f.speed);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  elapsed += dt;
  handleActions();
  if (screen === 'play') {
    accumulator += dt;
    while (accumulator >= STEP) {
      stepFlight(STEP);
      accumulator -= STEP;
      if (screen !== 'play') break;
    }
  } else if (screen === 'over' && overKind === 'complete') {
    // Let the landed Courier roll out behind the results panel.
    flight.rollout(dt);
  } else {
    accumulator = 0;
  }
  renderFrame(dt);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Leaving the tab pauses a running game rather than letting it fly unseen.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'play') {
    screen = 'paused';
    hud.showPaused();
    hud.announce('Paused.');
  }
});

// ---- screenshot staging -----------------------------------------------------
// Exposed to shots.js: put the game in a chosen moment and hold it still.
const game = {
  setMissionForShot(missionIndexToSet, ringsPassed) {
    missionIndex = missionIndexToSet;
    const mission = currentMission();
    flight.reset(mission.start);
    runner = createMissionRunner(mission);
    world.setRings(mission.rings);
    for (let i = 0; i < ringsPassed && i < mission.rings.length; i += 1) {
      world.markRing(i, 'done');
    }
    if (ringsPassed < mission.rings.length) world.markRing(ringsPassed, 'next');
    hud.banner(mission.name);
    score = 0;
  },
  placePlaneForShot(preset) {
    const f = flight.state;
    f.x = preset.x;
    f.y = preset.y;
    f.z = preset.z;
    f.yaw = preset.yaw;
    f.pitch = preset.pitch;
    f.roll = preset.roll;
    f.speed = preset.speed;
    f.throttle = preset.throttle;
    f.fuel = 82;
    f.airborne = true;
    updateCamera(0, true);
  },
};

function runShot(name) {
  stageShot(name, game);
  screen = 'play';
  hud.hideOverlays();
  let painted = 0;
  function paint() {
    renderFrame(1 / 60);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  // The title screen flies itself: a Courier circles the island behind it.
  flight.reset({ x: -500, y: 160, z: 600, yaw: 0.9, speed: 55, throttle: 0.6 });
  runner = createMissionRunner(MISSIONS[0]);
  world.setRings(MISSIONS[0].rings);
  world.markRing(0, 'next');
  hud.showTitle(best);
  hud.announce('Sky Courier. Press Enter to fly.');
  requestAnimationFrame(frame);
}

// A read-only handle for automated playtests: `?debug=1` exposes the flight
// state, the mission runner and a way to start a mission. The game itself
// never uses it.
if (params.get('debug') === '1') {
  window.__sky = {
    flight,
    MISSIONS,
    startMission,
    get runner() {
      return runner;
    },
    get screen() {
      return screen;
    },
  };
}

if (shot) runShot(shot);
else runGame();
