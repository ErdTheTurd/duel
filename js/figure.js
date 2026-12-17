import * as THREE from "../vendor/three/three.module.js";
import { GLTFLoader } from "../vendor/three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "../vendor/three/examples/jsm/utils/SkeletonUtils.js";
import { CLOTH, EYE, HAIR, PALETTE, SKIN, clothForSkin, pantsForSkin } from "./palette.js";
import { faceOutlineMaterial, inkMat, makeClothToon, makeFaceToon, makeFigureToon, outlineMaterial, paperMat } from "./materials.js";

const FLASH = new THREE.Color(PALETTE.flash);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const _bias = new THREE.Quaternion();

function markFlat(mat) {
  mat.userData.flat = true;
  return mat;
}
let template = null;

export async function loadFighter() {
  const loader = new GLTFLoader();
  template = await loader.loadAsync("art/fighter.glb");
  return template;
}

function clipKey(name) {
  const bar = name.lastIndexOf("|");
  return bar >= 0 ? name.slice(bar + 1) : name;
}

function materialFor(meshName, slotName, spec) {
  const skin = SKIN[spec.skin] || SKIN.amber;
  const cloth = CLOTH[clothForSkin(spec.skin, spec.cloth)] || CLOTH.clay;
  const pants = CLOTH[pantsForSkin(spec.skin)] || CLOTH.umber;
  const trim = CLOTH[spec.trim] || CLOTH.paper;
  const hair = HAIR[spec.hairColor] || HAIR.ink;
  if (meshName.startsWith("eyeWhite")) return markFlat(paperMat());
  if (meshName.startsWith("pupil")) return markFlat(new THREE.MeshBasicMaterial({ color: EYE[spec.eyeColor] || PALETTE.ink }));
  if (meshName.startsWith("brow") || meshName === "mouth") return markFlat(inkMat());
  if (meshName.startsWith("hair")) return makeFigureToon(hair);
  if (meshName === "collar") return makeClothToon(cloth);
  if (meshName === "boots" || meshName === "acc_belt" || meshName === "waistband") return makeClothToon(PALETTE.ink);
  if (meshName === "acc_earring") return makeFigureToon(PALETTE.clay);
  if (meshName.startsWith("buttons")) return makeClothToon(cloth);
  if (meshName === "hat_band" || meshName === "hat_wrap" || meshName === "top_sash" || meshName === "acc_scarf" || meshName === "acc_wraps") {
    return makeClothToon(trim);
  }
  if (meshName.startsWith("legs")) return makeClothToon(pants);
  if (meshName.startsWith("hat") || meshName.startsWith("top")) return makeClothToon(cloth);
  if (slotName === "Face") return makeFaceToon(skin);
  if (slotName === "Boot") return makeFigureToon(PALETTE.ink);
  if (slotName === "Cloth") return makeFigureToon(cloth);
  if (slotName === "Trim") return makeFigureToon(trim);
  if (slotName === "Hair") return makeFigureToon(hair);
  return makeFigureToon(skin);
}

function restyle(mesh, spec) {
  const slots = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const next = slots.map((slot) => materialFor(mesh.name, slot && slot.name, spec));
  mesh.material = next.length === 1 ? next[0] : next;
  const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  mesh.userData.slots = list;
}

function bakeMorphs(mesh, weights) {
  const geo = mesh.geometry.clone();
  const morphs = geo.morphAttributes.position;
  const dict = mesh.morphTargetDictionary;
  if (morphs && dict) {
    const pos = geo.getAttribute("position");
    const arr = pos.array;
    for (const [name, index] of Object.entries(dict)) {
      const weight = weights[name] || 0;
      const delta = morphs[index];
      if (!weight || !delta) continue;
      const src = delta.array;
      for (let i = 0; i < arr.length; i += 1) arr[i] += src[i] * weight;
    }
    pos.needsUpdate = true;
  }
  geo.morphAttributes = {};
  geo.computeVertexNormals();
  geo.userData.owned = true;
  mesh.geometry = geo;
  mesh.morphTargetInfluences = undefined;
  mesh.morphTargetDictionary = undefined;
}

function addSkinnedOutline(mesh, thickness, soft) {
  const geo = mesh.geometry.clone();
  const pos = geo.getAttribute("position");
  let nrm = geo.getAttribute("normal");
  if (!nrm) {
    geo.computeVertexNormals();
    nrm = geo.getAttribute("normal");
  }
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = Math.sin(x * 11.3 + y * 6.1 + z * 4.4) * 43758.5453;
    const wobble = 0.58 + 0.62 * (n - Math.floor(n));
    const w = thickness * wobble;
    pos.setXYZ(i, x + nrm.getX(i) * w, y + nrm.getY(i) * w, z + nrm.getZ(i) * w);
  }
  pos.needsUpdate = true;
  const skin = new THREE.SkinnedMesh(geo, soft ? faceOutlineMaterial : outlineMaterial);
  skin.bind(mesh.skeleton, mesh.bindMatrix);
  skin.position.copy(mesh.position);
  skin.quaternion.copy(mesh.quaternion);
  skin.scale.copy(mesh.scale);
  skin.frustumCulled = false;
  skin.renderOrder = soft ? 1 : 0;
  mesh.renderOrder = soft ? 3 : 2;
  skin.userData.outline = true;
  geo.userData.owned = true;
  mesh.parent.add(skin);
  return skin;
}

function gripOn(hand, elbow) {
  hand.updateWorldMatrix(true, false);
  elbow.updateWorldMatrix(true, false);
  const handPos = new THREE.Vector3();
  const elbowPos = new THREE.Vector3();
  hand.getWorldPosition(handPos);
  elbow.getWorldPosition(elbowPos);
  const along = handPos.sub(elbowPos);
  if (along.lengthSq() < 1e-8) along.set(1, 0, 0);
  along.normalize();
  const grip = new THREE.Group();
  grip.name = "grip";
  hand.add(grip);
  const inv = new THREE.Matrix4().copy(hand.matrixWorld).invert();
  const localAlong = along.clone().transformDirection(inv);
  const y = localAlong.negate();
  const up = new THREE.Vector3(0, 1, 0).transformDirection(inv);
  let x = new THREE.Vector3().crossVectors(up, y);
  if (x.lengthSq() < 1e-6) x = new THREE.Vector3(1, 0, 0).cross(y);
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  grip.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  // The palm is short. Keep the handle in the hand, short of the fingertips.
  grip.position.set(0, -0.02, 0.006);
  return grip;
}

function wanted(spec) {
  const names = new Set(["body", "boots", "waistband", "mouth", "eyeWhiteL", "eyeWhiteR", "pupilL", "pupilR", "browL", "browR"]);
  if (spec.hairStyle && spec.hairStyle !== "shaved") names.add(`hair_${spec.hairStyle}`);
  if (spec.hat && spec.hat !== "none") names.add(`hat_${spec.hat}`);
  if (spec.top === "sash") {
    names.add("top_tunic");
    names.add("top_sash");
    names.add("collar");
  } else if (spec.top) {
    names.add(`top_${spec.top}`);
    if (spec.top !== "sash") names.add("collar");
  }
  if (spec.legs) names.add(`legs_${spec.legs}`);
  if (spec.accessory && spec.accessory !== "none") names.add(`acc_${spec.accessory}`);
  if (spec.top === "tunic" || spec.top === "jacket" || spec.top === "vest") {
    names.add("buttons_0");
    names.add("buttons_1");
    names.add("buttons_2");
  }
  return names;
}

export function createFigure(spec) {
  if (!template) throw new Error("Fighter model is not loaded.");
  const root = cloneSkeleton(template.scene);
  root.name = "fighter";
  const names = wanted(spec);
  const weights = {
    lean: spec.build === "lean" ? 1 : 0,
    broad: spec.build === "broad" ? 1 : 0,
    nose_button: spec.nose === "button" ? 1 : 0,
    nose_broad: spec.nose === "broad" ? 1 : 0,
  };
  const skinned = [];
  const outlines = [];
  const eyes = [];
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const baseName = obj.name.replace(/_\d+$/, "");
    obj.visible = names.has(obj.name) || names.has(baseName);
    obj.frustumCulled = false;
    obj.castShadow = false;
    obj.receiveShadow = false;
    if (!obj.visible) return;
    const slotName = obj.material && obj.material.name;
    if (obj.isSkinnedMesh) bakeMorphs(obj, weights);
    restyle(obj, spec);
    skinned.push(obj);
    const feature = obj.name.startsWith("eye") || obj.name.startsWith("pupil") || obj.name.startsWith("brow") || obj.name === "mouth";
    if (feature) obj.renderOrder = 4;
    if (obj.isSkinnedMesh && !feature) {
      const facePart = slotName === "Face" || obj.name.endsWith("_2");
      outlines.push(addSkinnedOutline(obj, facePart ? 0.008 : 0.022, facePart));
    }
    if (obj.name.startsWith("eyeWhite") || obj.name.startsWith("pupil")) eyes.push(obj);
  });

  const eyeSpread = spec.eyes === "wide" ? 1.08 : spec.eyes === "narrow" ? 0.84 : 1;
  const eyeOpen = spec.eyes === "wide" ? 1.15 : spec.eyes === "narrow" ? 0.55 : 1;
  for (const eye of eyes) {
    eye.scale.x *= eyeSpread;
    eye.scale.y *= eyeOpen;
    eye.userData.baseScale = eye.scale.clone();
  }
  root.traverse((obj) => {
    if (!obj.name.startsWith("brow")) return;
    const sign = obj.name.endsWith("L") ? 1 : -1;
    if (spec.brows === "heavy") obj.scale.y *= 1.7;
    if (spec.brows === "thin") obj.scale.y *= 0.5;
    if (spec.brows === "arched") obj.rotation.z += -sign * 0.35;
  });
  const mouth = root.getObjectByName("mouth");
  if (mouth) {
    if (spec.mouth === "stern") {
      mouth.scale.x *= 1.25;
      mouth.scale.y *= 0.55;
      mouth.rotation.z = 0;
    } else if (spec.mouth === "neutral") {
      mouth.rotation.z = 0;
    }
  }

  const bones = {};
  root.traverse((obj) => {
    if (obj.isBone) bones[obj.name] = obj;
  });
  root.updateMatrixWorld(true);
  const handR = bones.handR ? gripOn(bones.handR, bones.elbowR || bones.armR) : root;

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 28),
    new THREE.MeshBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const clip of template.animations) {
    const key = clipKey(clip.name);
    const action = mixer.clipAction(clip);
    const looping = key.endsWith("idle") || key.endsWith("block") || key === "walk";
    action.setLoop(looping ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.clampWhenFinished = true;
    actions[key] = action;
  }

  let prefix = "pistol_";
  let current = null;
  let weapon = null;
  let blinkIn = 0;
  let blinkWait = 1.4 + Math.random() * 2.2;

  function play(name) {
    const next = actions[prefix + name] || actions[name];
    if (!next) return;
    if (current === next && next.loop === THREE.LoopRepeat) return;
    next.reset();
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (current && current !== next) current.crossFadeTo(next, 0.12, false);
    current = next;
  }

  function useBook(kind) {
    prefix = kind === "swords" ? "sword_" : kind === "pistols" || kind === "mark" ? "pistol_" : "fist_";
    current = null;
    play("idle");
  }

  function update(dt) {
    mixer.update(dt);
    const head = bones.head;
    if (head) {
      const yaw = root.rotation.y;
      const bias = yaw > 0.15 ? -0.42 : yaw < -0.15 ? 0.42 : 0;
      if (bias) head.quaternion.multiply(_bias.setFromAxisAngle(Y_AXIS, bias));
    }
    blinkWait -= dt;
    if (blinkWait <= 0 && blinkIn <= 0) {
      blinkIn = 0.1;
      blinkWait = 2.4 + Math.random() * 2.4;
    }
    if (blinkIn > 0) {
      blinkIn -= dt;
      const shut = blinkIn > 0.04 ? 0.16 : 1;
      for (const eye of eyes) eye.scale.y = eye.userData.baseScale.y * shut;
    }
  }

  function flash(amount) {
    const a = Math.max(0, Math.min(1, amount));
    for (const mesh of skinned) {
      const list = mesh.userData.slots || [];
      for (const mat of list) {
        if (!mat || !mat.color || mat.userData.flat) continue;
        if (!mat.userData.base) mat.userData.base = mat.color.clone();
        mat.color.copy(mat.userData.base);
        if (a > 0) mat.color.lerp(FLASH, a);
      }
    }
  }

  function dispose() {
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      const ownedMats = obj.userData.slots || (obj.userData.outline ? [obj.material] : []);
      for (const mat of ownedMats) {
        if (mat && mat !== outlineMaterial && mat !== faceOutlineMaterial) mat.dispose();
      }
      if (obj.geometry && obj.geometry.userData.owned) obj.geometry.dispose();
    });
    shadow.geometry.dispose();
    shadow.material.dispose();
  }

  return {
    root,
    bones,
    handR,
    get weapon() { return weapon; },
    set weapon(value) { weapon = value; },
    useBook,
    play,
    update,
    flash,
    dispose,
  };
}
