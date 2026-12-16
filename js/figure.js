import * as THREE from "../vendor/three/three.module.js";
import { CLOTH, HAIR, PALETTE, SKIN } from "./palette.js";
import { GEO, addOutline, makeToon, outlineMaterial, taperedBox } from "./materials.js";
import { sampleClip } from "./anim.js";

const BUILD = {
  lean: {
    hipY: 1.0,
    shoulderW: 0.4,
    waistW: 0.3,
    chestD: 0.2,
    waistD: 0.16,
    torsoH: 0.48,
    thighLen: 0.42,
    shinLen: 0.4,
    thighR: 0.075,
    shinR: 0.058,
    armLen: 0.32,
    foreLen: 0.28,
    armR: 0.055,
    foreR: 0.046,
    headR: 0.2,
    hand: 1.15,
    hipGap: 0.1,
  },
  sturdy: {
    hipY: 0.96,
    shoulderW: 0.52,
    waistW: 0.36,
    chestD: 0.24,
    waistD: 0.2,
    torsoH: 0.46,
    thighLen: 0.4,
    shinLen: 0.36,
    thighR: 0.095,
    shinR: 0.072,
    armLen: 0.3,
    foreLen: 0.26,
    armR: 0.068,
    foreR: 0.055,
    headR: 0.22,
    hand: 1.3,
    hipGap: 0.12,
  },
  broad: {
    hipY: 0.92,
    shoulderW: 0.64,
    waistW: 0.44,
    chestD: 0.28,
    waistD: 0.24,
    torsoH: 0.44,
    thighLen: 0.36,
    shinLen: 0.34,
    thighR: 0.12,
    shinR: 0.09,
    armLen: 0.28,
    foreLen: 0.24,
    armR: 0.084,
    foreR: 0.068,
    headR: 0.24,
    hand: 1.45,
    hipGap: 0.15,
  },
};

const FLASH = new THREE.Color(PALETTE.flash);

function tube(radiusTop, radiusBottom, height) {
  return new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 12);
}

export function createFigure(spec) {
  const b = BUILD[spec.build] || BUILD.sturdy;
  const skin = SKIN[spec.skin] || SKIN.amber;
  const cloth = CLOTH[spec.cloth] || CLOTH.brick;
  const trim = CLOTH[spec.trim] || CLOTH.bone;
  const hairColor = HAIR[spec.hairColor] || HAIR.soot;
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
    if (opts.outline !== false) addOutline(mesh, opts.thickness ?? 0.03);
    parent.add(mesh);
    skinned.push(mesh);
    return mesh;
  }

  function ball(parent, color, radius, pos, thickness) {
    return part(parent, GEO.sphere, color, {
      pos,
      scale: [radius, radius, radius],
      thickness: thickness ?? 0.026,
    });
  }

  const hips = bone(motion, "hips", 0, b.hipY, 0);
  const torso = bone(hips, "torso", 0, 0, 0);

  const torsoGeo = taperedBox(b.shoulderW, b.waistW, b.chestD, b.waistD, b.torsoH);
  owned.push(torsoGeo);
  part(torso, torsoGeo, shirt, { thickness: 0.034 });

  const pelvisColor = spec.legs === "shorts" || spec.legs === "trousers" ? cloth : skin;
  ball(hips, pelvisColor, b.waistW * 0.42, [0, 0.02, 0]);

  const neckGeo = tube(b.headR * 0.28, b.headR * 0.34, 0.07);
  owned.push(neckGeo);
  part(torso, neckGeo, skin, { pos: [0, b.torsoH + 0.02, 0], thickness: 0.02 });

  ball(torso, shirt, b.armR * 1.35, [-b.shoulderW * 0.42, b.torsoH - 0.02, 0]);
  ball(torso, shirt, b.armR * 1.35, [b.shoulderW * 0.42, b.torsoH - 0.02, 0]);
  addScuffs(torso, b, spec, part);

  if (spec.top === "vest") {
    part(torso, GEO.sphere, cloth, {
      pos: [-b.shoulderW * 0.16, b.torsoH * 0.55, b.chestD * 0.32],
      scale: [b.shoulderW * 0.22, b.torsoH * 0.32, 0.06],
    });
    part(torso, GEO.sphere, cloth, {
      pos: [b.shoulderW * 0.16, b.torsoH * 0.55, b.chestD * 0.32],
      scale: [b.shoulderW * 0.22, b.torsoH * 0.32, 0.06],
    });
  }
  if (spec.top === "sash") {
    part(torso, GEO.box, cloth, {
      pos: [0, b.torsoH * 0.5, b.chestD * 0.42],
      rot: [0, 0, 0.7],
      scale: [b.shoulderW * 0.9, 0.07, 0.04],
    });
  }
  if (spec.top === "jacket" || spec.top === "tunic") {
    part(torso, GEO.box, trim, {
      pos: [0, b.torsoH * 0.96, b.chestD * 0.08],
      scale: [b.shoulderW * 0.28, 0.035, b.chestD * 0.45],
      thickness: 0.012,
    });
  }
  if (spec.accessory === "belt") {
    part(hips, GEO.box, PALETTE.soot, {
      pos: [0, 0.06, 0],
      scale: [b.waistW + 0.04, 0.045, b.waistD + 0.04],
    });
    part(hips, GEO.sphere, PALETTE.saffron, {
      pos: [0, 0.06, b.waistD * 0.55],
      scale: [0.035, 0.03, 0.02],
      thickness: 0.01,
    });
  }
  if (spec.accessory === "scarf") {
    part(torso, GEO.box, trim, {
      pos: [0, b.torsoH * 0.92, b.chestD * 0.28],
      scale: [b.shoulderW * 0.46, 0.05, 0.05],
    });
    part(torso, GEO.box, trim, {
      pos: [0.05, b.torsoH * 0.7, b.chestD * 0.36],
      scale: [0.06, b.torsoH * 0.36, 0.03],
    });
  }

  const head = bone(torso, "head", 0, b.torsoH + 0.05, 0);
  const headY = b.headR * 0.72;
  part(head, GEO.sphere, skin, {
    pos: [0, headY, 0],
    scale: [b.headR * 0.96, b.headR * 1.05, b.headR * 0.94],
    thickness: 0.032,
  });
  part(head, GEO.sphere, skin, {
    pos: [0, headY - b.headR * 0.42, b.headR * 0.18],
    scale: [b.headR * 0.62, b.headR * 0.42, b.headR * 0.48],
    thickness: 0.02,
  });
  ball(head, skin, 0.045, [b.headR * 0.92, headY, 0], 0.012);
  ball(head, skin, 0.045, [-b.headR * 0.92, headY, 0], 0.012);

  addFace(head, spec, b, headY, part, eyePivots);
  addHair(head, spec, b, headY, hairColor, part);
  addHat(head, spec, b, headY, cloth, trim, part, owned);

  if (spec.accessory === "earring") {
    ball(head, PALETTE.saffron, 0.022, [-b.headR * 1.02, headY - 0.04, 0.02], 0.008);
  }

  const upperColor = spec.top === "jacket" || spec.top === "tunic" ? cloth : skin;
  const foreColor = spec.top === "jacket" ? cloth : skin;

  function buildArm(side) {
    const sign = side === "L" ? 1 : -1;
    const arm = bone(torso, side === "L" ? "armL" : "armR", sign * b.shoulderW * 0.46, b.torsoH - 0.02, 0);
    ball(arm, upperColor, b.armR * 1.15, [0, -0.02, 0]);
    const upperGeo = tube(b.armR * 0.95, b.armR * 0.82, b.armLen * 0.78);
    owned.push(upperGeo);
    part(arm, upperGeo, upperColor, { pos: [0, -b.armLen * 0.48, 0] });
    const elbow = bone(arm, side === "L" ? "elbowL" : "elbowR", 0, -b.armLen, 0);
    ball(elbow, foreColor, b.foreR * 1.35, [0, 0, 0]);
    const foreGeo = tube(b.foreR * 1.05, b.foreR * 0.88, b.foreLen * 0.78);
    owned.push(foreGeo);
    part(elbow, foreGeo, foreColor, { pos: [0, -b.foreLen * 0.46, 0] });
    if (spec.accessory === "wraps") {
      part(elbow, GEO.box, trim, {
        pos: [0, -b.foreLen * 0.35, 0],
        scale: [b.foreR * 2.5, 0.035, b.foreR * 2.5],
        thickness: 0.01,
      });
    }
    const wrist = bone(elbow, side === "L" ? "wristL" : "wristR", 0, -b.foreLen, 0);
    ball(wrist, skin, b.foreR * 1.15, [0, 0, 0]);
    buildHand(wrist, sign, skin, b, part);
    return wrist;
  }

  const wristR = buildArm("R");
  buildArm("L");

  function buildLeg(side) {
    const sign = side === "L" ? 1 : -1;
    const leg = bone(hips, side === "L" ? "legL" : "legR", sign * b.hipGap, -0.02, 0);
    const thighColor = spec.legs === "wraps" ? skin : cloth;
    ball(leg, thighColor, b.thighR * 1.05, [0, -0.02, 0]);
    const thighGeo = tube(b.thighR, b.thighR * 0.78, b.thighLen * 0.8);
    owned.push(thighGeo);
    part(leg, thighGeo, thighColor, { pos: [0, -b.thighLen * 0.48, 0] });
    const knee = bone(leg, side === "L" ? "kneeL" : "kneeR", 0, -b.thighLen, 0);
    const shinColor = spec.legs === "trousers" ? cloth : skin;
    ball(knee, shinColor, b.shinR * 1.05, [0, 0, 0]);
    const shinGeo = tube(b.shinR, b.shinR * 0.75, b.shinLen * 0.78);
    owned.push(shinGeo);
    part(knee, shinGeo, shinColor, { pos: [0, -b.shinLen * 0.46, 0] });
    if (spec.legs === "wraps") {
      part(knee, GEO.box, cloth, {
        pos: [0, -b.shinLen * 0.4, 0],
        scale: [b.shinR * 2.6, 0.04, b.shinR * 2.6],
        thickness: 0.01,
      });
    }
    const ankle = bone(knee, side === "L" ? "ankleL" : "ankleR", 0, -b.shinLen, 0);
    const ankleDrop = b.hipY - b.thighLen - b.shinLen;
    const bootR = 0.07 + b.shinR * 0.35;
    part(ankle, GEO.sphere, PALETTE.soot, {
      pos: [0, -ankleDrop * 0.55, 0.04],
      scale: [bootR * 1.15, bootR * 0.7, bootR * 1.7],
      thickness: 0.022,
    });
    part(ankle, GEO.sphere, PALETTE.umber, {
      pos: [0, -ankleDrop * 0.45, 0.1],
      scale: [bootR * 0.9, bootR * 0.45, bootR * 0.7],
      thickness: 0.014,
    });
  }

  buildLeg("L");
  buildLeg("R");

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.32 + b.waistW * 0.28, 20),
    new THREE.MeshBasicMaterial({
      color: PALETTE.ink,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);
  owned.push(shadow.geometry);

  let book = null;
  let weapon = null;
  const anim = { name: "", time: 0, clip: null, blend: 1, fromBones: null, fromRoot: null };
  let blinkIn = 0;
  let blinkWait = 1.5 + Math.random() * 2;

  function snapshotBones() {
    const bonesOut = {};
    for (const name of Object.keys(bones)) {
      const r = bones[name].rotation;
      bonesOut[name] = { x: r.x, y: r.y, z: r.z };
    }
    return bonesOut;
  }

  function snapshotRoot() {
    return {
      x: motion.position.x,
      y: motion.position.y,
      z: motion.position.z,
      rx: motion.rotation.x,
      ry: motion.rotation.y,
      rz: motion.rotation.z,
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
      const prev = anim.fromBones ? anim.fromBones[name] : rot;
      if (!prev) continue;
      joint.rotation.x = prev.x + (rot.x - prev.x) * w;
      joint.rotation.y = prev.y + (rot.y - prev.y) * w;
      joint.rotation.z = prev.z + (rot.z - prev.z) * w;
    }
    const from = anim.fromRoot || sample.root;
    const r = sample.root;
    motion.position.set(
      from.x + (r.x - from.x) * w,
      from.y + (r.y - from.y) * w,
      from.z + (r.z - from.z) * w,
    );
    motion.rotation.set(
      from.rx + (r.rx - from.rx) * w,
      from.ry + (r.ry - from.ry) * w,
      from.rz + (r.rz - from.rz) * w,
    );
    const sy = from.sy + (r.sy - from.sy) * w;
    const sx = 1 + (1 - sy) * 0.45;
    motion.scale.set(sx, sy, sx);
  }

  function update(dt) {
    if (anim.clip) {
      anim.time += dt;
      anim.blend = Math.min(1, anim.blend + dt / 0.05);
      const sample = sampleClip(anim.clip, anim.time);
      applySample(sample, smooth(anim.blend));
      if (!anim.clip.loop && anim.name === "twitch" && anim.time >= anim.clip.duration) play("idle");
    }
    blinkWait -= dt;
    if (blinkWait <= 0 && blinkIn <= 0) {
      blinkIn = 0.1;
      blinkWait = 2.4 + Math.random() * 3;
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
    root,
    motion,
    bones,
    handR: wristR,
    get weapon() { return weapon; },
    set weapon(value) { weapon = value; },
    useBook(next) {
      book = next;
      play("idle");
    },
    play,
    update,
    flash,
    dispose,
  };
}

function addScuffs(torso, b, spec, part) {
  const seed = Array.from(spec.name || "x").reduce((n, ch) => n + ch.charCodeAt(0), 11);
  const spots = 2 + (seed % 3);
  for (let i = 0; i < spots; i += 1) {
    const x = (((seed * (i + 2) * 13) % 100) / 100 - 0.5) * b.shoulderW * 0.7;
    const y = b.torsoH * (0.25 + ((seed * (i + 5)) % 50) / 100);
    part(torso, GEO.sphere, PALETTE.ink, {
      pos: [x, y, b.chestD * 0.48],
      scale: [0.018 + (i % 2) * 0.01, 0.012, 0.01],
      thickness: 0.004,
    });
  }
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function addFace(head, spec, b, headY, part, eyePivots) {
  const spread = (spec.eyes === "wide" ? 0.078 : spec.eyes === "narrow" ? 0.055 : 0.066) * (b.headR / 0.2);
  const eyeW = spec.eyes === "wide" ? 0.034 : spec.eyes === "narrow" ? 0.03 : 0.026;
  const eyeH = spec.eyes === "narrow" ? 0.012 : spec.eyes === "wide" ? 0.02 : 0.018;
  const eyeY = headY + 0.02;
  const eyeZ = b.headR * 0.9;

  for (const sign of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sign * spread, eyeY, eyeZ);
    head.add(pivot);
    part(pivot, GEO.sphere, PALETTE.ink, {
      pos: [0, 0, 0],
      scale: [eyeW, eyeH, 0.012],
      thickness: 0.008,
    });
    eyePivots.push(pivot);

    const browY = eyeY + (spec.brows === "thin" ? 0.045 : 0.05);
    const browH = spec.brows === "heavy" ? 0.016 : spec.brows === "thin" ? 0.007 : 0.011;
    const browRot = spec.brows === "arched" ? -sign * 0.4 : spec.brows === "heavy" ? sign * 0.12 : 0;
    part(head, GEO.box, PALETTE.ink, {
      pos: [sign * spread, browY, eyeZ],
      rot: [0, 0, browRot],
      scale: [eyeW * 1.5, browH, 0.012],
      thickness: 0.006,
    });
  }

  const noseY = headY - 0.035;
  const noseZ = b.headR * 0.92;
  if (spec.nose === "broad") {
    part(head, GEO.sphere, SKIN[spec.skin], {
      pos: [0, noseY, noseZ],
      scale: [0.04, 0.025, 0.03],
      thickness: 0.008,
    });
  } else if (spec.nose === "straight") {
    part(head, GEO.sphere, SKIN[spec.skin], {
      pos: [0, noseY, noseZ],
      scale: [0.02, 0.04, 0.028],
      thickness: 0.008,
    });
  } else {
    part(head, GEO.sphere, SKIN[spec.skin], {
      pos: [0, noseY, noseZ],
      scale: [0.022, 0.018, 0.022],
      thickness: 0.006,
    });
  }

  const mouthY = headY - b.headR * 0.48;
  const mouthW = spec.mouth === "stern" ? 0.07 : spec.mouth === "smirk" ? 0.055 : 0.05;
  const mouthRot = spec.mouth === "smirk" ? 0.35 : spec.mouth === "stern" ? 0 : 0;
  part(head, GEO.box, PALETTE.ink, {
    pos: [spec.mouth === "smirk" ? 0.01 : 0, mouthY, b.headR * 0.78],
    rot: [0, 0, mouthRot],
    scale: [mouthW, 0.012, 0.012],
    thickness: 0.005,
  });
}

function addHair(head, spec, b, headY, color, part) {
  const style = spec.hairStyle;
  if (style === "shaved") return;
  const r = b.headR;
  part(head, GEO.sphere, color, {
    pos: [0, headY + r * 0.38, -0.01],
    scale: [r * 1.05, r * 0.58, r * 1.02],
    thickness: 0.026,
  });
  if (style === "sweep") {
    part(head, GEO.sphere, color, {
      pos: [r * 0.45, headY + r * 0.2, r * 0.25],
      scale: [r * 0.55, r * 0.22, r * 0.35],
    });
  }
  if (style === "tuft") {
    part(head, GEO.sphere, color, {
      pos: [0, headY + r * 0.95, 0],
      scale: [0.05, 0.09, 0.04],
    });
    part(head, GEO.sphere, color, {
      pos: [0.05, headY + r * 0.85, 0.02],
      scale: [0.04, 0.07, 0.035],
    });
  }
  if (style === "knot") {
    part(head, GEO.sphere, color, {
      pos: [0, headY + r * 0.15, -r * 0.85],
      scale: [r * 0.42, r * 0.4, r * 0.42],
    });
  }
  if (style === "long") {
    part(head, GEO.sphere, color, {
      pos: [0, headY - r * 0.35, -r * 0.55],
      scale: [r * 0.85, r * 0.9, r * 0.28],
    });
    part(head, GEO.sphere, color, {
      pos: [r * 0.72, headY - r * 0.05, 0.02],
      scale: [r * 0.18, r * 0.55, r * 0.22],
    });
    part(head, GEO.sphere, color, {
      pos: [-r * 0.72, headY - r * 0.05, 0.02],
      scale: [r * 0.18, r * 0.55, r * 0.22],
    });
  }
}

function addHat(head, spec, b, headY, cloth, trim, part, owned) {
  const r = b.headR;
  if (spec.hat === "none") return;
  if (spec.hat === "cap") {
    const crown = tube(r * 0.78, r * 0.9, 0.09);
    owned.push(crown);
    part(head, crown, cloth, { pos: [0, headY + r * 0.95, 0.01] });
    const brim = tube(r * 1.05, r * 1.15, 0.03);
    owned.push(brim);
    part(head, brim, cloth, { pos: [0, headY + r * 0.88, 0.05], rot: [0.22, 0, 0.04] });
  } else if (spec.hat === "wide") {
    const crown = tube(r * 0.62, r * 0.74, 0.12);
    owned.push(crown);
    part(head, crown, cloth, { pos: [0, headY + r * 1.05, 0] });
    const brim = tube(r * 1.45, r * 1.45, 0.035);
    owned.push(brim);
    part(head, brim, cloth, { pos: [0, headY + r * 0.96, 0] });
  } else if (spec.hat === "band" || spec.hat === "wrap") {
    const torus = new THREE.TorusGeometry(r * 0.98, spec.hat === "wrap" ? 0.028 : 0.016, 6, 16);
    owned.push(torus);
    part(head, torus, spec.hat === "wrap" ? trim : cloth, {
      pos: [0, headY + 0.02, 0],
      rot: [Math.PI / 2, 0, 0],
    });
  }
}

function buildHand(parent, sign, color, b, part) {
  const s = b.hand;
  part(parent, GEO.sphere, color, {
    pos: [0, -0.055 * s, 0.015],
    scale: [0.055 * s, 0.042 * s, 0.04 * s],
    thickness: 0.016,
  });
  part(parent, GEO.sphere, color, {
    pos: [-sign * 0.048 * s, -0.03 * s, 0.02],
    rot: [0.3, 0, sign * 0.9],
    scale: [0.022 * s, 0.036 * s, 0.02 * s],
    thickness: 0.01,
  });
  for (const x of [-0.026, 0, 0.026]) {
    part(parent, GEO.sphere, color, {
      pos: [x * s, -0.1 * s, 0.02],
      scale: [0.016 * s, 0.038 * s, 0.016 * s],
      thickness: 0.008,
    });
  }
}
