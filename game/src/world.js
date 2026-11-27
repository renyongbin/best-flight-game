// Sky Courier — the island. Builds every static thing the pilot sees: sky,
// sea, terrain, runway, airfield, village, trees, clouds and rings. The
// terrain mesh is displaced by the same terrainHeight() the flight model
// collides with, so what you see is what you can hit.
import { COLORS, RING_RADIUS, RUNWAY, WORLD } from './config.js';
import { onRunway, terrainHeight } from './terrain.js';

// Tiny seeded generator (mulberry32) so the island is the same every visit.
function mulberry32(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function createWorld(THREE) {
  const group = new THREE.Group();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.fog);
  scene.fog = new THREE.Fog(COLORS.fog, 900, 8000);
  scene.add(group);

  // ---- lights: one sun, one sky fill -------------------------------------
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.6);
  sun.position.set(1200, 1800, 600);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x6b7c5a, 1.1));

  // ---- sky dome: vertex-coloured gradient, deep blue up top, pale horizon --
  {
    const geo = new THREE.SphereGeometry(7000, 24, 12);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const top = new THREE.Color(COLORS.skyTop);
    const horizon = new THREE.Color(COLORS.skyHorizon);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
      const t = Math.max(0, pos.getY(i) / 7000);
      c.copy(horizon).lerp(top, Math.pow(t, 0.7));
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const sky = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }),
    );
    group.add(sky);
    // A pale sun disc, hung where the light comes from.
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(220, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff6c9, fog: false }),
    );
    disc.position.set(3600, 4200, 1800);
    disc.lookAt(0, 0, 0);
    group.add(disc);
  }

  // ---- terrain: displaced plane, coloured by height -----------------------
  {
    const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, WORLD.segments, WORLD.segments);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const sand = new THREE.Color(COLORS.sand);
    const grass = new THREE.Color(COLORS.grass);
    const dry = new THREE.Color(COLORS.grassDry);
    const rock = new THREE.Color(COLORS.rock);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrainHeight(x, z);
      pos.setY(i, h);
      // Sand at the shore, grass on the flats, dry grass on the slopes, rock up high.
      // The airfield is mown grass, never sand: the flattened strip and its
      // approach sit low, and the sand rule would paint them beach.
      const nearField = (Math.abs(x) <= 350 && Math.abs(z - 1420) <= 107)
        || (x >= -1000 && x <= -260 && Math.abs(z - 1420) <= 110);
      if (h < 3.5 && !nearField) c.copy(sand);
      else if (h < 55) c.copy(grass).lerp(dry, Math.min(1, h / 55) * 0.6);
      else c.copy(dry).lerp(rock, Math.min(1, (h - 55) / 70));
      // A whisper of variation so the ground is not one flat colour.
      const v = 0.92 + 0.16 * ((Math.sin(x * 0.11 + z * 0.07) + 1) / 2);
      colors[i * 3] = c.r * v;
      colors[i * 3 + 1] = c.g * v;
      colors[i * 3 + 2] = c.b * v;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }),
    );
    group.add(terrain);
  }

  // ---- sea -----------------------------------------------------------------
  {
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(12000, 12000),
      new THREE.MeshPhongMaterial({
        color: COLORS.water,
        transparent: true,
        opacity: 0.88,
        shininess: 140,
        specular: 0x99bbdd,
      }),
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = WORLD.waterLevel;
    group.add(sea);
  }

  // ---- runway and its markings --------------------------------------------
  const runwayGroup = new THREE.Group();
  {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(RUNWAY.length, RUNWAY.width),
      new THREE.MeshStandardMaterial({ color: COLORS.runway, roughness: 0.95 }),
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(RUNWAY.x, RUNWAY.height + 0.06, RUNWAY.z);
    runwayGroup.add(strip);
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f2e8, roughness: 0.9 });
    // Centreline dashes.
    for (let x = -RUNWAY.length / 2 + 30; x < RUNWAY.length / 2 - 20; x += 40) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(18, 1.6), white);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, RUNWAY.height + 0.1, RUNWAY.z);
      runwayGroup.add(dash);
    }
    // Threshold bars at both ends.
    for (const end of [-1, 1]) {
      for (let k = -3; k <= 3; k += 1) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 14), white);
        bar.rotation.x = -Math.PI / 2;
        bar.position.set(end * (RUNWAY.length / 2 - 14), RUNWAY.height + 0.1, RUNWAY.z + k * 4.2);
        runwayGroup.add(bar);
      }
    }
    // Edge lights, small amber beads down both sides.
    const lightGeo = new THREE.SphereGeometry(0.7, 8, 6);
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xffc860, emissive: 0xff9d00, emissiveIntensity: 1.4 });
    for (let x = -RUNWAY.length / 2; x <= RUNWAY.length / 2; x += 43) {
      for (const side of [-1, 1]) {
        const lamp = new THREE.Mesh(lightGeo, lightMat);
        lamp.position.set(x, RUNWAY.height + 0.7, RUNWAY.z + side * (RUNWAY.width / 2 - 1));
        runwayGroup.add(lamp);
      }
    }
  }
  group.add(runwayGroup);

  // ---- airfield props: hangars, tower, windsock, fuel drums ----------------
  const windsock = new THREE.Group();
  {
    const hangarMat = new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.8 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x5a6b7d, roughness: 0.7 });
    for (const [hx, hz] of [
      [-90, 1330],
      [-140, 1330],
    ]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(34, 12, 24), hangarMat);
      base.position.set(hx, RUNWAY.height + 6, hz);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 34, 12, 1, false, 0, Math.PI), roofMat);
      roof.rotation.z = Math.PI / 2;
      roof.rotation.y = Math.PI / 2;
      roof.position.set(hx, RUNWAY.height + 12, hz);
      group.add(base, roof);
    }
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(3.5, 4.5, 24, 10),
      new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.85 }),
    );
    tower.position.set(150, RUNWAY.height + 12, 1340);
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(11, 5, 11),
      new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.3, metalness: 0.4 }),
    );
    cab.position.set(150, RUNWAY.height + 26, 1340);
    group.add(tower, cab);
    // Windsock on a pole by the threshold.
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 14, 6),
      new THREE.MeshStandardMaterial({ color: 0xdddddd }),
    );
    pole.position.set(-280, RUNWAY.height + 7, 1396);
    const sock = new THREE.Mesh(
      new THREE.ConeGeometry(1.6, 7, 10),
      new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.8 }),
    );
    sock.rotation.z = Math.PI / 2;
    sock.position.set(-276.5, RUNWAY.height + 13.4, 1396);
    windsock.add(sock);
    group.add(pole, windsock);
    windsock.position.set(0, 0, 0);
    // Fuel drums.
    const drumMat = new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.7 });
    for (let i = 0; i < 5; i += 1) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.6, 10), drumMat);
      drum.position.set(-60 + (i % 3) * 3, RUNWAY.height + 1.3, 1362 + Math.floor(i / 3) * 3);
      group.add(drum);
    }
  }

  // ---- village: a dozen little houses with coloured roofs ------------------
  {
    const rng = mulberry32(20261126);
    const walls = [0xe8dcc0, 0xd8e4e8, 0xe8c8b8, 0xf0e8d8];
    const roofs = [0xb04030, 0x405080, 0x607040, 0x804020];
    for (let i = 0; i < 14; i += 1) {
      const x = 260 + rng() * 320;
      const z = 1050 + rng() * 220;
      const h = terrainHeight(x, z);
      if (h < 2) continue;
      const w = 9 + rng() * 6;
      const house = new THREE.Mesh(
        new THREE.BoxGeometry(w, 6 + rng() * 3, w * 0.85),
        new THREE.MeshStandardMaterial({ color: walls[i % walls.length], roughness: 0.9 }),
      );
      house.position.set(x, h + 3.5, z);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(w * 0.75, 3.5, 4),
        new THREE.MeshStandardMaterial({ color: roofs[i % roofs.length], roughness: 0.9 }),
      );
      roof.position.set(x, h + 8.5, z);
      roof.rotation.y = Math.PI / 4;
      group.add(house, roof);
    }
  }

  // ---- lighthouse on the north headland -------------------------------------
  {
    const lx = -650;
    const lz = -1250;
    const lh = terrainHeight(lx, lz);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(4, 5.5, 26, 12),
      new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.8 }),
    );
    body.position.set(lx, lh + 13, lz);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.4, 4, 12),
      new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.8 }),
    );
    band.position.set(lx, lh + 20, lz);
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xfff2a8, emissive: 0xffdf5e, emissiveIntensity: 2 }),
    );
    lamp.position.set(lx, lh + 27.5, lz);
    group.add(body, band, lamp);
  }

  // ---- trees and rocks, instanced so the island reads as lived-in ----------
  {
    const rng = mulberry32(77);
    const treeSpots = [];
    let guard = 0;
    while (treeSpots.length < 240 && guard < 4000) {
      guard += 1;
      const x = (rng() * 2 - 1) * 1750;
      const z = (rng() * 2 - 1) * 1750;
      const h = terrainHeight(x, z);
      if (h < 4 || h > 70) continue;
      if (onRunway(x, z)) continue;
      if (Math.hypot(x - RUNWAY.x, z - RUNWAY.z) < 160) continue;
      if (Math.hypot(x - 420, z - 1160) < 200) continue; // keep the village clear
      treeSpots.push([x, h, z]);
    }
    const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 3, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 1 });
    const topGeo = new THREE.ConeGeometry(3.2, 10, 8);
    const topMat = new THREE.MeshStandardMaterial({ color: 0x2f6b2f, roughness: 1 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
    const tops = new THREE.InstancedMesh(topGeo, topMat, treeSpots.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    treeSpots.forEach(([x, h, z], i) => {
      const scale = 0.8 + ((i * 37) % 10) / 14;
      s.set(scale, scale, scale);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i * 2.399) % Math.PI);
      m.compose(new THREE.Vector3(x, h + 1.5 * scale, z), q, s);
      trunks.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(x, h + (3 + 5) * scale, z), q, s);
      tops.setMatrixAt(i, m);
    });
    group.add(trunks, tops);

    const rockSpots = [];
    guard = 0;
    while (rockSpots.length < 70 && guard < 2000) {
      guard += 1;
      const x = (rng() * 2 - 1) * 1700;
      const z = (rng() * 2 - 1) * 1700;
      const h = terrainHeight(x, z);
      if (h < 45) continue;
      rockSpots.push([x, h, z]);
    }
    const rocks = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(3, 0),
      new THREE.MeshStandardMaterial({ color: COLORS.rock, roughness: 1 }),
      rockSpots.length,
    );
    rockSpots.forEach(([x, h, z], i) => {
      const scale = 0.6 + ((i * 53) % 10) / 8;
      s.set(scale, scale * 0.7, scale);
      q.setFromEuler(new THREE.Euler(i, i * 1.7, 0));
      m.compose(new THREE.Vector3(x, h + 0.5, z), q, s);
      rocks.setMatrixAt(i, m);
    });
    group.add(rocks);
  }

  // ---- clouds: soft white puffs in clusters, drifting over the island -----
  // Unlit white: a cloud is bright from every side, and the fog softens it
  // at range. Each cloud is four overlapping puffs, never a single disc.
  const clouds = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 }),
    64,
  );
  {
    const rng = mulberry32(1234);
    const m = new THREE.Matrix4();
    let i = 0;
    for (let c = 0; c < 16; c += 1) {
      const cx = (rng() * 2 - 1) * 1900;
      const cz = (rng() * 2 - 1) * 1900;
      const cy = 240 + rng() * 100;
      for (let k = 0; k < 4; k += 1) {
        const s = 24 + rng() * 36;
        m.makeScale(s, s * 0.45, s * 0.7);
        m.setPosition(cx + (rng() * 2 - 1) * 30, cy + (rng() * 2 - 1) * 6, cz + (rng() * 2 - 1) * 18);
        clouds.setMatrixAt(i, m);
        i += 1;
      }
    }
  }
  group.add(clouds);

  // ---- rings: torus gates the missions light up ------------------------------
  const ringGroup = new THREE.Group();
  group.add(ringGroup);
  const ringMeshes = [];
  const ringGeo = new THREE.TorusGeometry(RING_RADIUS, 1.4, 10, 40);
  const ringMatNext = new THREE.MeshStandardMaterial({
    color: COLORS.ringNext,
    emissive: COLORS.ringNext,
    emissiveIntensity: 1.6,
    roughness: 0.4,
  });
  const ringMatDone = new THREE.MeshStandardMaterial({
    color: 0x37c978,
    emissive: 0x37c978,
    emissiveIntensity: 0.7,
    roughness: 0.4,
  });
  const ringMatIdle = new THREE.MeshStandardMaterial({
    color: COLORS.ring,
    emissive: COLORS.ring,
    emissiveIntensity: 0.5,
    roughness: 0.4,
  });

  function setRings(points) {
    while (ringGroup.children.length) ringGroup.remove(ringGroup.children[0]);
    ringMeshes.length = 0;
    for (const p of points) {
      const mesh = new THREE.Mesh(ringGeo, ringMatIdle.clone());
      mesh.position.set(p.x, p.y, p.z);
      // Rings stand upright, facing the direction the pilot arrives from.
      mesh.rotation.y = p.heading ?? 0;
      ringGroup.add(mesh);
      ringMeshes.push(mesh);
    }
  }

  function markRing(index, state) {
    const mesh = ringMeshes[index];
    if (!mesh) return;
    mesh.material = state === 'done' ? ringMatDone : state === 'next' ? ringMatNext : ringMatIdle;
    mesh.visible = state !== 'done';
  }

  // ---- blob shadow under the aircraft ----------------------------------------
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(7, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  group.add(blob);

  function update(dt, time, planePos) {
    // Clouds drift east and wrap around the island.
    clouds.position.x += dt * 3;
    if (clouds.position.x > 400) clouds.position.x = -400;
    // The next ring breathes so the pilot can find it at a glance.
    const pulse = 1 + Math.sin(time * 3.2) * 0.06;
    for (const mesh of ringMeshes) {
      if (mesh.material === ringMatNext) mesh.scale.setScalar(pulse);
    }
    // Windsock swings gently.
    windsock.rotation.y = Math.sin(time * 0.7) * 0.25 + 0.4;
    // Shadow follows the aircraft, fading as it climbs.
    const ground = terrainHeight(planePos.x, planePos.z);
    blob.position.set(planePos.x, Math.max(ground, 0) + 0.25, planePos.z);
    const heightAbove = Math.max(0, planePos.y - ground);
    blob.material.opacity = Math.max(0, 0.26 - heightAbove * 0.0011);
    const s = 1 + heightAbove * 0.012;
    blob.scale.set(s, s, 1);
  }

  return { scene, group, setRings, markRing, update };
}
