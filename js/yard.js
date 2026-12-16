import * as THREE from "../vendor/three/three.module.js";
import { PALETTE } from "./palette.js";
import { GEO, makeToon, outlineMaterial } from "./materials.js";

function part(parent, geo, color, pos, scale, rot) {
  const mesh = new THREE.Mesh(geo, makeToon(color));
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  const hull = new THREE.Mesh(geo, outlineMaterial);
  hull.scale.setScalar(1.06);
  mesh.add(hull);
  parent.add(mesh);
  return mesh;
}

function ground(parent, color, radius = 8) {
  const geo = new THREE.CircleGeometry(radius, 40);
  const mesh = new THREE.Mesh(geo, makeToon(color));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0;
  parent.add(mesh);
  return geo;
}

function plankWall(parent, z, width, height, count, color) {
  const gap = width / count;
  for (let i = 0; i < count; i += 1) {
    const h = height * (0.86 + ((i * 17) % 5) * 0.03);
    part(
      parent,
      GEO.box,
      color,
      [-width / 2 + gap * (i + 0.5), h / 2, z],
      [gap * 0.78, h, 0.12],
    );
  }
}

export function skyFor(kind) {
  if (kind === "pistols") return PALETTE.skyNoon;
  if (kind === "swords") return PALETTE.skyCourt;
  if (kind === "fists") return PALETTE.skyPit;
  if (kind === "creator") return PALETTE.skyPortrait;
  return PALETTE.skyTitle;
}

export function buildYard(kind) {
  const root = new THREE.Group();
  const owned = [];

  if (kind === "creator") {
    owned.push(ground(root, PALETTE.dust, 4.2));
    part(root, GEO.box, PALETTE.indigo, [0, 1.55, -1.35], [3.4, 3.1, 0.12]);
    part(root, GEO.box, PALETTE.saffron, [-1.55, 1.55, -1.27], [0.12, 3.1, 0.06]);
    part(root, GEO.box, PALETTE.brick, [1.55, 0.18, -1.27], [0.18, 0.36, 0.06]);
    root.userData.owned = owned;
    return root;
  }

  owned.push(ground(root, kind === "fists" ? PALETTE.dustDark : PALETTE.dust, 9));

  if (kind === "pistols") {
    part(root, GEO.box, PALETTE.umber, [-3.4, 1.3, -1.6], [2.2, 2.6, 1.4]);
    part(root, GEO.box, PALETTE.indigo, [3.5, 1.55, -1.8], [2.4, 3.1, 1.5]);
    part(root, GEO.box, PALETTE.soot, [-3.4, 2.15, -0.85], [1.5, 0.18, 0.18]);
    for (const [x, y] of [[-3.7, 1.5], [-3.1, 1.5], [-3.7, 0.9], [-3.1, 0.9], [3.2, 1.7], [3.9, 1.7], [3.2, 1.0]]) {
      part(root, GEO.box, PALETTE.ink, [x, y, -0.95], [0.28, 0.36, 0.06]);
    }
    const sun = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20), makeToon(PALETTE.saffron));
    sun.position.set(-2.2, 3.3, -3.2);
    root.add(sun);
    owned.push(sun.geometry);
    part(root, GEO.box, PALETTE.ink, [0, 0.015, 0], [0.06, 0.02, 2.4]);
    plankWall(root, -3.4, 10, 1.1, 14, PALETTE.umber);
  } else if (kind === "swords") {
    part(root, GEO.box, PALETTE.indigo, [0, 1.4, -3.1], [8.5, 2.8, 0.35]);
    part(root, GEO.box, PALETTE.bone, [-2.4, 1.15, -2.85], [0.55, 2.3, 0.4]);
    part(root, GEO.box, PALETTE.bone, [2.4, 1.15, -2.85], [0.55, 2.3, 0.4]);
    part(root, GEO.box, PALETTE.brick, [0, 2.15, -2.88], [1.3, 1.6, 0.06]);
    part(root, GEO.box, PALETTE.saffron, [0, 2.15, -2.82], [0.18, 1.45, 0.05]);
    part(root, GEO.box, PALETTE.dustDark, [-1.15, 0.02, 0.2], [2.3, 0.03, 2.6]);
    part(root, GEO.box, PALETTE.dustDark, [1.15, 0.02, -0.4], [2.3, 0.03, 2.2]);
  } else if (kind === "fists") {
    const ring = new THREE.RingGeometry(2.15, 2.45, 32);
    const ringMesh = new THREE.Mesh(ring, makeToon(PALETTE.umber));
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.025;
    root.add(ringMesh);
    owned.push(ring);
    for (const [x, z] of [[2.3, 1.3], [-2.3, 1.3], [2.3, -1.3], [-2.3, -1.3]]) {
      part(root, GEO.cylinder, PALETTE.soot, [x, 0.7, z], [0.08, 1.4, 0.08]);
    }
    part(root, GEO.cylinder, PALETTE.umber, [0, 0.85, 2.3], [0.025, 4.5, 0.025], [0, 0, Math.PI / 2]);
    part(root, GEO.cylinder, PALETTE.umber, [0, 1.15, 2.3], [0.025, 4.5, 0.025], [0, 0, Math.PI / 2]);
    part(root, GEO.box, PALETTE.indigo, [0, 1.5, -3.3], [7, 3, 0.3]);
  } else {
    plankWall(root, -3.2, 9, 1.6, 12, PALETTE.umber);
    part(root, GEO.box, PALETTE.brick, [-3.3, 0.55, -1.4], [0.7, 1.1, 0.7]);
    part(root, GEO.box, PALETTE.indigo, [3.4, 0.4, -1.2], [0.9, 0.8, 0.7]);
    const sun = new THREE.Mesh(new THREE.CircleGeometry(0.55, 18), makeToon(PALETTE.saffron));
    sun.position.set(2.4, 3.1, -3.4);
    root.add(sun);
    owned.push(sun.geometry);
  }

  root.userData.owned = owned;
  return root;
}

export function disposeYard(yard) {
  if (!yard) return;
  yard.traverse((obj) => {
    if (obj.isMesh && obj.material && obj.material !== outlineMaterial) obj.material.dispose();
  });
  if (yard.userData.owned) {
    for (const geo of yard.userData.owned) geo.dispose();
  }
}
