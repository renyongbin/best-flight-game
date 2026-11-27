// Sky Courier — the aircraft. A small single-prop courier plane built from
// primitives, so it reads as a machine, not a box: fuselage, wings with a
// hint of dihedral, tail, spinning propeller, canopy and nav lights.
export function createAircraft(THREE) {
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';

  const cream = new THREE.MeshStandardMaterial({ color: 0xf2e8d5, roughness: 0.55, metalness: 0.1 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.5, metalness: 0.15 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.4, metalness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1c3a55, roughness: 0.15, metalness: 0.6 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.95 });

  // Fuselage: a tapered tube, nose forward (+Z).
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 6.4, 12), cream);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.z = 0.4;
  group.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 12), red);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 4.4;
  group.add(nose);
  // Red cheatline stripe down each side.
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 5.6), red);
    stripe.position.set(side * 1.02, 0.1, 0.4);
    group.add(stripe);
  }

  // Main wings, one piece with a slight dihedral.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.22, 2.3), cream);
  wing.position.set(0, 0.35, 0.9);
  wing.rotation.z = 0.05;
  group.add(wing);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.24, 2.3), red);
    tip.position.set(side * 5.3, 0.35 + Math.abs(side) * 0.26, 0.9);
    tip.rotation.z = 0.05;
    group.add(tip);
  }

  // Tail: horizontal stabiliser and a red vertical fin.
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 1.4), cream);
  tailplane.position.set(0, 0.25, -2.9);
  group.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.7, 1.7), red);
  fin.position.set(0, 0.95, -2.9);
  group.add(fin);

  // Canopy: a dark glass bubble over the cockpit.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  canopy.scale.set(0.9, 0.75, 1.6);
  canopy.position.set(0, 0.55, 1.6);
  group.add(canopy);

  // Propeller: spinner cone plus two blades that spin around the nose axis.
  const prop = new THREE.Group();
  prop.position.z = 5.3;
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 10), dark);
  spinner.rotation.x = Math.PI / 2;
  prop.add(spinner);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5 });
  for (const angle of [0, Math.PI]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.4, 0.12), bladeMat);
    blade.rotation.z = angle;
    blade.position.y = 0;
    prop.add(blade);
  }
  group.add(prop);

  // Fixed landing gear: two struts, two wheels.
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.4, 6), dark);
    strut.position.set(side * 1.1, -0.9, 1.2);
    strut.rotation.z = side * 0.25;
    group.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), tyre);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.35, -1.55, 1.2);
    group.add(wheel);
  }

  // Nav lights: red on the port (left, local +X) wingtip, green on the
  // starboard (right, local -X) wingtip, white on the tail — always lit.
  const lightGeo = new THREE.SphereGeometry(0.14, 8, 6);
  const leftLight = new THREE.Mesh(lightGeo, new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff2222, emissiveIntensity: 2.5 }));
  leftLight.position.set(5.75, 0.35, 0.9);
  const rightLight = new THREE.Mesh(lightGeo, new THREE.MeshStandardMaterial({ color: 0x22ff66, emissive: 0x22ff66, emissiveIntensity: 2.5 }));
  rightLight.position.set(-5.75, 0.35, 0.9);
  const tailLight = new THREE.Mesh(lightGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2 }));
  tailLight.position.set(0, 0.3, -3.7);
  group.add(leftLight, rightLight, tailLight);

  // The propeller spins faster with the throttle; the whole airframe takes
  // its attitude from the flight model each frame.
  function update(dt, throttle, attitude) {
    prop.rotation.z += dt * (4 + throttle * 55);
    group.position.set(attitude.x, attitude.y, attitude.z);
    group.rotation.y = attitude.yaw;
    group.rotation.x = -attitude.pitch;
    // Positive roll is banked right: the right wing (local -X) goes down.
    group.rotation.z = attitude.roll;
  }

  return { group, update };
}
