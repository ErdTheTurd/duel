import * as THREE from "../vendor/three/three.module.js";
import { PALETTE } from "./palette.js";
import { GEO, addOutline, makeToon, outlineMaterial } from "./materials.js";

function part(parent, geo, color, pos, scale, rot) {
  const mesh = new THREE.Mesh(geo, makeToon(color));
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  addOutline(mesh, 0.04);
  parent.add(mesh);
  return mesh;
}

function ground(parent, color, radius = 14) {
  const geo = new THREE.CircleGeometry(radius, 48);
  const mesh = new THREE.Mesh(geo, makeToon(color));
  mesh.rotation.x = -Math.PI / 2;
  parent.add(mesh);
  return geo;
}

function horizon(parent, color, z = -8, width = 22, height = 2.2) {
  part(parent, GEO.box, color, [0, height * 0.45, z], [width, height, 0.4]);
}

function sun(parent, x, y, z, radius) {
  const geo = new THREE.CircleGeometry(radius, 24);
  const mesh = new THREE.Mesh(geo, makeToon(PALETTE.saffron));
  mesh.position.set(x, y, z);
  addOutline(mesh, 0.04);
  parent.add(mesh);
  return geo;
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
    owned.push(ground(root, PALETTE.dust, 6));
    horizon(root, PALETTE.indigo, -3.2, 8, 2.6);
    part(root, GEO.box, PALETTE.saffron, [-2.3, 1.3, -2.9], [0.16, 2.6, 0.16]);
    root.userData.owned = owned;
    return root;
  }

  owned.push(ground(root, kind === "fists" ? PALETTE.dustDark : PALETTE.dust, 16));

  if (kind === "pistols") {
    horizon(root, PALETTE.umber, -7.2, 26, 2.15);
    owned.push(sun(root, -2.4, 3.7, -6.5, 0.72));
    part(root, GEO.box, PALETTE.umber, [-3.9, 1.25, -2.4], [2.1, 2.5, 1.7]);
    part(root, GEO.box, PALETTE.ink, [3.5, 1.7, -2.7], [1.8, 3.4, 1.4]);
    part(root, GEO.box, PALETTE.dustDark, [-3.9, 2.15, -1.45], [1.7, 0.14, 0.22]);
    part(root, GEO.box, PALETTE.ink, [-4.2, 1.35, -1.5], [0.34, 0.46, 0.08]);
    part(root, GEO.box, PALETTE.ink, [-3.55, 1.15, -1.48], [0.28, 0.38, 0.08]);
    part(root, GEO.box, PALETTE.ink, [3.2, 1.85, -1.9], [0.3, 0.5, 0.08]);
    part(root, GEO.box, PALETTE.ink, [0.15, 0.02, 0.1], [0.07, 0.02, 2.2]);
    part(root, GEO.cylinder, PALETTE.umber, [-1.55, 0.32, 1.55], [0.22, 0.64, 0.22]);
    part(root, GEO.box, PALETTE.dustDark, [1.7, 0.22, 1.35], [0.46, 0.44, 0.4]);
  } else if (kind === "swords") {
    horizon(root, PALETTE.ink, -6.4, 20, 3.05);
    part(root, GEO.box, PALETTE.paper, [-2.85, 1.4, -4.9], [0.5, 2.8, 0.5]);
    part(root, GEO.box, PALETTE.paper, [2.35, 1.15, -4.55], [0.62, 2.3, 0.55]);
    part(root, GEO.box, PALETTE.brick, [0.35, 2.2, -6.1], [1.35, 1.85, 0.1]);
    part(root, GEO.box, PALETTE.clay, [0.35, 2.2, -6.02], [0.18, 1.6, 0.06]);
    part(root, GEO.box, PALETTE.dustDark, [-0.2, 0.03, 0.15], [3.6, 0.04, 2.8]);
    part(root, GEO.box, PALETTE.umber, [3.4, 0.45, -3.6], [0.12, 0.9, 0.7]);
  } else if (kind === "fists") {
    horizon(root, PALETTE.ink, -6.6, 18, 2.6);
    const ring = new THREE.RingGeometry(2.15, 2.5, 40);
    const ringMesh = new THREE.Mesh(ring, makeToon(PALETTE.umber));
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.03;
    addOutline(ringMesh, 0.03);
    root.add(ringMesh);
    owned.push(ring);
    for (const [x, z, h] of [[2.5, 1.2, 1.35], [-2.2, 1.45, 1.6], [2.15, -1.05, 1.25], [-2.45, -0.9, 1.5]]) {
      part(root, GEO.cylinder, PALETTE.ink, [x, h / 2, z], [0.09, h, 0.09]);
    }
    part(root, GEO.box, PALETTE.umber, [3.1, 0.22, 0.2], [0.42, 0.4, 0.38]);
    part(root, GEO.cylinder, PALETTE.umber, [0, 0.95, 1.35], [0.03, 4.6, 0.03], [0, 0, Math.PI / 2]);
    part(root, GEO.cylinder, PALETTE.umber, [0, 1.25, 1.35], [0.03, 4.6, 0.03], [0, 0, Math.PI / 2]);
  } else {
    horizon(root, PALETTE.umber, -7.2, 22, 2.2);
    owned.push(sun(root, 2.2, 3.5, -6.4, 0.62));
    part(root, GEO.box, PALETTE.brick, [-3.2, 0.55, -1.6], [0.8, 1.1, 0.8]);
    part(root, GEO.cylinder, PALETTE.soot, [3.1, 0.55, -1.2], [0.35, 1.1, 0.35]);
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
