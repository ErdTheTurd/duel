import * as THREE from "../vendor/three/three.module.js";
import { PALETTE } from "./palette.js";
import { GEO, addOutline, basicMat, makeToon, outlineMaterial, taperedBox } from "./materials.js";

function toonMesh(geo, color, thickness = 0.03) {
  const mesh = new THREE.Mesh(geo, makeToon(color));
  mesh.userData.base = color;
  addOutline(mesh, thickness);
  return mesh;
}

/** Short pistol. Barrel points along -Y. Only used in the pistols mode. */
export function makePistol() {
  const g = new THREE.Group();
  g.name = "pistol";
  const barrel = toonMesh(GEO.box, PALETTE.pewter, 0.02);
  barrel.scale.set(0.05, 0.2, 0.05);
  barrel.position.set(0, -0.16, 0);
  g.add(barrel);

  const grip = toonMesh(GEO.box, PALETTE.umber, 0.018);
  grip.scale.set(0.048, 0.13, 0.06);
  grip.position.set(0, -0.02, -0.045);
  grip.rotation.x = 0.7;
  g.add(grip);

  const hammer = toonMesh(GEO.box, PALETTE.ink, 0.012);
  hammer.scale.set(0.02, 0.045, 0.02);
  hammer.position.set(0, 0.02, -0.02);
  g.add(hammer);

  const muzzle = new THREE.Mesh(GEO.cone, basicMat(PALETTE.bone));
  muzzle.scale.set(0.06, 0.08, 0.06);
  muzzle.position.set(0, -0.28, 0);
  muzzle.rotation.x = Math.PI;
  muzzle.visible = false;
  g.add(muzzle);
  g.userData.kind = "pistol";
  g.userData.muzzle = muzzle;
  g.userData.skinned = [barrel, grip, hammer];
  return g;
}

/**
 * Sword. Blade runs along -Y, away from the hand, with a crossguard.
 * The idle pose holds this straight up so it cannot read as a gun.
 */
export function makeSword() {
  const g = new THREE.Group();
  g.name = "sword";
  const bladeGeo = taperedBox(0.02, 0.15, 0.05, 0.065, 0.68);
  const blade = toonMesh(bladeGeo, PALETTE.saffron, 0.028);
  blade.position.set(0, -0.12, 0);
  blade.rotation.x = Math.PI;
  g.add(blade);

  const guardX = toonMesh(GEO.box, PALETTE.steel, 0.02);
  guardX.scale.set(0.46, 0.07, 0.08);
  guardX.position.set(0, -0.1, 0);
  g.add(guardX);

  const guardZ = toonMesh(GEO.box, PALETTE.steel, 0.02);
  guardZ.scale.set(0.08, 0.07, 0.28);
  guardZ.position.set(0, -0.1, 0);
  g.add(guardZ);

  const grip = toonMesh(GEO.cylinder, PALETTE.umber, 0.018);
  grip.scale.set(0.045, 0.14, 0.045);
  grip.position.set(0, -0.02, 0);
  g.add(grip);

  const pommel = toonMesh(GEO.sphere, PALETTE.soot, 0.016);
  pommel.scale.set(0.055, 0.05, 0.055);
  pommel.position.set(0, 0.06, 0);
  g.add(pommel);

  g.userData.kind = "sword";
  g.userData.skinned = [blade, guardX, guardZ, grip, pommel];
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
