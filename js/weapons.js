import * as THREE from "../vendor/three/three.module.js";
import { PALETTE } from "./palette.js";
import { GEO, basicMat, makeToon, outlineMaterial, taperedBox } from "./materials.js";

function shell(mesh, amount = 1.1) {
  const hull = new THREE.Mesh(mesh.geometry, outlineMaterial);
  hull.scale.setScalar(amount);
  hull.renderOrder = 0;
  mesh.renderOrder = 1;
  mesh.add(hull);
}

function toonMesh(geo, color) {
  const mesh = new THREE.Mesh(geo, makeToon(color));
  mesh.userData.base = color;
  shell(mesh);
  return mesh;
}

export function makePistol() {
  const g = new THREE.Group();
  const barrel = toonMesh(GEO.box, PALETTE.pewter);
  barrel.scale.set(0.045, 0.28, 0.045);
  barrel.position.set(0, -0.2, 0.02);
  g.add(barrel);

  const barrelTip = toonMesh(GEO.box, PALETTE.steel);
  barrelTip.scale.set(0.05, 0.04, 0.05);
  barrelTip.position.set(0, -0.34, 0.02);
  g.add(barrelTip);

  const grip = toonMesh(GEO.box, PALETTE.umber);
  grip.scale.set(0.05, 0.14, 0.07);
  grip.position.set(0, -0.02, -0.02);
  grip.rotation.x = 0.35;
  g.add(grip);

  const lock = toonMesh(GEO.box, PALETTE.soot);
  lock.scale.set(0.02, 0.06, 0.04);
  lock.position.set(0.03, -0.1, 0.02);
  g.add(lock);

  const hammer = toonMesh(GEO.box, PALETTE.ink);
  hammer.scale.set(0.02, 0.05, 0.02);
  hammer.position.set(0, 0.02, -0.01);
  hammer.rotation.x = -0.6;
  g.add(hammer);

  const muzzle = new THREE.Mesh(GEO.cone, basicMat(PALETTE.bone));
  muzzle.scale.set(0.07, 0.12, 0.07);
  muzzle.position.set(0, -0.42, 0.02);
  muzzle.rotation.x = Math.PI;
  muzzle.visible = false;
  g.add(muzzle);
  g.userData.muzzle = muzzle;
  g.userData.skinned = [barrel, barrelTip, grip, lock, hammer];
  return g;
}

export function makeSword() {
  const g = new THREE.Group();
  const bladeGeo = taperedBox(0.055, 0.12, 0.05, 0.085, 0.7);
  const blade = toonMesh(bladeGeo, PALETTE.saffron);
  blade.position.set(0, -0.14, 0.02);
  blade.rotation.x = Math.PI;
  g.add(blade);

  const fuller = toonMesh(GEO.box, PALETTE.indigo);
  fuller.scale.set(0.02, 0.42, 0.02);
  fuller.position.set(0, -0.42, 0.03);
  g.add(fuller);

  const guard = toonMesh(GEO.box, PALETTE.steel);
  guard.scale.set(0.28, 0.035, 0.05);
  guard.position.set(0, -0.14, 0.02);
  g.add(guard);

  const grip = toonMesh(GEO.box, PALETTE.umber);
  grip.scale.set(0.045, 0.16, 0.045);
  grip.position.set(0, -0.04, 0);
  g.add(grip);

  const pommel = toonMesh(GEO.sphere, PALETTE.soot);
  pommel.scale.set(0.045, 0.04, 0.045);
  pommel.position.set(0, 0.05, 0);
  g.add(pommel);

  g.position.set(0, -0.04, 0.1);
  g.rotation.set(0.2, 0, 0.25);
  g.userData.skinned = [blade, fuller, guard, grip, pommel];
  g.userData.owned = [bladeGeo];
  return g;
}

export function flashWeapon(weapon, amount) {
  if (!weapon || !weapon.userData.skinned) return;
  const flash = new THREE.Color(PALETTE.flash);
  for (const mesh of weapon.userData.skinned) {
    mesh.material.color.set(mesh.userData.base);
    if (amount > 0) mesh.material.color.lerp(flash, amount);
  }
}

export function disposeWeapon(weapon) {
  if (!weapon) return;
  weapon.traverse((obj) => {
    if (obj.isMesh && obj.material && obj.material !== outlineMaterial) obj.material.dispose();
  });
  if (weapon.userData.owned) {
    for (const geo of weapon.userData.owned) geo.dispose();
  }
}
