/** Pose clips. Keys carry anticipation, a snap, then a settle. */

const BONES = ["hips", "torso", "head", "armL", "elbowL", "armR", "elbowR", "legL", "kneeL", "legR", "kneeR"];

function pose(partial, root) {
  const bones = {};
  for (const name of BONES) {
    const src = partial[name] || {};
    bones[name] = { x: src.x || 0, y: src.y || 0, z: src.z || 0 };
  }
  const r = root || {};
  return {
    bones,
    root: {
      x: r.x || 0,
      y: r.y || 0,
      z: r.z || 0,
      rx: r.rx || 0,
      ry: r.ry || 0,
      rz: r.rz || 0,
      sy: r.sy ?? 1,
    },
  };
}

function clip(duration, loop, rows) {
  return {
    duration,
    loop,
    keys: rows.map(([t, ease, partial, root]) => ({
      t,
      ease,
      ...pose(partial, root),
    })),
  };
}

function ease(type, u) {
  const t = Math.max(0, Math.min(1, u));
  if (type === "snap") {
    const c = 1.35;
    const p = t - 1;
    return 1 + (c + 1) * p * p * p + c * p * p;
  }
  if (type === "heavy") return t * t * t;
  if (type === "settle") return 1 - (1 - t) ** 3;
  return t * t * (3 - 2 * t);
}

function lerp(a, b, u) {
  return a + (b - a) * u;
}

function lerpBones(a, b, u) {
  const out = {};
  for (const name of BONES) {
    out[name] = {
      x: lerp(a[name].x, b[name].x, u),
      y: lerp(a[name].y, b[name].y, u),
      z: lerp(a[name].z, b[name].z, u),
    };
  }
  return out;
}

function lerpRoot(a, b, u) {
  return {
    x: lerp(a.x, b.x, u),
    y: lerp(a.y, b.y, u),
    z: lerp(a.z, b.z, u),
    rx: lerp(a.rx, b.rx, u),
    ry: lerp(a.ry, b.ry, u),
    rz: lerp(a.rz, b.rz, u),
    sy: lerp(a.sy, b.sy, u),
  };
}

export function sampleClip(current, time) {
  const keys = current.keys;
  const dur = current.duration;
  let t = time;
  if (current.loop) t = ((time % dur) + dur) % dur;
  else t = Math.max(0, Math.min(dur, time));

  let a = keys[0];
  let b = keys[keys.length - 1];
  if (t >= b.t) return { bones: b.bones, root: b.root };
  for (let i = 0; i < keys.length - 1; i += 1) {
    if (t >= keys[i].t && t <= keys[i + 1].t) {
      a = keys[i];
      b = keys[i + 1];
      break;
    }
  }
  const span = b.t - a.t || 1;
  const u = ease(b.ease || "smooth", (t - a.t) / span);
  return { bones: lerpBones(a.bones, b.bones, u), root: lerpRoot(a.root, b.root, u) };
}

const pistolIdleA = {
  hips: { z: 0.07 },
  torso: { x: 0.1, z: -0.07 },
  head: { x: 0.06, y: -0.05, z: 0.05 },
  armL: { x: -0.18, z: 0.1 },
  elbowL: { x: -0.55 },
  armR: { x: -0.22, z: -0.12 },
  elbowR: { x: -0.62 },
  legL: { x: -0.16, z: 0.05 },
  kneeL: { x: 0.32 },
  legR: { x: 0.04, z: -0.03 },
  kneeR: { x: 0.08 },
};

const pistolIdleB = {
  hips: { z: 0.07, y: 0.02 },
  torso: { x: 0.03, z: -0.07 },
  head: { x: 0.0, y: -0.05, z: 0.05 },
  armL: { x: -0.12, z: 0.12 },
  elbowL: { x: -0.42 },
  armR: { x: -0.16, z: -0.14 },
  elbowR: { x: -0.48 },
  legL: { x: -0.16, z: 0.05 },
  kneeL: { x: 0.32 },
  legR: { x: 0.04, z: -0.03 },
  kneeR: { x: 0.08 },
};

const swordIdle = {
  hips: { z: 0.05 },
  torso: { x: 0.08, y: 0.12, z: -0.05 },
  head: { x: -0.02, y: -0.08 },
  armL: { x: -0.35, z: 0.18 },
  elbowL: { x: -0.5 },
  armR: { x: -2.35, z: -0.15 },
  elbowR: { x: -0.25 },
  legL: { x: -0.12, z: 0.05 },
  kneeL: { x: 0.22 },
  legR: { x: 0.06, z: -0.04 },
  kneeR: { x: 0.1 },
};

const fistIdle = {
  hips: { z: 0.06 },
  torso: { x: 0.16, y: 0.1, z: -0.05 },
  head: { x: -0.04, y: -0.06 },
  armL: { x: -1.15, z: 0.28 },
  elbowL: { x: -1.25 },
  armR: { x: -1.22, z: -0.32 },
  elbowR: { x: -1.2 },
  legL: { x: -0.14, z: 0.08 },
  kneeL: { x: 0.26 },
  legR: { x: 0.1, z: -0.08 },
  kneeR: { x: 0.18 },
};

const pistolBook = {
  idle: clip(2.4, true, [
    [0, "smooth", pistolIdleA],
    [1.2, "smooth", pistolIdleB],
    [2.4, "smooth", pistolIdleA],
  ]),
  twitch: clip(0.32, false, [
    [0, "smooth", pistolIdleA],
    [0.1, "snap", { ...pistolIdleA, armR: { x: -0.35, z: -0.28 }, elbowR: { x: -0.45 }, torso: { x: 0.02, y: -0.08 } }],
    [0.32, "settle", pistolIdleA],
  ]),
  draw: clip(0.42, false, [
    [0, "smooth", pistolIdleA],
    [0.07, "heavy", { torso: { x: 0.16 }, head: { x: 0.1 }, armR: { x: 0.28, z: -0.08 }, elbowR: { x: -0.5 }, armL: { x: 0.2, z: 0.3 } }, { sy: 0.96 }],
    [0.16, "snap", { torso: { x: 0.02, y: -0.2 }, head: { x: -0.06, y: -0.12 }, armR: { x: -1.48, z: -0.12 }, elbowR: { x: -0.18 }, armL: { x: -0.2, z: 0.35 } }],
    [0.42, "settle", { torso: { x: 0.04, y: -0.12 }, head: { x: -0.04, y: -0.1 }, armR: { x: -1.42, z: -0.1 }, elbowR: { x: -0.22 }, armL: { x: -0.15, z: 0.32 } }],
  ]),
  foul: clip(0.7, false, [
    [0, "smooth", pistolIdleA],
    [0.08, "snap", { torso: { y: -0.25 }, armR: { x: -1.2, z: -0.2 }, elbowR: { x: -0.4 }, head: { x: -0.1 } }],
    [0.7, "settle", { torso: { x: 0.2, y: 0.15 }, head: { x: 0.22 }, armR: { x: 0.3, z: -0.15 }, elbowR: { x: -0.2 } }, { sy: 0.97 }],
  ]),
  hit: clip(0.55, false, [
    [0, "snap", { torso: { x: -0.35, y: 0.2 }, head: { x: -0.45 }, armR: { x: -0.4, z: -0.5 }, armL: { x: -0.3, z: 0.4 } }, { z: -0.25 }],
    [0.55, "settle", { torso: { x: -0.12 }, head: { x: -0.1 }, armR: { x: 0.15, z: -0.2 }, armL: { x: 0.1, z: 0.2 } }, { z: -0.05 }],
  ]),
  ko: clip(0.8, false, [
    [0, "heavy", { torso: { x: -0.2 }, head: { x: -0.2 } }, { sy: 0.94 }],
    [0.8, "settle", { torso: { x: -0.1 }, armL: { z: 0.8 }, armR: { z: -0.8 }, head: { x: -0.3 } }, { rx: 1.15, y: -0.35 }],
  ]),
  win: clip(0.55, false, [
    [0, "heavy", pistolIdleA, { sy: 0.94 }],
    [0.18, "snap", { torso: { x: -0.08 }, armR: { x: -2.7, z: -0.15 }, elbowR: { x: -0.1 }, head: { x: -0.12 } }, { y: 0.08 }],
    [0.55, "settle", { torso: { x: -0.04 }, armR: { x: -2.55, z: -0.12 }, elbowR: { x: -0.15 }, head: { x: -0.08 } }],
  ]),
};

const swordBook = {
  idle: clip(2.2, true, [
    [0, "smooth", swordIdle],
    [1.1, "smooth", { ...swordIdle, torso: { x: 0.06, y: 0.32 }, head: { x: -0.02, y: -0.16 }, hips: { y: 0.04 } }],
    [2.2, "smooth", swordIdle],
  ]),
  light: clip(0.58, false, [
    [0, "smooth", swordIdle],
    [0.16, "heavy", {
      torso: { x: 0.16, y: -0.35 },
      head: { y: 0.1 },
      armR: { x: -0.55, z: -0.85 },
      elbowR: { x: -1.15 },
      armL: { x: -0.2, z: 0.7 },
    }, { z: -0.08, sy: 0.96 }],
    [0.26, "snap", {
      torso: { x: 0.02, y: 0.85 },
      head: { y: -0.25 },
      armR: { x: -1.15, z: 0.35 },
      elbowR: { x: -0.25 },
      armL: { x: -0.6, z: 0.2 },
    }, { z: 0.22 }],
    [0.4, "settle", {
      torso: { y: 0.55 },
      armR: { x: -0.9, z: 0.15 },
      elbowR: { x: -0.4 },
    }, { z: 0.08 }],
    [0.58, "settle", swordIdle],
  ]),
  heavy: clip(0.88, false, [
    [0, "smooth", swordIdle],
    [0.34, "heavy", {
      torso: { x: -0.25, y: -0.45 },
      head: { x: -0.2 },
      armR: { x: -2.35, z: -0.25 },
      elbowR: { x: -0.35 },
      armL: { x: -0.3, z: 0.8 },
    }, { z: -0.12, sy: 0.93 }],
    [0.48, "snap", {
      torso: { x: 0.35, y: 0.7 },
      head: { x: 0.15 },
      armR: { x: -0.35, z: -0.2 },
      elbowR: { x: -0.2 },
    }, { z: 0.28, sy: 1.04 }],
    [0.66, "settle", {
      torso: { x: 0.2, y: 0.4 },
      armR: { x: -0.55, z: -0.25 },
      elbowR: { x: -0.45 },
    }, { z: 0.1 }],
    [0.88, "settle", swordIdle],
  ]),
  block: clip(0.6, true, [
    [0, "smooth", {
      torso: { x: 0.08, y: 0.1 },
      head: { x: 0.06, y: -0.1 },
      armR: { x: -1.15, z: -0.15 },
      elbowR: { x: -0.9 },
      armL: { x: -1.05, z: 0.2 },
      elbowL: { x: -0.85 },
      legL: { z: 0.08 },
      legR: { z: -0.08 },
    }],
    [0.3, "smooth", {
      torso: { x: 0.12, y: 0.14 },
      armR: { x: -1.2, z: -0.18 },
      elbowR: { x: -0.95 },
      armL: { x: -1.1, z: 0.22 },
      elbowL: { x: -0.9 },
    }],
    [0.6, "smooth", {
      torso: { x: 0.08, y: 0.1 },
      armR: { x: -1.15, z: -0.15 },
      elbowR: { x: -0.9 },
      armL: { x: -1.05, z: 0.2 },
      elbowL: { x: -0.85 },
    }],
  ]),
  dodge: clip(0.42, false, [
    [0, "smooth", swordIdle],
    [0.06, "heavy", { torso: { x: 0.22 }, head: { x: 0.1 } }, { sy: 0.9, z: 0.02 }],
    [0.16, "snap", { torso: { x: -0.15, y: 0.2 }, armL: { z: 0.8 }, armR: { z: -0.7 } }, { y: 0.22, z: -0.42, sy: 1.06 }],
    [0.3, "settle", swordIdle, { y: 0.02, z: -0.16, sy: 0.9 }],
    [0.42, "settle", swordIdle],
  ]),
  hit: clip(0.46, false, [
    [0, "snap", { torso: { x: -0.4, y: -0.3 }, head: { x: -0.5 }, armR: { x: -0.4, z: -0.7 }, armL: { x: -0.2, z: 0.6 } }, { z: -0.28 }],
    [0.46, "settle", swordIdle, { z: -0.04 }],
  ]),
  ko: clip(0.85, false, [
    [0, "heavy", swordIdle, { sy: 0.92 }],
    [0.85, "settle", { torso: { x: -0.15 }, armL: { z: 1 }, armR: { z: -1 }, head: { x: -0.4 } }, { rx: 1.2, y: -0.38 }],
  ]),
  win: clip(0.6, false, [
    [0, "heavy", swordIdle, { sy: 0.94 }],
    [0.2, "snap", { torso: { x: -0.1 }, armR: { x: -2.6, z: -0.2 }, elbowR: { x: -0.15 }, head: { x: -0.15 } }, { y: 0.1 }],
    [0.6, "settle", { armR: { x: -2.45, z: -0.15 }, elbowR: { x: -0.2 }, head: { x: -0.08 }, torso: { y: 0.1 } }],
  ]),
};

const fistBook = {
  idle: clip(1.8, true, [
    [0, "smooth", fistIdle],
    [0.9, "smooth", { ...fistIdle, torso: { x: 0.1, y: 0.16 }, armL: { x: -1.18, z: 0.46 }, armR: { x: -1.22, z: -0.5 }, hips: { y: -0.03 } }],
    [1.8, "smooth", fistIdle],
  ]),
  light: clip(0.38, false, [
    [0, "smooth", fistIdle],
    [0.08, "heavy", {
      torso: { x: 0.18, y: -0.2 },
      armR: { x: -0.7, z: -0.55 },
      elbowR: { x: -1.7 },
      armL: { x: -1.3, z: 0.5 },
      elbowL: { x: -1.3 },
    }, { z: -0.04, sy: 0.96 }],
    [0.16, "snap", {
      torso: { x: 0.06, y: 0.45 },
      armR: { x: -1.45, z: -0.15 },
      elbowR: { x: -0.25 },
      head: { y: -0.1 },
    }, { z: 0.2 }],
    [0.38, "settle", fistIdle],
  ]),
  heavy: clip(0.66, false, [
    [0, "smooth", fistIdle],
    [0.2, "heavy", {
      torso: { x: 0.05, y: -0.35 },
      armL: { x: -0.4, z: 0.3 },
      armR: { x: -0.35, z: -0.2 },
      legR: { x: -0.9, z: -0.1 },
      kneeR: { x: 1.15 },
    }, { z: -0.06, sy: 0.92 }],
    [0.32, "snap", {
      torso: { x: 0.12, y: 0.4 },
      legR: { x: -1.7, z: -0.05 },
      kneeR: { x: 0.25 },
      armR: { x: -0.8, z: -0.4 },
      armL: { x: -0.9, z: 0.45 },
    }, { z: 0.26, sy: 1.05 }],
    [0.48, "settle", {
      legR: { x: -0.6, z: -0.1 },
      kneeR: { x: 0.7 },
      torso: { y: 0.15 },
    }, { z: 0.08 }],
    [0.66, "settle", fistIdle],
  ]),
  block: clip(0.5, true, [
    [0, "smooth", {
      torso: { x: 0.16 },
      head: { x: 0.08 },
      armL: { x: -1.45, z: 0.25 },
      elbowL: { x: -1.15 },
      armR: { x: -1.5, z: -0.28 },
      elbowR: { x: -1.1 },
      legL: { z: 0.1 },
      legR: { z: -0.1 },
    }],
    [0.25, "smooth", {
      torso: { x: 0.2 },
      armL: { x: -1.5, z: 0.28 },
      elbowL: { x: -1.2 },
      armR: { x: -1.55, z: -0.3 },
      elbowR: { x: -1.15 },
    }],
    [0.5, "smooth", {
      torso: { x: 0.16 },
      armL: { x: -1.45, z: 0.25 },
      elbowL: { x: -1.15 },
      armR: { x: -1.5, z: -0.28 },
      elbowR: { x: -1.1 },
    }],
  ]),
  dodge: clip(0.37, false, [
    [0, "smooth", fistIdle],
    [0.05, "heavy", { torso: { x: 0.22, z: 0.08 } }, { sy: 0.9 }],
    [0.14, "snap", { torso: { x: -0.05, z: 0.35, y: -0.2 }, head: { z: -0.2 } }, { y: 0.16, z: -0.36, sy: 1.05 }],
    [0.26, "settle", fistIdle, { z: -0.12, sy: 0.92 }],
    [0.37, "settle", fistIdle],
  ]),
  hit: clip(0.4, false, [
    [0, "snap", { torso: { x: -0.32, y: -0.25 }, head: { x: -0.48 }, armL: { x: -0.4, z: 0.7 }, armR: { x: -0.45, z: -0.7 } }, { z: -0.22 }],
    [0.4, "settle", fistIdle, { z: -0.02 }],
  ]),
  ko: clip(0.8, false, [
    [0, "heavy", fistIdle, { sy: 0.9 }],
    [0.8, "settle", { armL: { z: 0.9 }, armR: { z: -0.9 }, head: { x: -0.35 }, torso: { x: -0.1 } }, { rx: 1.2, y: -0.36 }],
  ]),
  win: clip(0.55, false, [
    [0, "heavy", fistIdle, { sy: 0.94 }],
    [0.18, "snap", { torso: { x: -0.12 }, armR: { x: -2.65, z: -0.1 }, elbowR: { x: -0.15 }, armL: { x: -1.1, z: 0.4 }, elbowL: { x: -1.2 } }, { y: 0.12 }],
    [0.55, "settle", { armR: { x: -2.5, z: -0.12 }, elbowR: { x: -0.2 }, torso: { y: 0.05 }, head: { x: -0.1 } }],
  ]),
};

export function bookFor(kind) {
  if (kind === "pistols" || kind === "mark") return pistolBook;
  if (kind === "swords" || kind === "edge") return swordBook;
  return fistBook;
}
