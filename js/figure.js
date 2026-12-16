import * as THREE from "../vendor/three/three.module.js";
import { CLOTH, EYE, HAIR, PALETTE, SKIN } from "./palette.js";
import { GEO, makeToon, outlineMaterial, taperedBox } from "./materials.js";
import { sampleClip } from "./anim.js";

const BUILD = {
  lean: {
    hipY: 1.02,
    shoulderW: 0.38,
    waistW: 0.28,
    chestD: 0.18,
    waistD: 0.15,
    torsoH: 0.52,
    thighLen: 0.46,
    shinLen: 0.44,
    thighR: 0.07,
    shinR: 0.055,
    armLen: 0.36,
    foreLen: 0.34,
    armR: 0.05,
    foreR: 0.042,
    headR: 0.155,
    hand: 0.92,
    hipGap: 0.1,
  },
  sturdy: {
    hipY: 0.98,
    shoulderW: 0.5,
    waistW: 0.34,
    chestD: 0.22,
    waistD: 0.18,
    torsoH: 0.5,
    thighLen: 0.42,
    shinLen: 0.4,
    thighR: 0.09,
    shinR: 0.07,
    armLen: 0.34,
    foreLen: 0.3,
    armR: 0.062,
    foreR: 0.05,
    headR: 0.172,
    hand: 1.08,
    hipGap: 0.12,
  },
  broad: {
    hipY: 0.94,
    shoulderW: 0.62,
    waistW: 0.42,
    chestD: 0.26,
    waistD: 0.22,
    torsoH: 0.46,
    thighLen: 0.4,
    shinLen: 0.36,
    thighR: 0.115,
    shinR: 0.09,
    armLen: 0.32,
    foreLen: 0.28,
    armR: 0.078,
    foreR: 0.062,
    headR: 0.186,
    hand: 1.22,
    hipGap: 0.15,
  },
};

const FLASH = new THREE.Color(PALETTE.flash);

function limb(radiusTop, radiusBottom, height) {
  return new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 8);
}

export function createFigure(spec) {
  const b = BUILD[spec.build] || BUILD.sturdy;
  const skin = SKIN[spec.skin] || SKIN.amber;
  const cloth = CLOTH[spec.cloth] || CLOTH.brick;
  const trim = CLOTH[spec.trim] || CLOTH.bone;
  const hairColor = HAIR[spec.hairColor] || HAIR.soot;
  const eyeColor = EYE[spec.eyeColor] || EYE.indigo;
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
    if (opts.outline !== false) {
      const hull = new THREE.Mesh(geo, outlineMaterial);
      hull.scale.setScalar(opts.shell || 1.1);
      hull.renderOrder = 0;
      mesh.renderOrder = 1;
      mesh.add(hull);
    }
    parent.add(mesh);
    skinned.push(mesh);
    return mesh;
  }

  const hips = bone(motion, "hips", 0, b.hipY, 0);
  const torso = bone(hips, "torso", 0, 0, 0);

  const torsoGeo = taperedBox(b.shoulderW, b.waistW, b.chestD, b.waistD, b.torsoH);
  owned.push(torsoGeo);
  part(torso, torsoGeo, shirt);

  const pelvisColor = spec.legs === "shorts" || spec.legs === "trousers" ? cloth : skin;
  part(hips, GEO.box, pelvisColor, {
    pos: [0, -0.02, 0],
    scale: [b.waistW * 0.96, 0.16, b.waistD * 0.98],
  });

  const neckGeo = limb(b.headR * 0.34, b.headR * 0.42, 0.08);
  owned.push(neckGeo);
  part(torso, neckGeo, skin, { pos: [0, b.torsoH + 0.03, 0] });

  if (spec.top === "vest") {
    const panelY = b.torsoH * 0.56;
    const panelZ = b.chestD * 0.42;
    part(torso, GEO.box, cloth, {
      pos: [-b.shoulderW * 0.2, panelY, panelZ],
      scale: [b.shoulderW * 0.3, b.torsoH * 0.62, 0.045],
    });
    part(torso, GEO.box, cloth, {
      pos: [b.shoulderW * 0.2, panelY, panelZ],
      scale: [b.shoulderW * 0.3, b.torsoH * 0.62, 0.045],
    });
  }

  if (spec.top === "sash") {
    part(torso, GEO.box, cloth, {
      pos: [0, b.torsoH * 0.52, b.chestD * 0.48],
      rot: [0, 0, 0.62],
      scale: [b.shoulderW * 0.92, 0.085, 0.05],
    });
  }

  if (spec.top === "jacket") {
    part(torso, GEO.box, trim, {
      pos: [0, b.torsoH * 0.97, b.chestD * 0.12],
      scale: [b.shoulderW * 0.22, 0.04, b.chestD * 0.5],
    });
    part(torso, GEO.box, trim, {
      pos: [-b.shoulderW * 0.1, b.torsoH * 0.78, b.chestD * 0.5],
      rot: [0, 0, 0.45],
      scale: [0.055, 0.16, 0.03],
    });
    part(torso, GEO.box, trim, {
      pos: [b.shoulderW * 0.1, b.torsoH * 0.78, b.chestD * 0.5],
      rot: [0, 0, -0.45],
      scale: [0.055, 0.16, 0.03],
    });
    for (let i = 0; i < 3; i += 1) {
      part(torso, GEO.sphere, PALETTE.bone, {
        pos: [0.045, b.torsoH * (0.72 - i * 0.16), b.chestD * 0.52],
        scale: [0.022, 0.022, 0.018],
        outline: false,
      });
    }
  }

  if (spec.top === "tunic") {
    part(torso, GEO.box, trim, {
      pos: [0, b.torsoH * 0.93, 0],
      scale: [b.shoulderW * 0.34, 0.05, b.chestD * 0.7],
    });
  }

  if (spec.accessory === "belt") {
    part(hips, GEO.box, PALETTE.soot, {
      pos: [0, 0.05, 0],
      scale: [b.waistW + 0.05, 0.055, b.waistD + 0.05],
    });
    part(hips, GEO.box, PALETTE.saffron, {
      pos: [0, 0.05, b.waistD * 0.55],
      scale: [0.07, 0.06, 0.03],
      outline: false,
    });
  }

  if (spec.accessory === "scarf") {
    part(torso, GEO.box, trim, {
      pos: [0, b.torsoH - 0.01, b.chestD * 0.42],
      scale: [b.shoulderW * 0.42, 0.06, 0.06],
    });
    part(torso, GEO.box, trim, {
      pos: [0.06, b.torsoH * 0.7, b.chestD * 0.5],
      rot: [0.15, 0, 0.08],
      scale: [0.07, b.torsoH * 0.42, 0.035],
    });
  }

  const head = bone(torso, "head", 0, b.torsoH + 0.06, 0);
  const headY = b.headR * 0.78;
  part(head, GEO.sphere, skin, {
    pos: [0, headY, 0],
    scale: [b.headR * 0.98, b.headR * 1.06, b.headR * 0.96],
  });
  part(head, GEO.box, skin, {
    pos: [0, b.headR * 0.28, b.headR * 0.22],
    scale: [b.headR * 1.2, b.headR * 0.62, b.headR * 0.78],
  });
  part(head, GEO.sphere, skin, {
    pos: [b.headR * 0.98, headY, 0],
    scale: [0.045, 0.075, 0.04],
  });
  part(head, GEO.sphere, skin, {
    pos: [-b.headR * 0.98, headY, 0],
    scale: [0.045, 0.075, 0.04],
  });

  addFace(head, spec, b, headY, eyeColor, part, eyePivots);
  addHair(head, spec, b, headY, hairColor, part, owned);
  addHat(head, spec, b, headY, cloth, trim, part, owned);

  if (spec.accessory === "earring") {
    part(head, GEO.sphere, PALETTE.saffron, {
      pos: [-b.headR * 1.08, headY - 0.04, 0.02],
      scale: [0.028, 0.028, 0.028],
      outline: false,
    });
  }

  const upperColor = spec.top === "jacket" || spec.top === "tunic" ? cloth : skin;
  const foreColor = spec.top === "jacket" ? cloth : skin;

  function buildArm(side) {
    const sign = side === "L" ? 1 : -1;
    const arm = bone(torso, side === "L" ? "armL" : "armR", sign * b.shoulderW * 0.46, b.torsoH - 0.03, 0);
    const upperGeo = limb(b.armR * 0.92, b.armR, b.armLen);
    owned.push(upperGeo);
    part(arm, upperGeo, upperColor, { pos: [0, -b.armLen / 2, 0] });
    if (spec.top === "jacket") {
      part(arm, GEO.sphere, cloth, {
        pos: [0, -0.02, 0],
        scale: [b.armR * 1.35, b.armR * 1.15, b.armR * 1.35],
      });
    }
    const elbow = bone(arm, side === "L" ? "elbowL" : "elbowR", 0, -b.armLen, 0);
    const foreGeo = limb(b.foreR * 1.05, b.foreR * 0.9, b.foreLen);
    owned.push(foreGeo);
    part(elbow, foreGeo, foreColor, { pos: [0, -b.foreLen / 2, 0] });
    if (spec.accessory === "wraps") {
      part(elbow, GEO.box, trim, {
        pos: [0, -b.foreLen * 0.32, 0],
        scale: [b.foreR * 2.5, 0.04, b.foreR * 2.5],
      });
      part(elbow, GEO.box, trim, {
        pos: [0, -b.foreLen * 0.62, 0],
        scale: [b.foreR * 2.5, 0.04, b.foreR * 2.5],
      });
    }
    if (spec.top === "jacket") {
      part(elbow, GEO.box, trim, {
        pos: [0, -b.foreLen * 0.86, 0],
        scale: [b.foreR * 2.3, 0.045, b.foreR * 2.3],
      });
    }
    const wrist = bone(elbow, side === "L" ? "wristL" : "wristR", 0, -b.foreLen, 0);
    buildHand(wrist, sign, skin, b, part);
    return wrist;
  }

  const wristL = buildArm("L");
  const wristR = buildArm("R");
  void wristL;

  function buildLeg(side) {
    const sign = side === "L" ? 1 : -1;
    const leg = bone(hips, side === "L" ? "legL" : "legR", sign * b.hipGap, 0, 0);
    const thighColor = spec.legs === "wraps" ? skin : cloth;
    const thighGeo = limb(b.thighR, b.thighR * 0.82, b.thighLen);
    owned.push(thighGeo);
    part(leg, thighGeo, thighColor, { pos: [0, -b.thighLen / 2, 0] });
    const knee = bone(leg, side === "L" ? "kneeL" : "kneeR", 0, -b.thighLen, 0);
    let shinColor = skin;
    if (spec.legs === "trousers") shinColor = cloth;
    const shinGeo = limb(b.shinR, b.shinR * 0.78, b.shinLen);
    owned.push(shinGeo);
    part(knee, shinGeo, shinColor, { pos: [0, -b.shinLen / 2, 0] });
    if (spec.legs === "wraps") {
      part(knee, GEO.box, cloth, {
        pos: [0, -b.shinLen * 0.28, 0],
        scale: [b.shinR * 2.4, 0.045, b.shinR * 2.4],
      });
      part(knee, GEO.box, cloth, {
        pos: [0, -b.shinLen * 0.55, 0],
        scale: [b.shinR * 2.4, 0.045, b.shinR * 2.4],
      });
    }
    if (spec.legs === "shorts") {
      part(leg, GEO.box, trim, {
        pos: [0, -b.thighLen * 0.78, 0],
        scale: [b.thighR * 2.3, 0.045, b.thighR * 2.3],
      });
    }
    const ankle = bone(knee, side === "L" ? "ankleL" : "ankleR", 0, -b.shinLen, 0);
    const ankleDrop = b.hipY - b.thighLen - b.shinLen;
    const bootH = Math.max(0.16, ankleDrop + 0.04);
    const bootCenter = -ankleDrop + bootH / 2;
    part(ankle, GEO.box, PALETTE.soot, {
      pos: [0, bootCenter - 0.01, 0.03],
      scale: [0.13 + b.thighR * 0.35, bootH, 0.24],
    });
    part(ankle, GEO.box, PALETTE.umber, {
      pos: [0, bootCenter - bootH * 0.22, 0.13],
      scale: [0.135 + b.thighR * 0.35, bootH * 0.38, 0.1],
    });
  }

  buildLeg("L");
  buildLeg("R");

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.34 + b.waistW * 0.25, 20),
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
  const anim = {
    name: "",
    time: 0,
    clip: null,
    blend: 1,
    fromBones: null,
    fromRoot: null,
  };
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
      blinkIn = 0.12;
      blinkWait = 2.2 + Math.random() * 3.2;
    }
    if (blinkIn > 0) {
      blinkIn -= dt;
      const shut = blinkIn > 0.05 ? 0.12 : 1;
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
    });
    for (const geo of owned) geo.dispose();
  }

  return {
    root,
    motion,
    bones,
    handR: wristR,
    get weapon() {
      return weapon;
    },
    set weapon(value) {
      weapon = value;
    },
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

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function addFace(head, spec, b, headY, eyeColor, part, eyePivots) {
  const spread = spec.eyes === "wide" ? 0.075 : spec.eyes === "narrow" ? 0.052 : 0.062;
  const eyeScale = {
    round: [0.042, 0.046, 0.028],
    narrow: [0.046, 0.026, 0.026],
    wide: [0.052, 0.048, 0.03],
  }[spec.eyes];
  const eyeY = headY + (spec.eyes === "wide" ? 0.02 : 0.012);
  const eyeZ = b.headR * 0.9;

  for (const sign of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sign * spread * (b.headR / 0.17), eyeY, eyeZ);
    head.add(pivot);
    part(pivot, GEO.box, PALETTE.ink, {
      pos: [0, 0, -0.012],
      scale: [eyeScale[0] * 1.35, eyeScale[1] * 1.15, 0.02],
      outline: false,
    });
    part(pivot, GEO.sphere, PALETTE.bone, {
      pos: [0, 0, 0],
      scale: eyeScale,
      outline: false,
    });
    part(pivot, GEO.sphere, eyeColor, {
      pos: [sign * 0.006, -0.004, 0.02],
      scale: [eyeScale[0] * 0.48, eyeScale[1] * 0.5, 0.02],
      outline: false,
    });
    part(pivot, GEO.sphere, PALETTE.ink, {
      pos: [sign * 0.008, -0.004, 0.032],
      scale: [0.016, 0.018, 0.012],
      outline: false,
    });
    eyePivots.push(pivot);

    const browY = eyeY + (spec.brows === "thin" ? 0.055 : 0.06);
    const browThick = spec.brows === "heavy" ? 0.028 : spec.brows === "thin" ? 0.012 : 0.018;
    const browRot = spec.brows === "arched" ? -sign * 0.35 : spec.brows === "heavy" ? sign * 0.08 : 0;
    part(head, GEO.box, spec.hairColor ? HAIR[spec.hairColor] : PALETTE.ink, {
      pos: [sign * spread * (b.headR / 0.17), browY, eyeZ + 0.012],
      rot: [0, 0, browRot],
      scale: [eyeScale[0] * 1.35, browThick, 0.02],
      outline: false,
    });
  }

  const noseY = headY - 0.045;
  const noseZ = b.headR * 0.98;
  if (spec.nose === "button") {
    part(head, GEO.sphere, SKIN[spec.skin], {
      pos: [0, noseY, noseZ],
      scale: [0.035, 0.03, 0.04],
      outline: false,
    });
  } else if (spec.nose === "broad") {
    part(head, GEO.box, SKIN[spec.skin], {
      pos: [0, noseY - 0.01, noseZ],
      scale: [0.07, 0.045, 0.05],
      outline: false,
    });
  } else {
    part(head, GEO.cone, SKIN[spec.skin], {
      pos: [0, noseY, noseZ],
      rot: [Math.PI / 2, 0, 0],
      scale: [0.028, 0.07, 0.028],
      outline: false,
    });
  }

  const mouthY = headY - 0.11;
  const mouthW = spec.mouth === "stern" ? 0.09 : spec.mouth === "smirk" ? 0.075 : 0.07;
  const mouthRot = spec.mouth === "smirk" ? 0.22 : spec.mouth === "stern" ? 0 : 0;
  const mouthX = spec.mouth === "smirk" ? 0.01 : 0;
  part(head, GEO.box, PALETTE.wine, {
    pos: [mouthX, mouthY, b.headR * 0.86],
    rot: [0, 0, mouthRot],
    scale: [mouthW, spec.mouth === "stern" ? 0.012 : 0.016, 0.018],
    outline: false,
  });
}

function addHair(head, spec, b, headY, color, part, owned) {
  const style = spec.hairStyle;
  if (style === "shaved") return;
  const r = b.headR;
  if (style === "crop" || style === "sweep" || style === "tuft" || style === "knot") {
    part(head, GEO.sphere, color, {
      pos: [0, headY + r * 0.42, -0.01],
      scale: [r * 1.08, r * 0.62, r * 1.05],
    });
  }
  if (style === "sweep") {
    part(head, GEO.box, color, {
      pos: [r * 0.55, headY + r * 0.35, r * 0.15],
      rot: [0.2, 0.2, -0.7],
      scale: [r * 0.95, r * 0.28, r * 0.42],
    });
  }
  if (style === "tuft") {
    for (const [x, z, tilt] of [[-0.04, 0.02, 0.2], [0.05, 0.01, -0.15], [0, -0.02, 0]]) {
      part(head, GEO.cone, color, {
        pos: [x, headY + r * 1.05, z],
        rot: [tilt, 0, x * 4],
        scale: [0.035, 0.11, 0.035],
      });
    }
  }
  if (style === "knot") {
    part(head, GEO.sphere, color, {
      pos: [0, headY + r * 0.15, -r * 0.95],
      scale: [r * 0.55, r * 0.5, r * 0.5],
    });
  }
  if (style === "long") {
    part(head, GEO.sphere, color, {
      pos: [0, headY + r * 0.45, -0.02],
      scale: [r * 1.12, r * 0.55, r * 1.08],
    });
    part(head, GEO.box, color, {
      pos: [0, headY - r * 0.55, -r * 0.72],
      scale: [r * 1.85, r * 2.15, r * 0.32],
    });
    part(head, GEO.box, color, {
      pos: [r * 0.85, headY - r * 0.15, r * 0.05],
      rot: [0, 0, 0.08],
      scale: [r * 0.28, r * 1.3, r * 0.4],
    });
    part(head, GEO.box, color, {
      pos: [-r * 0.85, headY - r * 0.15, r * 0.05],
      rot: [0, 0, -0.08],
      scale: [r * 0.28, r * 1.3, r * 0.4],
    });
  }
  void owned;
}

function addHat(head, spec, b, headY, cloth, trim, part, owned) {
  const r = b.headR;
  if (spec.hat === "none") return;
  if (spec.hat === "cap") {
    const crown = limb(r * 0.92, r * 1.02, 0.11);
    owned.push(crown);
    part(head, crown, cloth, { pos: [0, headY + r * 0.72, 0.01] });
    const brim = limb(r * 1.45, r * 1.45, 0.03);
    owned.push(brim);
    part(head, brim, cloth, {
      pos: [0, headY + r * 0.58, 0.05],
      rot: [0.18, 0, 0.04],
    });
  } else if (spec.hat === "wide") {
    const crown = limb(r * 0.78, r * 0.9, 0.16);
    owned.push(crown);
    part(head, crown, cloth, { pos: [0, headY + r * 0.85, 0] });
    const brim = limb(r * 2.15, r * 2.15, 0.028);
    owned.push(brim);
    part(head, brim, cloth, { pos: [0, headY + r * 0.68, 0] });
    part(head, GEO.box, trim, {
      pos: [0, headY + r * 0.62, r * 0.55],
      scale: [r * 1.4, 0.035, 0.03],
      outline: false,
    });
  } else if (spec.hat === "band" || spec.hat === "wrap") {
    const torus = new THREE.TorusGeometry(r * 1.02, spec.hat === "wrap" ? 0.028 : 0.016, 6, 16);
    owned.push(torus);
    part(head, torus, spec.hat === "wrap" ? trim : cloth, {
      pos: [0, headY + 0.01, 0],
      rot: [Math.PI / 2, 0, 0],
    });
    if (spec.hat === "wrap") {
      part(head, GEO.sphere, trim, {
        pos: [r * 0.85, headY + 0.02, r * 0.45],
        scale: [0.045, 0.04, 0.04],
      });
    }
  }
}

function buildHand(parent, sign, color, b, part) {
  const s = b.hand;
  const w = 0.155 * s;
  const h = 0.135 * s;
  const d = 0.125 * s;
  part(parent, GEO.box, color, {
    pos: [0, -h * 0.55, 0.012],
    scale: [w, h, d],
  });
  part(parent, GEO.box, color, {
    pos: [-sign * w * 0.42, -h * 0.18, 0.03],
    rot: [0.2, 0, sign * 0.55],
    scale: [0.055 * s, 0.095 * s, 0.055 * s],
  });
  part(parent, GEO.box, color, {
    pos: [0, -h * 0.2, d * 0.48],
    scale: [w * 0.82, 0.04 * s, 0.04 * s],
    outline: false,
  });
}
