import * as THREE from "../vendor/three/three.module.js";
import { applyPalette, PALETTE } from "./palette.js";
import { loadSave, writeSave } from "./storage.js";
import { cloneFigure, DEFAULT_FIGURE, randomFigure, sanitizeFigure, secondFigure } from "./cast.js";
import { connectRoom, createPlayer } from "./net.js";
import { createNetPistols } from "./online-pistols.js";
import { makeRoomCode, normalizeCode } from "./online-rules.js";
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
  renderLobby,
  renderNotice,
  renderOnline,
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
  net: null,
  joining: null,
  netGen: 0,
  probe: null,
  netBusy: false,
  roomCode: "",
  duelKind: "pistols",
  netMatch: null,
  netSide: null,
  puppet: false,
  netBuffer: [],
  pendingNetEvents: [],
  guestInput: { seq: 0, light: false, heavy: false, dodge: false, block: false, at: 0 },
  localNet: { seq: 0, light: false, heavy: false, dodge: false, block: false, last: 0, lastBlock: false },
  afterCreate: null,
};

const P1_MAP = { light: "KeyJ", heavy: "KeyK", block: "KeyL", dodge: "Space" };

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
  closeNet();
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
    online: openOnline,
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
    back: () => {
      app.afterCreate = null;
      showTitle();
    },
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
      const next = app.afterCreate;
      app.afterCreate = null;
      if (next) next();
      else showTitle();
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
  const localLeft = !result.online || !app.net || app.net.role === "host";
  const youWon = localLeft ? result.winner === "left" : result.winner === "right";
  renderResult(ui, {
    youWon,
    hotseat: result.hotseat,
    winnerName: youWon ? result.youName : result.rivalName,
    wins: result.wins,
    modeLabel: MODE_LABEL[result.kind] || "Duel",
  }, {
    again: () => {
      if (result.online && app.net) startOnlineMatch(result.kind, false);
      else startMatch(result.kind);
    },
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
  if (app.screen === "fight" && !app.net && consumePress("Escape")) app.paused = !app.paused;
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
      const before = app.netSide ? [app.netSide.left, app.netSide.right] : app.figures.slice();
      app.lastSnap = app.mode.update(dt);
      for (const event of app.lastSnap.events || []) onFightEvent(event, before);
      if (app.net && app.net.role === "host" && app.match && app.match.online && app.match.kind !== "pistols") {
        publishBrawl(app.lastSnap);
      }
      pulseStart(dt);
      if (app.pendingResult && app.screen === "fight") showResult(app.pendingResult);
    }
    if (app.screen === "fight" && app.hud && app.lastSnap) {
      app.hud.paint(viewSnap(app.lastSnap), app.net ? false : app.paused);
      for (const figure of app.figures) {
        if (figure.weapon) flashWeapon(figure.weapon, 0);
      }
    }
  } else if (app.screen === "fight" && app.puppet) {
    captureNetInput(readFighter(P1_MAP));
    flushNetInput();
    const order = [app.netSide.left, app.netSide.right];
    for (const event of app.pendingNetEvents.splice(0, app.pendingNetEvents.length)) onFightEvent(event, order);
    for (const figure of app.figures) {
      figure.update(dt);
      if (figure.weapon) flashWeapon(figure.weapon, 0);
    }
    if (app.pendingResult && app.screen === "fight") showResult(app.pendingResult);
    if (app.screen === "fight" && app.hud && app.lastSnap) app.hud.paint(viewSnap(app.lastSnap), false);
  } else if (app.screen === "title" || app.screen === "select" || app.screen === "online" || app.screen === "lobby" || app.screen === "notice") {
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

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function closeNet() {
  app.netGen += 1;
  app.probe = null;
  const net = app.net || app.joining;
  app.net = null;
  app.joining = null;
  app.netMatch = null;
  app.netSide = null;
  app.puppet = false;
  app.netBuffer = [];
  app.pendingNetEvents = [];
  app.clockOk = false;
  app.guestInput = { seq: 0, light: false, heavy: false, dodge: false, block: false, at: 0 };
  app.localNet = { seq: 0, light: false, heavy: false, dodge: false, block: false, last: 0, lastBlock: false };
  if (net) net.leave();
}

function playingFigure() {
  return app.sessionFigure || app.save.you;
}

function viewSnap(snap) {
  if (!snap || !app.net || app.net.role !== "guest") return snap;
  const banner = snap.banner ? { ...snap.banner } : snap.banner;
  if (banner && (banner.title === "Hit" || banner.title === "Round over" || banner.title === "Time")) {
    if (banner.kind === "good") banner.kind = "bad";
    else if (banner.kind === "bad") banner.kind = "good";
  }
  return { ...snap, banner, left: snap.right, right: snap.left };
}

function onlineHint(kind) {
  if (kind === "pistols") return "Space to shoot. Wait for Draw.";
  return "J attack, K heavy, L block, Space dodge.";
}

function openOnline() {
  const figure = playingFigure();
  if (!figure) {
    app.afterCreate = openOnline;
    openCreator("you", "");
    return;
  }
  figure.name = figure.name || "Player 1";
  closeNet();
  app.screen = "online";
  app.mode = null;
  clearWorld();
  setSky("title");
  app.yard = buildYard("title");
  scene.add(app.yard);
  const shown = spawnFigure(figure, null);
  shown.root.position.set(0.55, 0, 0.05);
  shown.root.rotation.y = Math.PI / 2 - 0.5;
  shown.useBook("pistols");
  frameCamera([1.7, 1.42, 6.4], [1.55, 1.05, 0]);
  paintOnline("");
}

function paintOnline(error, code) {
  renderOnline(ui, { error: error || "", code: code || "" }, {
    back: showTitle,
    create: () => createRoom(""),
    join: (value) => joinRoom(value),
  });
}

function onNetEvent(ev) {
  if (ev.type === "full") {
    if (app.probe) app.probe.full = true;
    else if (app.net) showGone("Room full");
    return;
  }
  if (ev.type === "left") {
    if (app.net) showGone("Opponent left");
    return;
  }
  if (ev.type === "yield") {
    if (app.net) showGone("Room full");
    return;
  }
  if (ev.type === "closed") {
    if (app.probe) app.probe.closed = true;
    if (app.net) showGone("Disconnected");
    return;
  }
  if (ev.type === "roster") {
    if (app.net && app.screen === "lobby") refreshLobby();
    return;
  }
  if (ev.type === "message") handleNetMessage(ev.message);
}

async function beginSession(code, role) {
  const gen = ++app.netGen;
  const player = createPlayer(playingFigure());
  const session = await connectRoom({
    code,
    role,
    player,
    onEvent: (ev) => {
      if (gen !== app.netGen) return;
      onNetEvent(ev);
    },
  });
  if (gen !== app.netGen) {
    session.leave();
    return null;
  }
  return { session, gen };
}

function failedProbe(begun, probe) {
  if (begun.gen !== app.netGen) {
    begun.session.leave();
    return true;
  }
  if (probe.closed) {
    begun.session.leave();
    showGone("Disconnected");
    return true;
  }
  return false;
}

async function createRoom(fixed) {
  if (!playingFigure()) {
    app.afterCreate = openOnline;
    openCreator("you", "");
    return;
  }
  if (app.netBusy) return;
  app.netBusy = true;
  app.screen = "online";
  paintOnline("Connecting");
  try {
    const pinned = normalizeCode(fixed);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const code = pinned || makeRoomCode();
      const begun = await beginSession(code, "host");
      if (!begun) return;
      app.joining = begun.session;
      const probe = { full: false };
      app.probe = probe;
      begun.session.send({ type: "knock", role: "host" });
      await delay(800);
      app.probe = null;
      app.joining = null;
      if (failedProbe(begun, probe)) return;
      const taken = probe.full || begun.session.others().length > 0;
      if (taken) {
        begun.session.leave();
        if (pinned) {
          showGone("Room full");
          return;
        }
        continue;
      }
      app.net = begun.session;
      app.roomCode = code;
      app.duelKind = "pistols";
      begun.session.announce();
      openLobby();
      return;
    }
    showGone("Room full");
  } catch (err) {
    if (app.screen === "online" || app.screen === "lobby") showGone("Disconnected");
  } finally {
    app.netBusy = false;
    app.joining = null;
    app.probe = null;
  }
}

async function joinRoom(raw) {
  const code = normalizeCode(raw);
  if (!code) {
    paintOnline("Room not found", raw);
    return;
  }
  if (!playingFigure()) {
    app.afterCreate = () => joinRoom(code);
    openCreator("you", "");
    return;
  }
  if (app.netBusy) return;
  app.netBusy = true;
  app.screen = "online";
  paintOnline("Connecting", code);
  try {
    const begun = await beginSession(code, "guest");
    if (!begun) return;
    app.joining = begun.session;
    const probe = { full: false };
    app.probe = probe;
    begun.session.send({ type: "knock", role: "guest" });
    await delay(1800);
    app.probe = null;
    app.joining = null;
    if (failedProbe(begun, probe)) return;
    const others = begun.session.others();
    if (probe.full || others.length >= 2) {
      begun.session.leave();
      showGone("Room full");
      return;
    }
    const host = others.find((member) => member.role === "host");
    if (!host) {
      begun.session.leave();
      showGone("Room not found");
      return;
    }
    app.net = begun.session;
    app.roomCode = code;
    app.duelKind = "pistols";
    begun.session.announce();
    openLobby();
  } catch (err) {
    if (app.screen === "online" || app.screen === "lobby") showGone("Disconnected");
  } finally {
    app.netBusy = false;
    app.joining = null;
    app.probe = null;
  }
}

function lobbyOpponent() {
  return app.net ? app.net.opponent() : null;
}

function openLobby() {
  app.screen = "lobby";
  app.mode = null;
  app.paused = false;
  app.lobbyKey = "";
  drawLobby();
  paintLobby();
}

function paintLobby() {
  if (!app.net) return;
  const opp = lobbyOpponent();
  renderLobby(ui, {
    code: app.roomCode,
    role: app.net.role,
    youName: (playingFigure() && playingFigure().name) || "Player 1",
    opponentName: opp ? opp.name : "",
    kind: app.duelKind || "pistols",
  }, {
    back: showTitle,
    copy: copyCode,
    pick(kind) {
      app.duelKind = kind;
      app.net.send({ type: "pick", kind });
      paintLobby();
    },
    start: () => startOnlineMatch(app.duelKind || "pistols", false),
  });
}

function refreshLobby() {
  if (app.screen !== "lobby" || !app.net) return;
  const opp = lobbyOpponent();
  const figureKey = opp ? opp.figureKey || "" : "";
  if (figureKey !== app.lobbyFigure) drawLobby();
  const key = `${app.roomCode}|${opp ? opp.id : ""}|${figureKey}|${app.duelKind}`;
  if (key !== app.lobbyKey) {
    app.lobbyKey = key;
    paintLobby();
  }
}

function drawLobby() {
  const opp = lobbyOpponent();
  app.lobbyFigure = opp ? opp.figureKey || "" : "";
  clearWorld();
  setSky("title");
  app.yard = buildYard("title");
  scene.add(app.yard);
  const you = spawnFigure(playingFigure(), null);
  you.useBook("pistols");
  you.root.position.set(0.55, 0, 0.05);
  you.root.rotation.y = Math.PI / 2 - 0.5;
  if (opp && opp.figure) {
    const them = spawnFigure(opp.figure, null);
    them.useBook("pistols");
    them.root.position.set(2.35, 0, -0.04);
    them.root.rotation.y = -Math.PI / 2 + 0.42;
  }
  frameCamera([1.7, 1.42, 6.4], [1.55, 1.05, 0]);
}

function copyCode(code) {
  const button = ui.querySelector("[data-action='copy']");
  const write = navigator.clipboard && navigator.clipboard.writeText(code);
  if (!write) return;
  write.then(() => {
    if (!button) return;
    button.textContent = "Copied";
    setTimeout(() => {
      if (button.isConnected) button.textContent = "Copy";
    }, 800);
  }).catch(() => {});
}

function showGone(title) {
  if (app.screen === "notice") return;
  closeNet();
  app.screen = "notice";
  app.mode = null;
  app.paused = false;
  app.pendingResult = null;
  renderNotice(ui, { title }, { leave: showTitle });
}

function handleNetMessage(msg) {
  if (!app.net || !msg) return;
  const opp = app.net.opponent();
  const fromPeer = Boolean(opp && msg.from === opp.id);
  if (msg.type === "clock" && app.net.role === "host" && fromPeer) {
    app.clockOk = true;
    return;
  }
  if (msg.type === "input") {
    if (app.net.role === "host" && fromPeer) acceptGuestInput(msg);
    return;
  }
  if (msg.type === "pick" && app.net.role === "guest" && fromPeer) {
    if (msg.kind === "pistols" || msg.kind === "swords" || msg.kind === "fists") {
      app.duelKind = msg.kind;
      if (app.screen === "lobby") refreshLobby();
    }
    return;
  }
  if (msg.type === "start" && app.net.role === "guest" && fromPeer) {
    startOnlineMatch(msg.kind, true);
    return;
  }
  if (msg.type === "again" && app.net.role === "host" && fromPeer) {
    if (app.screen === "result" || app.screen === "lobby") startOnlineMatch(msg.kind || app.duelKind || "pistols", false);
    return;
  }
  if (msg.type === "state") {
    if (!fromPeer) return;
    if (app.puppet && app.netSide) applyPuppet(msg);
    else if (!app.netMatch) app.netBuffer.push(msg);
    return;
  }
  if (msg.type === "schedule" || msg.type === "shot" || msg.type === "foul" || msg.type === "resolve") {
    if (!fromPeer) return;
    if (app.netMatch && app.netMatch.ingest) app.netMatch.ingest(msg);
    else app.netBuffer.push(msg);
  }
}

function acceptGuestInput(msg) {
  const bag = app.guestInput;
  if (typeof msg.seq !== "number" || msg.seq <= bag.seq) return;
  bag.seq = msg.seq;
  bag.light = bag.light || Boolean(msg.light);
  bag.heavy = bag.heavy || Boolean(msg.heavy);
  bag.dodge = bag.dodge || Boolean(msg.dodge);
  bag.block = Boolean(msg.block);
  bag.at = performance.now();
}

function pollGuest() {
  const bag = app.guestInput;
  const age = performance.now() - bag.at;
  if (age > 450) bag.block = false;
  if (age > 200) {
    bag.light = false;
    bag.heavy = false;
    bag.dodge = false;
  }
  const cmd = {
    light: bag.light,
    heavy: bag.heavy,
    dodge: bag.dodge,
    block: bag.block,
  };
  bag.light = false;
  bag.heavy = false;
  bag.dodge = false;
  return cmd;
}

function captureNetInput(cmd) {
  const bag = app.localNet;
  bag.light = bag.light || cmd.light;
  bag.heavy = bag.heavy || cmd.heavy;
  bag.dodge = bag.dodge || cmd.dodge;
  bag.block = Boolean(cmd.block);
}

function flushNetInput() {
  if (!app.net) return;
  const bag = app.localNet;
  const now = performance.now();
  const pressed = bag.light || bag.heavy || bag.dodge;
  if (!pressed && bag.block === bag.lastBlock && now - bag.last < 90) return;
  bag.seq += 1;
  bag.last = now;
  bag.lastBlock = bag.block;
  app.net.send({
    type: "input",
    seq: bag.seq,
    light: bag.light,
    heavy: bag.heavy,
    dodge: bag.dodge,
    block: bag.block,
  });
  bag.light = false;
  bag.heavy = false;
  bag.dodge = false;
}

function spyFigure(figure, side) {
  const play = figure.play.bind(figure);
  const flash = figure.flash.bind(figure);
  const loop = new Set(["idle", "block"]);
  figure.play = (name) => {
    const pose = app.poses[side];
    if (!loop.has(name) || pose.name !== name) app.poses[side] = { name, n: pose.n + 1 };
    return play(name);
  };
  figure.flash = (amount) => {
    app.flashes[side] = amount;
    return flash(amount);
  };
}

function publishBrawl(snap) {
  if (!app.net || !app.poses || !app.netSide) return;
  app.pendingEvents.push(...(snap.events || []));
  const poseKey = `${app.poses.left.n}:${app.poses.right.n}`;
  const now = performance.now();
  const urgent = app.pendingEvents.length > 0 || poseKey !== app.lastPoseKey || snap.ended;
  if (!urgent && now - app.lastPub < 80) return;
  app.lastPub = now;
  app.lastPoseKey = poseKey;
  const events = app.pendingEvents;
  app.pendingEvents = [];
  app.pubSeq = (app.pubSeq || 0) + 1;
  app.net.send({
    type: "state",
    seq: app.pubSeq,
    pose: { left: app.poses.left, right: app.poses.right },
    flash: { left: app.flashes.left || 0, right: app.flashes.right || 0 },
    gun: {
      left: Boolean(app.netSide.left.weapon && app.netSide.left.weapon.visible),
      right: Boolean(app.netSide.right.weapon && app.netSide.right.weapon.visible),
    },
    snap: {
      kind: snap.kind,
      phase: snap.phase,
      banner: snap.banner,
      round: snap.round,
      timeLeft: snap.timeLeft,
      ended: snap.ended,
      left: snap.left,
      right: snap.right,
      events,
    },
  });
}

function applyPuppet(msg) {
  if (!app.netSide || !msg || !msg.snap) return;
  if (typeof msg.seq === "number" && msg.seq <= (app.seenState || 0)) return;
  app.seenState = msg.seq || app.seenState;
  app.lastSnap = msg.snap;
  for (const side of ["left", "right"]) {
    const figure = app.netSide[side];
    const pose = msg.pose && msg.pose[side];
    if (pose && pose.n !== app.seenPose[side]) {
      app.seenPose[side] = pose.n;
      if (pose.name) figure.play(pose.name);
    }
    if (msg.gun && figure.weapon) figure.weapon.visible = Boolean(msg.gun[side]);
    if (msg.flash && typeof msg.flash[side] === "number") figure.flash(msg.flash[side]);
  }
  if (msg.snap.events) app.pendingNetEvents.push(...msg.snap.events);
  if (msg.snap.ended && !app.pendingResult) {
    const leftWins = Math.max(0, Math.round(Number(msg.snap.left.wins) || 0));
    const rightWins = Math.max(0, Math.round(Number(msg.snap.right.wins) || 0));
    const winner = leftWins >= 2 || leftWins > rightWins ? "left" : "right";
    app.pendingResult = {
      winner,
      wins: { left: leftWins, right: rightWins },
      kind: msg.snap.kind,
      hotseat: false,
      online: true,
      youName: playingFigure().name,
      rivalName: app.net && app.net.opponent() ? app.net.opponent().name : "Player",
    };
  }
}

function flushNetBuffer() {
  const queued = app.netBuffer.splice(0, app.netBuffer.length);
  for (const msg of queued) handleNetMessage(msg);
}

function startOnlineMatch(kind, fromNet) {
  if (!app.net) return;
  if (kind !== "pistols" && kind !== "swords" && kind !== "fists") return;
  const opp = app.net.opponent();
  if (!opp || !opp.figure) return;
  if (!fromNet && app.net.role === "guest") {
    app.net.send({ type: "again", kind });
    return;
  }
  if (app.screen === "fight" && app.match && app.match.online && app.match.kind === kind && !app.pendingResult) return;
  const you = playingFigure();
  if (!you) return;
  you.name = you.name || "Player 1";
  app.startLeft = 4;
  app.startPulse = 0;
  const rival = sanitizeFigure(opp.figure);
  rival.name = opp.name || rival.name || "Player 2";
  const host = app.net.role === "host";
  if (!fromNet && host) app.net.send({ type: "start", kind });

  app.duelKind = kind;
  app.match = { kind, hotseat: false, online: true, you, rival };
  app.screen = "fight";
  app.paused = false;
  app.pendingResult = null;
  app.puppet = !host && kind !== "pistols";
  app.netMatch = null;
  app.netSide = null;
  app.seenState = 0;
  app.seenPose = { left: -1, right: -1 };
  app.pendingNetEvents = [];
  app.guestInput.light = false;
  app.guestInput.heavy = false;
  app.guestInput.dodge = false;
  app.guestInput.block = false;
  clearWorld();
  setSky(kind);
  app.yard = buildYard(kind);
  scene.add(app.yard);

  const local = spawnFigure(you, kind);
  const remote = spawnFigure(rival, kind);
  const gap = kind === "pistols" ? 1.85 : kind === "swords" ? 1.55 : 1.2;
  placePair(local, remote, gap, 0.46);
  if (kind === "swords") frameCamera([0.15, 1.9, 6.8], [0, 1.45, 0]);
  else if (kind === "fists") frameCamera([0.1, 1.35, 5.1], [0, 1.05, 0]);
  else frameCamera([0.2, 1.42, 6.5], [0, 1.08, 0]);

  const hostFig = host ? local : remote;
  const guestFig = host ? remote : local;
  app.netSide = { left: hostFig, right: guestFig };
  const hostName = host ? you.name : rival.name;
  const guestName = host ? rival.name : you.name;
  const finish = (result) => {
    app.pendingResult = {
      ...result,
      hotseat: false,
      online: true,
      youName: you.name,
      rivalName: rival.name,
      kind,
    };
  };

  if (kind === "pistols") {
    app.mode = createNetPistols({
      role: app.net.role,
      quick: new URLSearchParams(location.search).get("quick") === "1",
      now: () => (app.net ? app.net.now() : performance.now()),
      freeze: () => app.net && app.net.freeze(),
      thaw: () => app.net && app.net.thaw(),
      ...(host ? {
        ready: () => Boolean(app.clockOk),
        onWaitFail: () => {
          if (app.screen === "fight") showGone("Disconnected");
        },
      } : {}),
      leftName: hostName,
      rightName: guestName,
      peerId: () => (app.net && app.net.opponent() ? app.net.opponent().id : ""),
      figures: { left: hostFig, right: guestFig },
      poll: () => ({ shoot: consumePress("Space") }),
      send: (msg) => { if (app.net) app.net.send(msg); },
      onEnd: finish,
    });
    app.netMatch = app.mode;
  } else if (host) {
    app.poses = { left: { name: "", n: 0 }, right: { name: "", n: 0 } };
    app.flashes = { left: 0, right: 0 };
    app.lastPoseKey = "";
    app.lastPub = 0;
    app.pendingEvents = [];
    spyFigure(hostFig, "left");
    spyFigure(guestFig, "right");
    app.mode = createBrawl({
      kind,
      left: { name: hostName, brain: "human", figure: hostFig, poll: () => readFighter(P1_MAP) },
      right: { name: guestName, brain: "human", figure: guestFig, poll: () => pollGuest() },
      onEnd: finish,
    });
  } else {
    app.mode = null;
    app.lastSnap = null;
  }

  app.hud = mountHud(ui, {
    online: true,
    resume: () => { app.paused = false; },
    quit: showTitle,
    mute: onMute,
  });
  app.hud.setHint(onlineHint(kind));
  app.hud.setMute(isMuted());
  if (app.mode) app.lastSnap = app.mode.snapshot();
  flushNetBuffer();
}

function applyLook(params) {
  const base = app.save.you || { ...DEFAULT_FIGURE, name: "Player 1" };
  const next = { ...base };
  if (params.get("name")) next.name = params.get("name");
  const hair = params.get("hair");
  if (hair) next.hairStyle = hair;
  for (const key of ["skin", "cloth", "hat", "top", "build"]) {
    const value = params.get(key);
    if (value) next[key] = value;
  }
  const clean = sanitizeFigure(next);
  if (!clean) return;
  if (!clean.name) clean.name = "Player 1";
  app.sessionFigure = clean;
}

function pulseStart(dt) {
  if (!app.net || app.net.role !== "host" || !app.match || !app.match.online || !app.startLeft) return;
  app.startPulse += dt;
  if (app.startPulse < 0.35) return;
  app.startPulse = 0;
  app.startLeft -= 1;
  app.net.send({ type: "start", kind: app.match.kind });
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
  const online = params.get("online");
  if (shot) app.save.you = { ...DEFAULT_FIGURE, name: "Player 1" };
  if (online === "host" || online === "join") applyLook(params);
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
  } else if (online === "host") {
    createRoom(params.get("room") || "");
  } else if (online === "join") {
    joinRoom(params.get("room") || "");
  } else showTitle();
  boot.hidden = true;
  requestAnimationFrame(loop);
}

main();
