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

/** Face outline does not write depth, so it cannot paint over the features. */
export const faceOutlineMaterial = new THREE.MeshBasicMaterial({
  color: PALETTE.ink,
  side: THREE.BackSide,
  depthWrite: false,
});

export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 14, 12),
  cone: new THREE.ConeGeometry(1, 1, 8),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 8),
};

function makeGrit() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 90; i += 1) {
    const a = 0.04 + ((i * 17) % 10) * 0.012;
    ctx.fillStyle = `rgba(26,22,18,${a})`;
    const w = 1 + (i % 4);
    const h = 1 + ((i * 3) % 3);
    ctx.fillRect((i * 13) % 64, (i * 29) % 64, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

const grit = makeGrit();

const faceRampData = new Uint8Array([
  210, 210, 210, 255,
  235, 235, 235, 255,
  255, 255, 255, 255,
  255, 255, 255, 255,
]);
const faceRamp = new THREE.DataTexture(faceRampData, 4, 1);
faceRamp.magFilter = THREE.NearestFilter;
faceRamp.minFilter = THREE.NearestFilter;
faceRamp.wrapS = THREE.ClampToEdgeWrapping;
faceRamp.wrapT = THREE.ClampToEdgeWrapping;
faceRamp.generateMipmaps = false;
faceRamp.colorSpace = THREE.NoColorSpace;
faceRamp.needsUpdate = true;

const figureRampData = new Uint8Array([
  150, 150, 150, 255,
  198, 198, 198, 255,
  255, 255, 255, 255,
  255, 255, 255, 255,
]);
const figureRamp = new THREE.DataTexture(figureRampData, 4, 1);
figureRamp.magFilter = THREE.NearestFilter;
figureRamp.minFilter = THREE.NearestFilter;
figureRamp.wrapS = THREE.ClampToEdgeWrapping;
figureRamp.wrapT = THREE.ClampToEdgeWrapping;
figureRamp.generateMipmaps = false;
figureRamp.colorSpace = THREE.NoColorSpace;
figureRamp.needsUpdate = true;

export function makeToon(hex) {
  return new THREE.MeshToonMaterial({
    color: hex,
    gradientMap: ramp,
    map: grit,
  });
}

/** Body and clothes. The darkest stop stays high enough that a dark figure is still a figure. */
export function makeFigureToon(hex) {
  return new THREE.MeshToonMaterial({
    color: hex,
    gradientMap: figureRamp,
    map: grit,
  });
}

/** Shirt and pants. No grit, so the cel step stays a flat band instead of a speckle. */
export function makeClothToon(hex) {
  const mat = new THREE.MeshToonMaterial({
    color: hex,
    gradientMap: figureRamp,
  });
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -2;
  mat.polygonOffsetUnits = -2;
  return mat;
}

/** Skin on the head stays in the light bands so a face never reads as a black oval. */
export function makeFaceToon(hex) {
  return new THREE.MeshToonMaterial({
    color: hex,
    gradientMap: faceRamp,
  });
}

function wobble(x, y, z) {
  const n = Math.sin(x * 11.3 + y * 6.1 + z * 4.4) * 43758.5453;
  return 0.55 + 0.7 * (n - Math.floor(n));
}

/** Bold ink outline. Width wobbles so it is not a perfect offset. */
export function addOutline(mesh, thickness = 0.036) {
  const geo = mesh.geometry.clone();
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const sx = Math.max(Math.abs(mesh.scale.x), 0.001);
  const sy = Math.max(Math.abs(mesh.scale.y), 0.001);
  const sz = Math.max(Math.abs(mesh.scale.z), 0.001);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const w = thickness * wobble(x, y, z);
    pos.setXYZ(
      i,
      x + nrm.getX(i) * (w / sx),
      y + nrm.getY(i) * (w / sy),
      z + nrm.getZ(i) * (w / sz),
    );
  }
  pos.needsUpdate = true;
  const hull = new THREE.Mesh(geo, thickness < 0.01 ? faceOutlineMaterial : outlineMaterial);
  hull.userData.outlineGeo = geo;
  hull.renderOrder = 0;
  mesh.renderOrder = 1;
  mesh.add(hull);
  return hull;
}

export function inkMat() {
  return new THREE.MeshBasicMaterial({ color: PALETTE.ink });
}

export function paperMat() {
  return new THREE.MeshBasicMaterial({ color: PALETTE.paper });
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
