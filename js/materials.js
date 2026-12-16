import * as THREE from "../vendor/three/three.module.js";
import { PALETTE } from "./palette.js";

const data = new Uint8Array([
  58, 58, 58, 255,
  148, 148, 148, 255,
  255, 255, 255, 255,
  255, 255, 255, 255,
]);

const ramp = new THREE.DataTexture(data, 4, 1);
ramp.magFilter = THREE.NearestFilter;
ramp.minFilter = THREE.NearestFilter;
ramp.wrapS = THREE.ClampToEdgeWrapping;
ramp.wrapT = THREE.ClampToEdgeWrapping;
ramp.generateMipmaps = false;
ramp.colorSpace = THREE.NoColorSpace;
ramp.needsUpdate = true;

export const outlineMaterial = new THREE.MeshBasicMaterial({
  color: PALETTE.ink,
  side: THREE.BackSide,
});

export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 14, 12),
  cone: new THREE.ConeGeometry(1, 1, 8),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 8),
};

export function makeToon(hex) {
  return new THREE.MeshToonMaterial({
    color: hex,
    gradientMap: ramp,
  });
}

export function basicMat(hex, opacity = 1) {
  return new THREE.MeshBasicMaterial({
    color: hex,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity >= 1,
  });
}

/** Flat-shaded wedge. Widths are full widths. Origin at the bottom center. */
export function taperedBox(topW, botW, topD, botD, height) {
  const hwT = topW / 2;
  const hwB = botW / 2;
  const hdT = topD / 2;
  const hdB = botD / 2;
  const v = [
    [-hwB, 0, -hdB], [hwB, 0, -hdB], [hwB, 0, hdB], [-hwB, 0, hdB],
    [-hwT, height, -hdT], [hwT, height, -hdT], [hwT, height, hdT], [-hwT, height, hdT],
  ];
  const faces = [
    [0, 2, 1], [0, 3, 2],
    [4, 5, 6], [4, 6, 7],
    [0, 1, 5], [0, 5, 4],
    [1, 2, 6], [1, 6, 5],
    [2, 3, 7], [2, 7, 6],
    [3, 0, 4], [3, 4, 7],
  ];
  const positions = [];
  for (const face of faces) {
    for (const index of face) positions.push(...v[index]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}
