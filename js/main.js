import * as THREE from "../vendor/three/three.module.js";
import { applyPalette, PALETTE } from "./palette.js";
import { loadSave, writeSave } from "./storage.js";
import { cloneFigure, DEFAULT_FIGURE, randomFigure, sanitizeFigure, secondFigure } from "./cast.js";
import { attachInput, consumePress, endFrame } from "./input.js";
import { isMuted, setMute, sfx, toggleMute, unlockAudio } from "./audio.js";
import { createFigure, loadFighter } from "./figure.js";
import { disposeWeapon, flashWeapon, makePistol, makeSword } from "./weapons.js";
import { buildYard, disposeYard, skyFor } from "./yard.js";
import { createPistols } from "./pistols.js";
import { createBrawl } from "./brawl.js";
import {
  HINTS,
  MODE_LABEL,
  mountHud,
  renderCreator,
  renderResult,
  renderRules,
  renderSelect,
  renderTitle,
} from "./screens.js";

const canvas = document.querySelector("#view");
const ui = document.querySelector("#ui");
const boot = document.querySelector("#boot");

const save = loadSave();
setMute(save.mute);

const app = {
  screen: "title",
  save,
  yaw: -0.4,
  dragging: false,
  lastX: 0,
  hotseat: false,
  match: null,
  figures: [],
  yard: null,
  mode: null,
  hud: null,
  paused: false,
  lastSnap: null,
  look: new THREE.Vector3(0, 1.05, 0),
  baseCam: new THREE.Vector3(0.2, 1.45, 6.5),
  trauma: 0,
  fx: [],
  keysBound: false,
};

let renderer;
let scene;
let camera;
let hemi;
let keyLight;
let fill;

function bootFailed(message) {
  boot.hidden = false;
  boot.innerHTML = `<h1>Duel</h1><p>${message}</p>`;
}

function setupThree() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  } catch (error) {
    bootFailed("WebGL is required.");
    return false;
  }
  if (!renderer) {
    bootFailed("WebGL is required.");
    return false;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  hemi = new THREE.HemisphereLight(PALETTE.bone, PALETTE.umber, 0.62);
  keyLight = new THREE.DirectionalLight(PALETTE.bone, 1.7);
  keyLight.position.set(2.4, 6.2, 4.8);
  fill = new THREE.DirectionalLight(PALETTE.parchment, 0.85);
  fill.position.set(0.2, 1.8, 7);
  scene.add(hemi, keyLight, fill);
  window.addEventListener("resize", resize);
  resize();
  return true;
}

function resize() {
  const width = canvas.clientWidth || window.innerWidth;
  const height = canvas.clientHeight || window.innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
}

function paintGrain() {
  const grain = document.querySelector("#grain");
  const chip = document.createElement("canvas");
  chip.width = 128;
  chip.height = 128;
  const ctx = chip.getContext("2d");
  const image = ctx.createImageData(128, 128);
  for (let i = 0; i < image.data.length; i += 4) {
    const n = 170 + Math.random() * 80;
    image.data[i] = n;
    image.data[i + 1] = n - 8;
    image.data[i + 2] = n - 18;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  grain.style.backgroundImage = `url(${chip.toDataURL("image/png")})`;
}

function clearWorld() {
  for (const figure of app.figures) {
    disposeWeapon(figure.weapon);
    figure.dispose();
    scene.remove(figure.root);
  }
  app.figures = [];
  if (app.yard) {
    disposeYard(app.yard);
    scene.remove(app.yard);
    app.yard = null;
  }
  for (const item of app.fx) {
    if (item.mesh) {
      scene.remove(item.mesh);
      item.geo.dispose();
      item.mat.dispose();
    }
  }
  app.fx = [];
}

function setSky(kind) {
  const color = skyFor(kind);
  scene.background = new THREE.Color(color);
  renderer.setClearColor(color);
}

function frameCamera(position, look) {
  app.baseCam.set(position[0], position[1], position[2]);
  app.look.set(look[0], look[1], look[2]);
  camera.position.copy(app.baseCam);
  camera.lookAt(app.look);
}

function placePair(left, right, gap, yaw) {
  left.root.position.set(-gap, 0, 0);
  right.root.position.set(gap, 0, 0);
  left.root.rotation.y = Math.PI / 2 - yaw;
  right.root.rotation.y = -Math.PI / 2 + yaw;
}

function spawnFigure(spec, kind) {
  const figure = createFigure(spec);
  figure.useBook(kind || "pistols");
  if (kind === "pistols") {
    const weapon = makePistol();
    figure.handR.add(weapon);
    figure.weapon = weapon;
    weapon.visible = false;
  } else if (kind === "swords") {
    const weapon = makeSword();
    figure.handR.add(weapon);
    figure.weapon = weapon;
  }
  scene.add(figure.root);
  app.figures.push(figure);
  return figure;
}

function showTitle() {
  app.screen = "title";
  app.mode = null;
  app.paused = false;
  clearWorld();
  setSky("title");
  app.yard = buildYard("title");
  scene.add(app.yard);
  const you = app.save.you || { ...DEFAULT_FIGURE, name: "" };
  const rivalLook = randomFigure(you.name, you.cloth);
  const left = spawnFigure(you, null);
  const right = spawnFigure(rivalLook, null);
  left.root.position.set(0.55, 0, 0.05);
  right.root.position.set(2.35, 0, -0.04);
  left.root.rotation.y = Math.PI / 2 - 0.5;
  right.root.rotation.y = -Math.PI / 2 + 0.42;
  frameCamera([1.7, 1.42, 6.4], [1.55, 1.05, 0]);
  renderTitle(ui, { you: app.save.you, mute: isMuted() }, {
    call: callYard,
    shape: () => openCreator("you", ""),
    rules: openRules,
    mute: onMute,
  });
  boot.hidden = true;
}

function callYard() {
  sfx.stamp();
  if (!app.save.you) {
    openCreator("you");
    return;
  }
  openSelect();
}

function openSelect() {
  app.screen = "select";
  renderSelect(ui, {
    hotseat: app.hotseat,
    hasSecond: Boolean(app.save.second),
  }, {
    back: showTitle,
    pick: (kind) => startMatch(kind),
    chair: (hotseat) => {
      app.hotseat = hotseat;
      openSelect();
    },
    second: () => openCreator("second", ""),
  });
}

function openRules() {
  app.screen = "settings";
  renderRules(ui, {
    muted: isMuted(),
    close: showTitle,
    mute: () => {
      onMute();
      openRules();
    },
  });
}

function openCreator(which, hint) {
  app.screen = "creator";
  app.which = which;
  const source = which === "second" ? app.save.second : app.save.you;
  const fallback = which === "second" ? secondFigure(app.save.you) : DEFAULT_FIGURE;
  app.draft = cloneFigure(source || fallback);
  if (!source) app.draft.name = which === "second" ? "Player 2" : "Player 1";
  app.yaw = -0.55;
  clearWorld();
  setSky("creator");
  app.yard = buildYard("creator");
  scene.add(app.yard);
  const figure = spawnFigure(app.draft, null);
  figure.root.position.set(-0.15, 0, 0);
  figure.root.rotation.y = app.yaw;
  figure.useBook("pistols");
  frameCamera([0.38, 1.12, 4.6], [-0.12, 0.96, 0]);
  renderCreator(ui, { which, draft: app.draft, hint }, creatorActions());
}

function creatorActions() {
  return {
    back: showTitle,
    chair: (which) => openCreator(which, ""),
    name: (value) => {
      app.draft.name = value;
    },
    set: (key, value) => {
      app.draft[key] = value;
      rebuildCreatorFigure();
      renderCreator(ui, { which: app.which, draft: app.draft, hint: "" }, creatorActions());
    },
    spin: () => {
      const name = app.draft.name;
      app.draft = randomFigure();
      app.draft.name = name;
      rebuildCreatorFigure();
      renderCreator(ui, { which: app.which, draft: app.draft, hint: "" }, creatorActions());
    },
    save: () => {
      const figure = sanitizeFigure(app.draft);
      if (!figure.name) figure.name = app.which === "you" ? "Player 1" : "Player 2";
      if (app.which === "you") app.save.you = figure;
      else app.save.second = figure;
      app.save = writeSave(app.save);
      sfx.stamp();
      showTitle();
    },
  };
}

function rebuildCreatorFigure() {
  const yaw = app.figures[0] ? app.figures[0].root.rotation.y : app.yaw;
  for (const figure of app.figures) {
    figure.dispose();
    scene.remove(figure.root);
  }
  app.figures = [];
  const figure = spawnFigure(sanitizeFigure(app.draft), null);
  figure.root.position.set(-0.15, 0, 0);
  figure.root.rotation.y = yaw;
  figure.useBook("pistols");
  app.yaw = yaw;
}

function startMatch(kind) {
  const you = app.save.you;
  if (!you) {
    openCreator("you");
    return;
  }
  const hotseat = app.hotseat;
  const rival = hotseat
    ? (app.save.second || secondFigure(you))
    : randomFigure(you.name, you.cloth);
  if (hotseat) rival.name = rival.name || "Player 2";
  else rival.name = "CPU";
  you.name = you.name || "Player 1";
  app.match = { kind, hotseat, you, rival };
  app.screen = "fight";
  app.paused = false;
  clearWorld();
  setSky(kind);
  app.yard = buildYard(kind);
  scene.add(app.yard);

  const left = spawnFigure(you, kind);
  const right = spawnFigure(rival, kind);
  const gap = kind === "pistols" ? 1.85 : kind === "swords" ? 1.55 : 1.2;
  placePair(left, right, gap, 0.46);
  if (kind === "swords") frameCamera([0.15, 1.9, 6.8], [0, 1.45, 0]);
  else if (kind === "fists") frameCamera([0.1, 1.35, 5.1], [0, 1.05, 0]);
  else frameCamera([0.2, 1.42, 6.5], [0, 1.08, 0]);

  const maps = {
    p1: { light: "KeyJ", heavy: "KeyK", block: "KeyL", dodge: "Space" },
    p2: { light: "KeyF", heavy: "KeyG", block: "KeyH", dodge: "KeyR" },
  };

  const onEnd = (result) => {
    app.pendingResult = { ...result, hotseat, youName: you.name, rivalName: rival.name };
  };

  if (kind === "pistols") {
    app.mode = createPistols({
      left: { name: you.name, brain: "human", figure: left },
      right: { name: rival.name, brain: hotseat ? "human" : "ai", figure: right },
      quick: new URLSearchParams(location.search).get("shot") === "pistols",
      poll: () => ({
        p1: consumePress("Space"),
        p2: consumePress("Enter"),
      }),
      onEnd,
    });
  } else {
    app.mode = createBrawl({
      kind,
      left: {
        name: you.name,
        brain: "human",
        figure: left,
        poll: () => readFighter(maps.p1),
      },
      right: {
        name: rival.name,
        brain: hotseat ? "human" : "ai",
        figure: right,
        poll: () => readFighter(maps.p2),
      },
      onEnd,
    });
  }

  app.hud = mountHud(ui, {
    resume: () => { app.paused = false; },
    quit: showTitle,
    mute: onMute,
  });
  app.hud.setHint(HINTS[kind]);
  app.hud.setMute(isMuted());
  app.lastSnap = app.mode.snapshot();
  app.pendingResult = null;
}

function readFighter(map) {
  return {
    light: consumePress(map.light),
    heavy: consumePress(map.heavy),
    dodge: consumePress(map.dodge),
    block: hold(map.block),
  };
}

function hold(code) {
  return consumeHeld(code);
}

const heldNow = new Set();

function consumeHeld(code) {
  return heldNow.has(code);
}

function syncHeld() {
  heldNow.clear();
  for (const code of ["KeyL", "KeyH"]) {
    if (isDown(code)) heldNow.add(code);
  }
}

let downKeys = new Set();
function isDown(code) {
  return downKeys.has(code);
}

function bindKeys() {
  if (app.keysBound) return;
  app.keysBound = true;
  window.addEventListener("keydown", (event) => {
    if (event.repeat) return;
    downKeys.add(event.code);
  });
  window.addEventListener("keyup", (event) => {
    downKeys.delete(event.code);
  });
  window.addEventListener("blur", () => downKeys.clear());
}

function onMute() {
  const muted = toggleMute();
  app.save.mute = muted;
  app.save = writeSave(app.save);
  if (app.screen === "title") showTitle();
  else if (app.hud) app.hud.setMute(muted);
}

function showResult(result) {
  app.screen = "result";
  app.paused = false;
  const youWon = result.winner === "left";
  renderResult(ui, {
    youWon,
    hotseat: result.hotseat,
    winnerName: result.winner === "left" ? result.youName : result.rivalName,
    wins: result.wins,
    modeLabel: MODE_LABEL[result.kind] || "Duel",
  }, {
    again: () => startMatch(result.kind),
    modes: openSelect,
    leave: showTitle,
  });
}

function handleMenuKeys() {
  if (app.screen === "title") {
    if (consumePress("Enter")) callYard();
    if (consumePress("KeyC")) openCreator("you", "");
  }
  if (consumePress("KeyM")) onMute();
  if (app.screen === "fight" && consumePress("Escape")) app.paused = !app.paused;
}

function onFightEvent(event, figures) {
  const left = figures[0];
  const right = figures[1];
  const fig = event.side === "left" ? left : right;
  if (event.type === "draw") sfx.draw();
  if (event.type === "shot") {
    sfx.shot();
    popMuzzle(fig);
    app.trauma = Math.max(app.trauma, 0.7);
  }
  if (event.type === "foul") sfx.foul();
  if (event.type === "swing") {
    if (app.match.kind === "swords") sfx.blade();
    else if (event.move === "heavy") sfx.kick();
    else sfx.jab();
    spawnSwing(fig, event.move);
    if (app.match.kind === "swords") puff(fig.handR, { count: 4, color: PALETTE.clay, size: 0.05, life: 0.18, up: 1.2, spread: 1.4 });
  }
  if (event.type === "hit") {
    sfx.hit();
    app.trauma = Math.max(app.trauma, event.blocked ? 0.35 : 1);
    puff(fig.bones.head, { count: 7, color: PALETTE.dust, size: 0.08, life: 0.35, up: 1.4, spread: 1.6 });
    if (!event.blocked && app.match.kind === "swords") {
      puff(fig.bones.head, { count: 5, color: PALETTE.clay, size: 0.04, life: 0.22, up: 2.2, spread: 2.2 });
    }
    if (app.match.kind !== "pistols" && event.amount) floatText(String(event.amount), fig, event.blocked ? "" : "bad");
  }
  if (event.type === "parry") {
    sfx.parry();
    app.trauma = Math.max(app.trauma, 0.4);
    floatText("Parry", fig, "");
  }
  if (event.type === "break") sfx.break();
  if (event.type === "ko") sfx.ko();
  if (event.type === "nowind") sfx.foul();
}

function puff(anchor, opts) {
  const origin = new THREE.Vector3();
  if (anchor && anchor.getWorldPosition) anchor.getWorldPosition(origin);
  else origin.set(0, 1, 0);
  const count = opts.count || 6;
  for (let i = 0; i < count; i += 1) {
    const w = (opts.size || 0.08) * (0.6 + Math.random() * 0.8);
    const h = w * (0.6 + Math.random() * 0.7);
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: opts.color || PALETTE.dust,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    mesh.position.x += (Math.random() - 0.5) * 0.15;
    mesh.position.y += (Math.random() - 0.5) * 0.12;
    mesh.lookAt(camera.position);
    scene.add(mesh);
    app.fx.push({
      mesh,
      geo,
      mat,
      life: opts.life || 0.3,
      max: opts.life || 0.3,
      smoke: Boolean(opts.smoke),
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * (opts.spread || 1),
        0.2 + Math.random() * (opts.up || 1),
        (Math.random() - 0.5) * (opts.spread || 1),
      ),
    });
  }
}

function popMuzzle(figure) {
  const muzzle = figure.weapon && figure.weapon.userData.muzzle;
  if (!muzzle) return;
  muzzle.visible = true;
  app.fx.push({ muzzle, life: 0.07, max: 0.07 });
}

function spawnSwing(figure, move) {
  const heavy = move === "heavy";
  const geo = new THREE.TorusGeometry(heavy ? 0.58 : 0.4, 0.04, 4, 14, Math.PI * 0.8);
  const mat = new THREE.MeshBasicMaterial({
    color: app.match.kind === "fists" ? PALETTE.clay : PALETTE.bone,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const anchor = app.match.kind === "fists" && heavy ? figure.bones.ankleR : figure.handR;
  const pos = new THREE.Vector3();
  anchor.getWorldPosition(pos);
  pos.y += heavy && app.match.kind === "fists" ? 0.25 : 0.05;
  mesh.position.copy(pos);
  mesh.lookAt(camera.position);
  scene.add(mesh);
  app.fx.push({ mesh, geo, mat, life: 0.12, max: 0.12 });
}

function floatText(text, figure, tone) {
  const pos = new THREE.Vector3();
  figure.bones.head.getWorldPosition(pos);
  pos.y += 0.28;
  pos.project(camera);
  const x = (pos.x * 0.5 + 0.5) * (canvas.clientWidth || window.innerWidth);
  const y = (-pos.y * 0.5 + 0.5) * (canvas.clientHeight || window.innerHeight);
  const el = document.createElement("div");
  el.className = `floater ${tone || ""}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  ui.appendChild(el);
  window.setTimeout(() => el.remove(), 700);
}

function updateFx(dt) {
  for (let i = app.fx.length - 1; i >= 0; i -= 1) {
    const item = app.fx[i];
    item.life -= dt;
    if (item.mesh) {
      const u = 1 - item.life / item.max;
      if (item.vel) {
        item.mesh.position.addScaledVector(item.vel, dt);
        item.vel.y -= (item.smoke ? 0.15 : 3.2) * dt;
        const grow = item.smoke ? 1 + dt * 2.2 : 1;
        item.mesh.scale.multiplyScalar(grow);
        item.mesh.lookAt(camera.position);
      } else {
        item.mesh.scale.setScalar(0.7 + u * 0.6);
      }
      item.mesh.material.opacity = Math.max(0, 1 - u);
      item.mesh.material.transparent = true;
    }
    if (item.life <= 0) {
      if (item.muzzle) item.muzzle.visible = false;
      if (item.mesh) {
        scene.remove(item.mesh);
        item.geo.dispose();
        item.mat.dispose();
      }
      app.fx.splice(i, 1);
    }
  }
}

function updateCamera() {
  if (app.trauma > 0) {
    app.trauma = Math.max(0, app.trauma - 0.018);
    const kick = app.trauma * app.trauma;
    camera.position.set(
      app.baseCam.x + (Math.random() - 0.5) * 0.14 * kick,
      app.baseCam.y + (Math.random() - 0.5) * 0.1 * kick,
      app.baseCam.z,
    );
  } else {
    camera.position.copy(app.baseCam);
  }
  camera.lookAt(app.look);
}

function updateCreator(dt) {
  if (!app.dragging) app.yaw += dt * 0.18;
  const figure = app.figures[0];
  if (!figure) return;
  figure.root.rotation.y = app.yaw;
  figure.update(dt);
}

function updateTitle(dt) {
  for (const figure of app.figures) {
    figure.update(dt);
    if (figure.weapon) flashWeapon(figure.weapon, 0);
  }
}

function loop(now) {
  const dt = Math.min(0.033, (now - (loop.then || now)) / 1000);
  loop.then = now;
  syncHeld();
  handleMenuKeys();

  if (app.screen === "fight" && app.mode) {
    if (!app.paused) {
      const before = app.figures.slice();
      app.lastSnap = app.mode.update(dt);
      for (const event of app.lastSnap.events || []) onFightEvent(event, before);
      if (app.pendingResult && app.screen === "fight") showResult(app.pendingResult);
    }
    if (app.screen === "fight" && app.hud && app.lastSnap) {
      app.hud.paint(app.lastSnap, app.paused);
      for (const figure of app.figures) {
        if (figure.weapon) flashWeapon(figure.weapon, 0);
      }
    }
  } else if (app.screen === "title" || app.screen === "select") {
    updateTitle(dt);
  } else if (app.screen === "creator") {
    updateCreator(dt);
  } else if (app.screen === "result") {
    for (const figure of app.figures) figure.update(dt);
  }

  updateFx(dt);
  updateCamera();
  renderer.render(scene, camera);
  endFrame();
  requestAnimationFrame(loop);
}

function bindPointer() {
  canvas.addEventListener("pointerdown", (event) => {
    if (app.screen !== "creator") return;
    app.dragging = true;
    app.lastX = event.clientX;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!app.dragging) return;
    app.yaw += (event.clientX - app.lastX) * 0.01;
    app.lastX = event.clientX;
  });
  const stop = () => { app.dragging = false; };
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
}

async function main() {
  applyPalette();
  paintGrain();
  attachInput();
  bindKeys();
  if (!setupThree()) return;
  try {
    await loadFighter();
  } catch (err) {
    bootFailed("Could not load the fighter.");
    return;
  }
  bindPointer();
  const armAudio = () => unlockAudio();
  window.addEventListener("pointerdown", armAudio);
  window.addEventListener("keydown", armAudio);
  ui.addEventListener("click", (event) => {
    unlockAudio();
    if (event.target.closest("button")) sfx.click();
  });
  const params = new URLSearchParams(location.search);
  const shot = params.get("shot");
  if (shot) app.save.you = { ...DEFAULT_FIGURE, name: "Player 1" };
  if (shot === "creator") {
    openCreator("you", "");
    const combo = params.get("combo");
    const presets = {
      "2": { skin: "deep", cloth: "dust", trim: "paper", top: "vest", legs: "shorts", hairStyle: "crop", hat: "none", hairColor: "ink", build: "broad" },
      "3": { skin: "porcelain", cloth: "pine", trim: "clay", top: "jacket", legs: "trousers", hairStyle: "knot", hat: "wide", hairColor: "soot", build: "lean" },
    };
    if (presets[combo]) {
      Object.assign(app.draft, presets[combo]);
      rebuildCreatorFigure();
    }
    const build = params.get("build");
    if (build === "lean" || build === "sturdy" || build === "broad") app.draft.build = build;
    const skin = params.get("skin");
    if (skin === "porcelain" || skin === "sand" || skin === "amber" || skin === "umber" || skin === "deep") {
      app.draft.skin = skin;
    }
    if (build || skin) {
      rebuildCreatorFigure();
      renderCreator(ui, { which: app.which, draft: app.draft, hint: "" }, creatorActions());
    }
  }
  else if (shot === "select") {
    if (!app.save.you) app.save.you = { ...DEFAULT_FIGURE, name: "Player 1" };
    openSelect();
  } else if (shot === "pistols" || shot === "swords" || shot === "fists") {
    if (!app.save.you) app.save.you = { ...DEFAULT_FIGURE, name: "Player 1" };
    startMatch(shot);
  } else showTitle();
  boot.hidden = true;
  requestAnimationFrame(loop);
}

main();
