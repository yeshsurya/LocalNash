import * as THREE from 'three';
import * as T from './textures.js';
import { bar, box, cyl, loft, merge, planarUV } from './geometry.js';
import { shoeGeometry } from './models.js';

// A 1.8 m courier: jointed hips, knees, shoulders, elbows and neck, facing -Z.

const std = (p) => new THREE.MeshStandardMaterial(p);
const cloth = (rgb, seed, folds, k = 0.9) =>
  std({ ...T.fabric(rgb, seed, folds), roughness: 1, metalness: 1, normalScale: new THREE.Vector2(k, k) });

function add(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function pivot(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export const HIP_Y = 0.93;

export function buildCourier() {
  const jacket = cloth([0.62, 0.68, 0.7], 81, 0.6);
  const trousers = cloth([0.3, 0.31, 0.34], 82, 0.8);
  const pack = cloth([0.95, 0.42, 0.08], 83, 0.45);
  const hood = cloth([0.36, 0.39, 0.41], 84, 0.7);
  const strap = std({ color: 0x17181a, roughness: 0.85 });
  const skin = std({ color: 0xb27a5a, roughness: 0.52 });
  const hair = std({ ...T.fabric([0.1, 0.07, 0.05], 85, 0.5), roughness: 0.92, metalness: 0, normalScale: new THREE.Vector2(2, 2) });
  const rubber = std({ color: 0xbdb8ac, roughness: 0.6 });
  const knit = cloth([0.42, 0.45, 0.47], 86, 0.25);
  // Retro-reflective tape reads as lit when the lamps catch it
  const tape = std({ color: 0xdfe3e6, roughness: 0.3, metalness: 0.4, emissive: 0xbfd4e0, emissiveIntensity: 0.3 });

  const body = new THREE.Group();
  const hips = pivot(body, 0, HIP_Y, 0);
  const spine = pivot(hips, 0, 0.06, 0);

  add(hips, loft([
    { y: -0.13, rx: 0.02, rz: 0.02 }, { y: -0.12, rx: 0.13, rz: 0.1, p: 2.3 },
    { y: -0.03, rx: 0.175, rz: 0.128, p: 2.3, z: 0.012 }, { y: 0.07, rx: 0.16, rz: 0.115, p: 2.3 },
    { y: 0.13, rx: 0.145, rz: 0.1, p: 2.3 },
  ], 32, 0.012, 2), trousers);

  // Shell jacket: elastic hem, blouse, chest, sloping shoulders
  add(spine, loft([
    { y: -0.045, rx: 0.165, rz: 0.12, p: 2.4 }, { y: 0.0, rx: 0.172, rz: 0.126, p: 2.4 },
    { y: 0.05, rx: 0.186, rz: 0.138, p: 2.4 }, { y: 0.15, rx: 0.178, rz: 0.128, p: 2.4 },
    { y: 0.27, rx: 0.193, rz: 0.133, p: 2.5 }, { y: 0.38, rx: 0.212, rz: 0.134, p: 2.5 },
    { y: 0.45, rx: 0.198, rz: 0.115, p: 2.3 }, { y: 0.5, rx: 0.13, rz: 0.085, p: 2 },
    { y: 0.535, rx: 0.072, rz: 0.07, p: 2 },
  ], 40, 0.022, 2.2, 1.7), jacket);

  // Hood lying bunched on the shoulders
  const hoodGeo = new THREE.TorusGeometry(0.093, 0.04, 14, 32).rotateX(Math.PI / 2 - 0.3);
  hoodGeo.scale(1.12, 0.95, 1.05);
  add(spine, planarUV(hoodGeo, 2), hood, 0, 0.525, 0.012);
  add(spine, loft([
    { y: -0.115, rx: 0.01, rz: 0.008 }, { y: -0.085, rx: 0.06, rz: 0.028 },
    { y: 0, rx: 0.105, rz: 0.043 }, { y: 0.05, rx: 0.11, rz: 0.035 }, { y: 0.08, rx: 0.08, rz: 0.01 },
  ], 24, 0.05, 2), hood, 0, 0.475, 0.105).rotation.x = 0.22;

  // Roll-top courier backpack
  const bag = pivot(spine, 0, 0.25, 0.185);
  add(bag, loft([
    { y: -0.21, rx: 0.02, rz: 0.02 }, { y: -0.2, rx: 0.12, rz: 0.06, p: 4 }, { y: -0.14, rx: 0.138, rz: 0.08, p: 4 },
    { y: 0.04, rx: 0.14, rz: 0.08, p: 4 }, { y: 0.13, rx: 0.134, rz: 0.066, p: 4 },
    { y: 0.165, rx: 0.13, rz: 0.04, p: 3.4 }, { y: 0.185, rx: 0.126, rz: 0.03, p: 3 }, { y: 0.2, rx: 0.1, rz: 0.004 },
  ], 36, 0.012, 2), pack);
  add(bag, loft([
    { y: -0.13, rx: 0.02, rz: 0.004, p: 4 }, { y: -0.12, rx: 0.1, rz: 0.02, p: 4 },
    { y: 0.0, rx: 0.1, rz: 0.022, p: 4 }, { y: 0.015, rx: 0.09, rz: 0.004, p: 4 },
  ], 24, 0.015, 2), pack, 0, -0.02, 0.078);
  add(bag, merge([box(0.2, 0.012, 0.012, 0, -0.012, 0.098), box(0.024, 0.32, 0.01, -0.085, 0.03, 0.078), box(0.024, 0.32, 0.01, 0.085, 0.03, 0.078), box(0.04, 0.03, 0.02, -0.085, 0.09, 0.08), box(0.04, 0.03, 0.02, 0.085, 0.09, 0.08)]), strap);
  add(bag, box(0.17, 0.022, 0.006, 0, -0.085, 0.1), tape);
  const straps = [-1, 1].map((s) =>
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      [0.1, 0.36, 0.13], [0.115, 0.475, 0.03], [0.115, 0.42, -0.115], [0.13, 0.26, -0.135], [0.17, 0.12, -0.05], [0.13, 0.08, 0.11],
    ].map(([x, y, z]) => new THREE.Vector3(x * s, y, z))), 28, 0.017, 8)
  );
  add(spine, merge(straps.map((g) => planarUV(g))), strap);

  // Neck and head
  const neck = pivot(spine, 0, 0.52, -0.005);
  add(neck, loft([{ y: -0.04, rx: 0.062, rz: 0.062 }, { y: 0.03, rx: 0.053, rz: 0.055 }, { y: 0.1, rx: 0.055, rz: 0.06 }], 20), skin);
  add(neck, loft([
    { y: 0.05, rx: 0.015, rz: 0.02, z: -0.045 }, { y: 0.065, rx: 0.043, rz: 0.052, z: -0.03 }, { y: 0.11, rx: 0.062, rz: 0.08, z: -0.014 },
    { y: 0.17, rx: 0.072, rz: 0.09, z: -0.008 }, { y: 0.225, rx: 0.073, rz: 0.092, z: -0.002 },
    { y: 0.275, rx: 0.056, rz: 0.072 }, { y: 0.3, rx: 0.01, rz: 0.01 },
  ], 28), skin);
  // Cropped hair: tight at the nape, fuller on the crown
  add(neck, loft([
    { y: 0.085, rx: 0.05, rz: 0.035, z: 0.032 }, { y: 0.12, rx: 0.066, rz: 0.055, z: 0.03 },
    { y: 0.17, rx: 0.077, rz: 0.075, z: 0.018 }, { y: 0.225, rx: 0.081, rz: 0.098, z: 0.0 },
    { y: 0.275, rx: 0.07, rz: 0.09, z: -0.006 }, { y: 0.308, rx: 0.042, rz: 0.055, z: -0.006 }, { y: 0.32, rx: 0.004, rz: 0.004 },
  ], 32, 0.03, 4, 3), hair);
  const ear = new THREE.SphereGeometry(0.022, 12, 10).scale(0.45, 1.25, 0.85);
  add(neck, ear, skin, -0.079, 0.16, -0.002);
  add(neck, ear, skin, 0.079, 0.16, -0.002);
  add(neck, merge([-1, 1].map((s) => cyl(0.03, 0.022, 'x', s * 0.088, 0.16, -0.002, 20))
    .concat([planarUV(new THREE.TorusGeometry(0.093, 0.008, 8, 32, Math.PI).scale(0.95, 1.72, 1).translate(0, 0.16, 0))])), strap);

  // Limbs hang down from their pivots
  const upperArm = loft([
    { y: 0.055, rx: 0.02, rz: 0.02 }, { y: 0.04, rx: 0.058, rz: 0.062 }, { y: -0.02, rx: 0.07, rz: 0.076 },
    { y: -0.12, rx: 0.06, rz: 0.066 }, { y: -0.22, rx: 0.052, rz: 0.056 }, { y: -0.29, rx: 0.05, rz: 0.054 }, { y: -0.32, rx: 0.02, rz: 0.02 },
  ], 24, 0.05, 2, 1);
  const foreArm = loft([
    { y: 0.045, rx: 0.02, rz: 0.02 }, { y: 0.02, rx: 0.05, rz: 0.053 }, { y: -0.07, rx: 0.052, rz: 0.053 },
    { y: -0.17, rx: 0.042, rz: 0.044 }, { y: -0.215, rx: 0.036, rz: 0.038 }, { y: -0.25, rx: 0.031, rz: 0.034 },
  ], 24, 0.055, 2, 4);
  const hand = loft([
    { y: 0.02, rx: 0.02, rz: 0.024 }, { y: -0.02, rx: 0.021, rz: 0.034 }, { y: -0.06, rx: 0.028, rz: 0.043 },
    { y: -0.1, rx: 0.03, rz: 0.038 }, { y: -0.125, rx: 0.014, rz: 0.02 },
  ], 18);
  const fingers = merge([0, 1, 2, 3].map((i) => bar([-0.018, -0.085 + 0.004 * i, -0.028 + i * 0.019], [0.02, -0.112 + 0.004 * i, -0.028 + i * 0.019], 0.019, true)));
  const thigh = loft([
    { y: 0.09, rx: 0.03, rz: 0.03 }, { y: 0.05, rx: 0.085, rz: 0.1 }, { y: -0.04, rx: 0.095, rz: 0.108 },
    { y: -0.18, rx: 0.082, rz: 0.09 }, { y: -0.33, rx: 0.066, rz: 0.07 }, { y: -0.43, rx: 0.062, rz: 0.066 }, { y: -0.47, rx: 0.03, rz: 0.03 },
  ], 28, 0.03, 2, 2);
  const shin = loft([
    { y: 0.05, rx: 0.03, rz: 0.03 }, { y: 0.02, rx: 0.061, rz: 0.066 }, { y: -0.1, rx: 0.063, rz: 0.07, z: 0.014 },
    { y: -0.24, rx: 0.049, rz: 0.054, z: 0.008 }, { y: -0.34, rx: 0.043, rz: 0.047 }, { y: -0.375, rx: 0.037, rz: 0.041 },
  ], 28, 0.05, 2, 5);
  const ankle = loft([{ y: 0, rx: 0.034, rz: 0.038 }, { y: -0.08, rx: 0.036, rz: 0.042 }], 16);
  const shoe = shoeGeometry();
  const heelTab = box(0.028, 0.05, 0.008, 0, 0.02, 0.123);

  const limbs = {};
  [['left', -1], ['right', 1]].forEach(([side, s]) => {
    const arm = pivot(spine, s * 0.225, 0.42, 0);
    add(arm, upperArm, jacket);
    add(arm, new THREE.CylinderGeometry(0.0625, 0.0615, 0.02, 24, 1, true), tape, 0, -0.14, 0);
    const elbow = pivot(arm, 0, -0.28, 0);
    add(elbow, foreArm, jacket);
    add(elbow, hand, skin, 0, -0.25, 0);
    add(elbow, fingers, skin, s * -0.006, -0.25, 0).scale.x = -s;

    const leg = pivot(hips, s * 0.092, -0.02, 0);
    add(leg, thigh, trousers);
    const knee = pivot(leg, 0, -0.43, 0);
    add(knee, shin, trousers);
    const foot = pivot(knee, 0, -0.4, 0);
    add(foot, ankle, strap, 0, 0.05, 0);
    add(foot, shoe.upper, knit, 0, -0.012, -0.035);
    add(foot, shoe.sole, rubber, 0, -0.012, -0.035);
    add(foot, heelTab, tape, 0, 0, -0.045);
    Object.assign(limbs, { [`${side}Arm`]: arm, [`${side}Elbow`]: elbow, [`${side}Leg`]: leg, [`${side}Knee`]: knee, [`${side}Foot`]: foot });
  });

  return { body, hips, spine, neck, ...limbs };
}

export function buildJetpack() {
  const g = new THREE.Group();
  const paint = std({ ...T.weatheredSteel([0.8, 0.81, 0.8], 0.12, 91), roughness: 1, metalness: 1 });
  const dark = std({ color: 0x1b1d1f, roughness: 0.45, metalness: 0.7 });
  const carbon = std({ color: 0x15171a, roughness: 0.32, metalness: 0.3 });
  const flameMat = (hex, k) => new THREE.MeshBasicMaterial({
    color: new THREE.Color(hex).multiplyScalar(k), transparent: true, opacity: 0.6,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const outer = flameMat(0x2f7dff, 1.6);
  const core = flameMat(0xffc98a, 5);
  g.userData.flames = [];
  const tank = loft([
    { y: -0.26, rx: 0.05, rz: 0.05 }, { y: -0.24, rx: 0.085, rz: 0.085 }, { y: 0, rx: 0.095, rz: 0.095 },
    { y: 0.2, rx: 0.085, rz: 0.085 }, { y: 0.28, rx: 0.035, rz: 0.035 }, { y: 0.3, rx: 0.004, rz: 0.004 },
  ], 24);
  [-0.12, 0.12].forEach((x) => {
    add(g, tank, paint, x);
    add(g, planarUV(new THREE.CylinderGeometry(0.045, 0.08, 0.12, 20, 1, true)), dark, x, -0.31).material.side = THREE.DoubleSide;
    [[0.07, 0.75, outer], [0.034, 0.42, core]].forEach(([r, l, m]) => {
      const f = new THREE.Mesh(new THREE.ConeGeometry(r, l, 16, 1, true).rotateX(Math.PI).translate(0, -l / 2, 0), m);
      f.position.set(x, -0.35, 0);
      g.add(f);
      g.userData.flames.push(f);
    });
  });
  add(g, box(0.14, 0.34, 0.09, 0, 0, 0), dark);
  // Swept composite wings
  const shape = new THREE.Shape([[0.1, 0.12], [0.98, -0.12], [1.0, -0.2], [0.72, -0.18], [0.1, -0.14]].map(([x, y]) => new THREE.Vector2(x, y)));
  const wing = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelThickness: 0.008, bevelSize: 0.01, bevelSegments: 3 });
  add(g, wing, carbon, 0, 0.06, 0.01);
  add(g, wing.clone().rotateY(Math.PI), carbon, 0, 0.06, 0.022);
  return g;
}

export function buildHoverboard() {
  const g = new THREE.Group();
  const deckMat = std({ ...T.asphalt(), color: 0x9a9da0, roughness: 1, metalness: 0 });
  const shell = std({ color: 0xc8ccce, roughness: 0.24, metalness: 0.85 });
  const dark = std({ color: 0x141517, roughness: 0.5, metalness: 0.6 });
  const light = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x59c8ff).multiplyScalar(4) });
  const slab = (w, l, t) => loft([
    { y: -l / 2, rx: 0.03, rz: t * 0.3 }, { y: -l * 0.47, rx: w * 0.3, rz: t * 0.7 }, { y: -l * 0.36, rx: w * 0.47, rz: t, p: 2.6 },
    { y: 0, rx: w * 0.5, rz: t, p: 3 }, { y: l * 0.36, rx: w * 0.47, rz: t, p: 2.6 }, { y: l * 0.47, rx: w * 0.3, rz: t * 0.7 }, { y: l / 2, rx: 0.03, rz: t * 0.3 },
  ], 32, 0, 3).rotateX(Math.PI / 2);
  add(g, slab(0.46, 1.5, 0.028), shell, 0, 0.0);
  add(g, slab(0.42, 1.42, 0.02), deckMat, 0, 0.016);
  [-0.46, 0.46].forEach((z) => {
    add(g, cyl(0.13, 0.05, 'y', 0, 0, 0, 28), dark, 0, -0.045, z);
    add(g, new THREE.TorusGeometry(0.1, 0.012, 10, 32).rotateX(Math.PI / 2), light, 0, -0.072, z);
  });
  add(g, box(0.16, 0.014, 0.02, 0, 0, 0), light, 0, 0, 0.735);
  g.userData.light = new THREE.PointLight(0x59c8ff, 2.2, 4, 2);
  g.userData.light.position.y = -0.05;
  g.add(g.userData.light);
  return g;
}

export function buildDrone() {
  const g = new THREE.Group();
  const shell = std({ color: 0x2a2e32, roughness: 0.38, metalness: 0.35 });
  const dark = std({ color: 0x0e0f10, roughness: 0.55, metalness: 0.4 });
  const lens = std({ color: 0x050608, roughness: 0.03, metalness: 0.2 });
  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2030).multiplyScalar(7) });
  const blue = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2050ff).multiplyScalar(7) });
  const blur = new THREE.MeshBasicMaterial({ color: 0x1a1c1e, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
  add(g, loft([
    { y: -0.36, rx: 0.04, rz: 0.03 }, { y: -0.3, rx: 0.12, rz: 0.07, p: 2.6 }, { y: -0.08, rx: 0.165, rz: 0.1, p: 2.8 },
    { y: 0.14, rx: 0.15, rz: 0.09, p: 2.8 }, { y: 0.31, rx: 0.08, rz: 0.05 }, { y: 0.36, rx: 0.02, rz: 0.02 },
  ], 32).rotateX(Math.PI / 2), shell);
  const arms = [];
  const rotors = [];
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
    const x = a * 0.5;
    const z = b * 0.42;
    arms.push(bar([a * 0.1, 0.02, b * 0.14], [x, 0.07, z], 0.042, true), cyl(0.05, 0.1, 'y', x, 0.09, z));
    const r = new THREE.Mesh(new THREE.CircleGeometry(0.27, 36).rotateX(-Math.PI / 2), blur);
    r.position.set(x, 0.15, z);
    const blade = add(r, box(0.52, 0.006, 0.03), dark);
    blade.castShadow = false;
    g.add(r);
    rotors.push(r);
  });
  arms.push(bar([-0.2, -0.24, -0.2], [-0.2, -0.24, 0.24], 0.022, true), bar([0.2, -0.24, -0.2], [0.2, -0.24, 0.24], 0.022, true));
  [[-1, -0.1], [1, -0.1], [-1, 0.14], [1, 0.14]].forEach(([a, z]) => arms.push(bar([a * 0.09, -0.05, z], [a * 0.2, -0.24, z], 0.02, true)));
  add(g, merge(arms), dark);
  add(g, new THREE.SphereGeometry(0.085, 24, 18), dark, 0, -0.13, -0.22);
  add(g, cyl(0.048, 0.05, 'z', 0, 0, 0, 24), lens, 0, -0.14, -0.3);
  const strobes = [red, blue].map((m, i) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10).scale(1.7, 0.7, 1), m);
    s.position.set(i ? 0.1 : -0.1, 0.1, 0.12);
    g.add(s);
    return s;
  });
  g.userData = { rotors, strobes };
  return g;
}
