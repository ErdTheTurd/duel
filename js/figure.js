import * as THREE from "../vendor/three/three.module.js";
import { CLOTH, HAIR, PALETTE, SKIN } from "./palette.js";
import { GEO, addOutline, inkMat, makeFaceToon, makeToon, outlineMaterial, paperMat } from "./materials.js";
import { sampleClip } from "./anim.js";

const BUILD = {
  lean: {
    hipY: 1.04,
    shoulderW: 0.36,
    waistW: 0.24,
    chestD: 0.2,
    waistD: 0.16,
    torsoH: 0.5,
    thighLen: 0.44,
    shinLen: 0.42,
    thighR: 0.062,
    shinR: 0.048,
    armLen: 0.34,
    foreLen: 0.3,
    armR: 0.048,
    foreR: 0.04,
    headR: 0.19,
    hand: 1.05,
    hipGap: 0.09,
  },
  sturdy: {
    hipY: 0.98,
    shoulderW: 0.5,
    waistW: 0.34,
    chestD: 0.24,
    waistD: 0.2,
    torsoH: 0.46,
    thighLen: 0.4,
    shinLen: 0.38,
    thighR: 0.082,
    shinR: 0.062,
    armLen: 0.3,
    foreLen: 0.27,
    armR: 0.062,
    foreR: 0.05,
    headR: 0.21,
    hand: 1.25,
    hipGap: 0.11,
  },
  broad: {
    hipY: 0.9,
    shoulderW: 0.68,
    waistW: 0.48,
    chestD: 0.3,
    waistD: 0.26,
    torsoH: 0.42,
    thighLen: 0.34,
    shinLen: 0.32,
    thighR: 0.11,
    shinR: 0.084,
    armLen: 0.26,
    foreLen: 0.23,
    armR: 0.082,
    foreR: 0.066,
    headR: 0.24,
    hand: 1.5,
    hipGap: 0.15,
  },
};

const FLASH = new THREE.Color(PALETTE.flash);

function loft(rings, segs = 16) {
  const positions = [];
  const indices = [];
  const starts = [];
  for (const ring of rings) {
    starts.push(positions.length / 3);
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      const rx = ring.rx;
      const rz = ring.rz ?? ring.rx;
      positions.push(Math.cos(a) * rx, ring.y, Math.sin(a) * rz);
    }
  }
  for (let r = 0; r < rings.length - 1; r += 1) {
    for (let i = 0; i < segs; i += 1) {
      const i2 = (i + 1) % segs;
      const a = starts[r] + i;
      const b = starts[r] + i2;
      const c = starts[r + 1] + i;
      const d = starts[r + 1] + i2;
      indices.push(a, b, c, b, d, c);
    }
  }
  const bottom = positions.length / 3;
  positions.push(0, rings[0].y, 0);
  const top = positions.length / 3;
  positions.push(0, rings[rings.length - 1].y, 0);
  for (let i = 0; i < segs; i += 1) {
    const i2 = (i + 1) % segs;
    indices.push(bottom, starts[0] + i2, starts[0] + i);
    indices.push(top, starts[starts.length - 1] + i, starts[starts.length - 1] + i2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function torsoShape(b) {
  const h = b.torsoH;
  const hip = b.waistW * 0.55;
  const waist = b.waistW * 0.42;
  const chest = b.shoulderW * 0.46;
  return loft([
    { y: -0.08, rx: hip * 0.75, rz: b.waistD * 0.42 },
    { y: 0.0, rx: hip, rz: b.waistD * 0.55 },
    { y: h * 0.22, rx: waist, rz: b.waistD * 0.46 },
    { y: h * 0.48, rx: (waist + chest) * 0.55, rz: b.chestD * 0.5 },
    { y: h * 0.74, rx: chest, rz: b.chestD * 0.55 },
    { y: h * 0.92, rx: chest * 0.62, rz: b.chestD * 0.36 },
    { y: h + 0.04, rx: b.headR * 0.28, rz: b.headR * 0.24 },
  ]);
}

function limbShape(r0, r1, length) {
  return loft([
    { y: r0 * 0.35, rx: r0 * 0.35 },
    { y: 0, rx: r0 },
    { y: -length * 0.45, rx: r0 * 0.62 + r1 * 0.38 },
    { y: -length, rx: r1 },
    { y: -length - r1 * 0.45, rx: r1 * 0.42 },
  ], 12);
}

function headShape(r) {
  return loft([
    { y: -r * 0.02, rx: r * 0.2, rz: r * 0.22 },
    { y: r * 0.12, rx: r * 0.4, rz: r * 0.42 },
    { y: r * 0.34, rx: r * 0.55, rz: r * 0.58 },
    { y: r * 0.58, rx: r * 0.62, rz: r * 0.66 },
    { y: r * 0.82, rx: r * 0.58, rz: r * 0.6 },
    { y: r * 1.02, rx: r * 0.42, rz: r * 0.4 },
    { y: r * 1.16, rx: r * 0.16, rz: r * 0.14 },
  ]);
}

function mittenShape(s) {
  const w = 0.05 * s;
  const t = 0.034 * s;
  const len = 0.1 * s;
  return loft([
    { y: 0.012 * s, rx: w * 0.4, rz: t * 0.4 },
    { y: 0, rx: w * 0.85, rz: t * 0.75 },
    { y: -len * 0.55, rx: w, rz: t },
    { y: -len, rx: w * 0.78, rz: t * 0.82 },
    { y: -len - 0.018 * s, rx: w * 0.28, rz: t * 0.32 },
  ], 10);
}

function thumbShape(s) {
  const r = 0.018 * s;
  return loft([
    { y: r * 0.2, rx: r * 0.4 },
    { y: 0, rx: r },
    { y: -0.045 * s, rx: r * 0.85 },
    { y: -0.06 * s, rx: r * 0.35 },
  ], 8);
}

function bootShape(s) {
  const sections = [
    { z: -0.06 * s, rx: 0.045 * s, ry: 0.04 * s },
    { z: -0.01 * s, rx: 0.055 * s, ry: 0.05 * s },
    { z: 0.06 * s, rx: 0.05 * s, ry: 0.042 * s },
    { z: 0.12 * s, rx: 0.032 * s, ry: 0.028 * s },
  ];
  const segs = 10;
  const positions = [];
  const indices = [];
  const starts = [];
  for (const ring of sections) {
    starts.push(positions.length / 3);
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      positions.push(Math.cos(a) * ring.rx, Math.sin(a) * ring.ry, ring.z);
    }
  }
  for (let r = 0; r < sections.length - 1; r += 1) {
    for (let i = 0; i < segs; i += 1) {
      const i2 = (i + 1) % segs;
      const a = starts[r] + i;
      const b = starts[r] + i2;
      const c = starts[r + 1] + i;
      const d = starts[r + 1] + i2;
      indices.push(a, b, c, b, d, c);
    }
  }
  const heel = positions.length / 3;
  positions.push(0, 0, sections[0].z);
  const toe = positions.length / 3;
  positions.push(0, 0, sections[sections.length - 1].z);
  for (let i = 0; i < segs; i += 1) {
    const i2 = (i + 1) % segs;
    indices.push(heel, starts[0] + i, starts[0] + i2);
    indices.push(toe, starts[starts.length - 1] + i2, starts[starts.length - 1] + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createFigure(spec) {
  const b = BUILD[spec.build] || BUILD.sturdy;
  const skin = SKIN[spec.skin] || SKIN.amber;
  const cloth = CLOTH[spec.cloth] || CLOTH.clay;
  const trim = CLOTH[spec.trim] || CLOTH.paper;
  const hairColor = HAIR[spec.hairColor] || HAIR.ink;
  const shirt = spec.top === "vest" || spec.top === "sash" ? trim : cloth;

  const root = new THREE.Group();
  const motion = new THREE.Group();
  root.add(motion);
  const bones = {};
  const owned = [];
  const skinned = [];
  const eyePivots = [];

  function bone(parent, name, x, y, z) {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, y, z);
    parent.add(g);
    bones[name] = g;
    return g;
  }

  function part(parent, geo, color, opts = {}) {
    const mesh = new THREE.Mesh(geo, makeToon(color));
    const pos = opts.pos || [0, 0, 0];
    const rot = opts.rot || [0, 0, 0];
    const scale = opts.scale || [1, 1, 1];
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.userData.base = color;
    if (opts.outline !== false) addOutline(mesh, opts.thickness ?? 0.028);
    parent.add(mesh);
    skinned.push(mesh);
    return mesh;
  }

  function own(geo, parent, color, opts) {
    owned.push(geo);
    return part(parent, geo, color, opts);
  }

  function faceBall(parent, color, pos, scale) {
    const mesh = new THREE.Mesh(GEO.sphere, makeFaceToon(color));
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.userData.base = color;
    mesh.userData.face = true;
    mesh.material.polygonOffset = true;
    mesh.material.polygonOffsetFactor = -4;
    mesh.material.polygonOffsetUnits = -4;
    addOutline(mesh, 0.003);
    parent.add(mesh);
    skinned.push(mesh);
  }

  function ownFace(geo, parent, color) {
    owned.push(geo);
    const mesh = new THREE.Mesh(geo, makeFaceToon(color));
    mesh.userData.base = color;
    mesh.userData.face = true;
    mesh.material.polygonOffset = true;
    mesh.material.polygonOffsetFactor = -4;
    mesh.material.polygonOffsetUnits = -4;
    addOutline(mesh, 0.003);
    parent.add(mesh);
    skinned.push(mesh);
    return mesh;
  }

  const hips = bone(motion, "hips", 0, b.hipY, 0);
  const torso = bone(hips, "torso", 0, 0, 0);
  own(torsoShape(b), torso, shirt, { thickness: 0.032 });
  addScuffs(torso, b, spec, part);

  if (spec.top === "vest") {
    part(torso, GEO.sphere, cloth, {
      pos: [-b.shoulderW * 0.16, b.torsoH * 0.58, b.chestD * 0.42],
      scale: [b.shoulderW * 0.2, b.torsoH * 0.28, 0.05],
    });
    part(torso, GEO.sphere, cloth, {
      pos: [b.shoulderW * 0.16, b.torsoH * 0.58, b.chestD * 0.42],
      scale: [b.shoulderW * 0.2, b.torsoH * 0.28, 0.05],
    });
  }
  if (spec.top === "sash") {
    part(torso, GEO.box, cloth, {
      pos: [0, b.torsoH * 0.5, b.chestD * 0.5],
      rot: [0, 0, 0.65],
      scale: [b.shoulderW * 0.85, 0.06, 0.035],
    });
  }
  if (spec.accessory === "belt") {
    part(torso, GEO.box, PALETTE.ink, {
      pos: [0, 0.04, 0],
      scale: [b.waistW * 0.95, 0.04, b.waistD * 0.95],
      thickness: 0.012,
    });
  }
  if (spec.accessory === "scarf") {
    part(torso, GEO.box, trim, {
      pos: [0.04, b.torsoH * 0.72, b.chestD * 0.4],
      scale: [0.05, b.torsoH * 0.32, 0.03],
    });
  }

  const head = bone(torso, "head", 0, b.torsoH + 0.02, 0);
  ownFace(headShape(b.headR), head, skin);
  const r = b.headR;
  faceBall(head, skin, [r * 0.72, r * 0.48, 0.02], [0.032, 0.05, 0.022]);
  faceBall(head, skin, [-r * 0.72, r * 0.48, 0.02], [0.032, 0.05, 0.022]);
  const noseLen = spec.nose === "broad" ? 0.05 : spec.nose === "button" ? 0.03 : 0.04;
  const noseW = spec.nose === "broad" ? 0.038 : 0.02;
  faceBall(head, skin, [0, r * 0.46, r * 0.62], [noseW, noseLen * 0.65, noseLen]);
  addFace(head, spec, eyePivots);
  addHair(head, spec, hairColor, own, part);
  addHat(head, spec, cloth, trim, own, part);

  if (spec.accessory === "earring") {
    part(head, GEO.sphere, PALETTE.clay, {
      pos: [-r * 0.78, r * 0.36, 0.02],
      scale: [0.016, 0.016, 0.016],
      thickness: 0.006,
    });
  }

  const upperColor = spec.top === "jacket" || spec.top === "tunic" ? cloth : skin;
  const foreColor = spec.top === "jacket" ? cloth : skin;

  function buildArm(side) {
    const sign = side === "L" ? 1 : -1;
    const arm = bone(torso, side === "L" ? "armL" : "armR", sign * b.shoulderW * 0.42, b.torsoH * 0.78, 0);
    own(limbShape(b.armR, b.foreR * 1.05, b.armLen), arm, upperColor);
    const elbow = bone(arm, side === "L" ? "elbowL" : "elbowR", 0, -b.armLen, 0);
    own(limbShape(b.foreR * 1.05, b.foreR * 0.85, b.foreLen), elbow, foreColor);
    if (spec.accessory === "wraps") {
      part(elbow, GEO.box, trim, {
        pos: [0, -b.foreLen * 0.4, 0],
        scale: [b.foreR * 2.4, 0.03, b.foreR * 2.4],
        thickness: 0.008,
      });
    }
    const wrist = bone(elbow, side === "L" ? "wristL" : "wristR", 0, -b.foreLen, 0);
    own(mittenShape(b.hand), wrist, skin, { thickness: 0.016 });
    own(thumbShape(b.hand), wrist, skin, {
      pos: [-sign * 0.04 * b.hand, -0.02 * b.hand, 0.02],
      rot: [0.4, 0, sign * 0.9],
      thickness: 0.01,
    });
    return wrist;
  }

  const wristR = buildArm("R");
  buildArm("L");

  function buildLeg(side) {
    const sign = side === "L" ? 1 : -1;
    const leg = bone(hips, side === "L" ? "legL" : "legR", sign * b.hipGap, -0.02, 0);
    const thighColor = spec.legs === "wraps" ? skin : cloth;
    own(limbShape(b.thighR, b.shinR * 1.05, b.thighLen), leg, thighColor);
    const knee = bone(leg, side === "L" ? "kneeL" : "kneeR", 0, -b.thighLen, 0);
    const shinColor = spec.legs === "trousers" ? cloth : skin;
    own(limbShape(b.shinR * 1.05, b.shinR * 0.8, b.shinLen), knee, shinColor);
    if (spec.legs === "wraps") {
      part(knee, GEO.box, cloth, {
        pos: [0, -b.shinLen * 0.45, 0],
        scale: [b.shinR * 2.4, 0.035, b.shinR * 2.4],
        thickness: 0.008,
      });
    }
    const ankle = bone(knee, side === "L" ? "ankleL" : "ankleR", 0, -b.shinLen, 0);
    const drop = Math.max(0.08, b.hipY - b.thighLen - b.shinLen);
    own(limbShape(b.shinR * 0.9, b.shinR * 0.7, drop * 0.7), ankle, PALETTE.ink, { thickness: 0.016 });
    own(bootShape(1 + b.shinR), ankle, PALETTE.ink, {
      pos: [0, -drop + 0.02, 0.02],
      thickness: 0.016,
    });
  }

  buildLeg("L");
  buildLeg("R");

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.28 + b.waistW * 0.35, 18),
    new THREE.MeshBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);
  owned.push(shadow.geometry);

  let book = null;
  let weapon = null;
  const anim = { name: "", time: 0, clip: null, blend: 1, fromBones: null, fromRoot: null };
  let blinkIn = 0;
  let blinkWait = 1.6 + Math.random() * 2;

  function snapshotBones() {
    const bonesOut = {};
    for (const name of Object.keys(bones)) {
      const rot = bones[name].rotation;
      bonesOut[name] = { x: rot.x, y: rot.y, z: rot.z };
    }
    return bonesOut;
  }

  function snapshotRoot() {
    return {
      x: motion.position.x, y: motion.position.y, z: motion.position.z,
      rx: motion.rotation.x, ry: motion.rotation.y, rz: motion.rotation.z,
      sy: motion.scale.y,
    };
  }

  function play(name) {
    if (!book || !book[name]) return;
    if (anim.name === name && book[name].loop) return;
    anim.fromBones = snapshotBones();
    anim.fromRoot = snapshotRoot();
    anim.blend = 0;
    anim.name = name;
    anim.time = 0;
    anim.clip = book[name];
  }

  function applySample(sample, weight) {
    const w = weight >= 1 || !anim.fromBones ? 1 : weight;
    for (const [name, rot] of Object.entries(sample.bones)) {
      const joint = bones[name];
      if (!joint) continue;
      const prev = anim.fromBones[name] || rot;
      joint.rotation.set(
        prev.x + (rot.x - prev.x) * w,
        prev.y + (rot.y - prev.y) * w,
        prev.z + (rot.z - prev.z) * w,
      );
    }
    const from = anim.fromRoot || sample.root;
    const rr = sample.root;
    motion.position.set(
      from.x + (rr.x - from.x) * w,
      from.y + (rr.y - from.y) * w,
      from.z + (rr.z - from.z) * w,
    );
    motion.rotation.set(
      from.rx + (rr.rx - from.rx) * w,
      from.ry + (rr.ry - from.ry) * w,
      from.rz + (rr.rz - from.rz) * w,
    );
    const sy = from.sy + (rr.sy - from.sy) * w;
    const sx = 1 + (1 - sy) * 0.45;
    motion.scale.set(sx, sy, sx);
  }

  function update(dt) {
    if (anim.clip) {
      anim.time += dt;
      anim.blend = Math.min(1, anim.blend + dt / 0.06);
      applySample(sampleClip(anim.clip, anim.time), smooth(anim.blend));
      if (!anim.clip.loop && anim.name === "twitch" && anim.time >= anim.clip.duration) play("idle");
    }
    if (bones.head) {
      const yaw = root.rotation.y;
      if (yaw > 0.15) bones.head.rotation.y -= 0.62;
      else if (yaw < -0.15) bones.head.rotation.y += 0.62;
    }
    blinkWait -= dt;
    if (blinkWait <= 0 && blinkIn <= 0) {
      blinkIn = 0.1;
      blinkWait = 2.6 + Math.random() * 2.5;
    }
    if (blinkIn > 0) {
      blinkIn -= dt;
      const shut = blinkIn > 0.04 ? 0.2 : 1;
      for (const eye of eyePivots) eye.scale.y = shut;
    }
  }

  function flash(amount) {
    const a = Math.max(0, Math.min(1, amount));
    for (const mesh of skinned) {
      mesh.material.color.set(mesh.userData.base);
      if (a > 0) mesh.material.color.lerp(FLASH, a);
    }
  }

  function dispose() {
    root.traverse((obj) => {
      if (obj.isMesh && obj.material && obj.material !== outlineMaterial) obj.material.dispose();
      if (obj.userData.outlineGeo) obj.userData.outlineGeo.dispose();
    });
    for (const geo of owned) geo.dispose();
  }

  return {
    root, motion, bones, handR: wristR,
    get weapon() { return weapon; },
    set weapon(value) { weapon = value; },
    useBook(next) { book = next; play("idle"); },
    play, update, flash, dispose,
  };
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function addScuffs(torso, b, spec, part) {
  const seed = Array.from(spec.name || "x").reduce((n, ch) => n + ch.charCodeAt(0), 7);
  const spots = 2 + (seed % 3);
  for (let i = 0; i < spots; i += 1) {
    const x = (((seed * (i + 3) * 17) % 100) / 100 - 0.5) * b.shoulderW * 0.55;
    const y = b.torsoH * (0.3 + ((seed * (i + 4)) % 40) / 100);
    part(torso, GEO.sphere, PALETTE.ink, {
      pos: [x, y, b.chestD * 0.52],
      scale: [0.016 + (i % 2) * 0.008, 0.01, 0.008],
      thickness: 0.004,
    });
  }
}

function mark(parent, geo, mat, opts = {}) {
  const mesh = new THREE.Mesh(geo, mat);
  const pos = opts.pos || [0, 0, 0];
  const rot = opts.rot || [0, 0, 0];
  const scale = opts.scale || [1, 1, 1];
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  parent.add(mesh);
  return mesh;
}

function addFace(head, spec, eyePivots) {
  const r = (BUILD[spec.build] || BUILD.sturdy).headR;
  const spread = (spec.eyes === "wide" ? 0.34 : spec.eyes === "narrow" ? 0.24 : 0.28) * r;
  const eyeW = (spec.eyes === "wide" ? 0.05 : spec.eyes === "narrow" ? 0.042 : 0.04) * (r / 0.21);
  const eyeH = (spec.eyes === "narrow" ? 0.02 : spec.eyes === "wide" ? 0.032 : 0.026) * (r / 0.21);
  const eyeY = r * 0.64;
  const eyeZ = r * 0.7;
  const ink = inkMat();
  const paper = paperMat();
  for (const sign of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sign * spread, eyeY, eyeZ);
    head.add(pivot);
    mark(pivot, GEO.sphere, paper, { scale: [eyeW * 1.55, eyeH * 1.7, 0.012] });
    mark(pivot, GEO.sphere, ink, { pos: [0, 0, 0.008], scale: [eyeW * 0.72, eyeH * 0.85, 0.01] });
    eyePivots.push(pivot);
    const browH = (spec.brows === "heavy" ? 0.016 : spec.brows === "thin" ? 0.008 : 0.012) * (r / 0.21);
    const browRot = spec.brows === "arched" ? -sign * 0.28 : spec.brows === "heavy" ? sign * 0.08 : 0;
    mark(head, GEO.box, ink, {
      pos: [sign * spread, eyeY + eyeH * 1.7, eyeZ + 0.004],
      rot: [0, 0, browRot],
      scale: [eyeW * 1.7, browH, 0.008],
    });
  }
  const mouthW = (spec.mouth === "stern" ? 0.07 : spec.mouth === "smirk" ? 0.05 : 0.055) * (r / 0.21);
  mark(head, GEO.box, ink, {
    pos: [spec.mouth === "smirk" ? 0.01 : 0, r * 0.28, eyeZ],
    rot: [0, 0, spec.mouth === "smirk" ? 0.22 : 0],
    scale: [mouthW, spec.mouth === "stern" ? 0.008 : 0.012, 0.008],
  });
}

function addHair(head, spec, color, own, part) {
  const r = (BUILD[spec.build] || BUILD.sturdy).headR;
  const style = spec.hairStyle;
  if (style === "shaved") return;
  own(loft([
    { y: r * 0.82, rx: r * 0.5, rz: r * 0.32 },
    { y: r * 1.02, rx: r * 0.62, rz: r * 0.4 },
    { y: r * 1.2, rx: r * 0.36, rz: r * 0.24 },
    { y: r * 1.3, rx: r * 0.1, rz: r * 0.08 },
  ], 12), head, color, { pos: [0, 0.04, -r * 0.28], thickness: 0.01 });
  if (style === "crop" || style === "sweep") {
    part(head, GEO.sphere, color, {
      pos: [0, r * 0.98, r * 0.28],
      scale: [r * 0.5, r * 0.08, r * 0.1],
      thickness: 0.008,
    });
  }
  if (style === "sweep") {
    own(loft([
      { y: r * 0.85, rx: r * 0.2, rz: r * 0.2 },
      { y: r * 0.7, rx: r * 0.45, rz: r * 0.28 },
    ], 8), head, color, { pos: [r * 0.35, 0, r * 0.15] });
  }
  if (style === "long") {
    own(loft([
      { y: r * 0.7, rx: r * 0.55, rz: r * 0.22 },
      { y: r * 0.1, rx: r * 0.42, rz: r * 0.18 },
      { y: -r * 0.55, rx: r * 0.28, rz: r * 0.14 },
    ], 10), head, color, { pos: [0, 0, -r * 0.35] });
  }
  if (style === "knot") {
    part(head, GEO.sphere, color, {
      pos: [0, r * 0.55, -r * 0.55],
      scale: [r * 0.42, r * 0.38, r * 0.4],
    });
  }
  if (style === "tuft") {
    part(head, GEO.sphere, color, {
      pos: [0, r * 1.25, 0.02],
      scale: [0.045, 0.09, 0.04],
    });
    part(head, GEO.sphere, color, {
      pos: [0.06, r * 1.12, 0],
      scale: [0.035, 0.07, 0.03],
    });
  }
}

function addHat(head, spec, cloth, trim, own, part) {
  const r = (BUILD[spec.build] || BUILD.sturdy).headR;
  if (spec.hat === "none") return;
  if (spec.hat === "cap" || spec.hat === "wide") {
    const brim = spec.hat === "wide" ? r * 1.15 : r * 0.78;
    own(loft([
      { y: r * 1.12, rx: r * 0.48, rz: r * 0.36 },
      { y: r * 1.28, rx: r * 0.4, rz: r * 0.3 },
      { y: r * 1.36, rx: r * 0.14, rz: r * 0.1 },
    ], 12), head, cloth, { thickness: 0.012 });
    own(loft([
      { y: r * 1.1, rx: brim * 0.25, rz: brim * 0.12 },
      { y: r * 1.14, rx: brim, rz: brim * 0.42 },
      { y: r * 1.18, rx: brim * 0.2, rz: brim * 0.1 },
    ], 14), head, cloth, { thickness: 0.01 });
  } else {
    part(head, GEO.sphere, spec.hat === "wrap" ? trim : cloth, {
      pos: [0, r * 0.85, 0],
      scale: [r * 0.78, 0.03, r * 0.7],
      thickness: 0.01,
    });
  }
}
