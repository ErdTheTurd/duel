import assert from "node:assert/strict";
import { createPistols } from "../js/pistols.js";
import { createBrawl } from "../js/brawl.js";
import { CLOTH, SKIN, clothForSkin, pantsForSkin } from "../js/palette.js";

function stub() {
  return {
    plays: [],
    play(name) { this.plays.push(name); },
    update() {},
    flash() {},
    weapon: { visible: false, userData: {} },
  };
}

function stepUntil(sim, pred, presses, max = 800) {
  let snap = sim.snapshot();
  for (let i = 0; i < max; i += 1) {
    snap = sim.update(1 / 60);
    if (pred(snap)) return snap;
  }
  throw new Error(`timed out in ${snap.phase}: ${snap.banner?.title || ""}`);
}

function testFoul() {
  const presses = { p1: false, p2: false };
  const sim = createPistols({
    left: { name: "Ada", brain: "human", figure: stub() },
    right: { name: "Bram", brain: "ai", figure: stub() },
    poll: () => ({ ...presses }),
  });
  stepUntil(sim, (snap) => snap.phase === "hold", presses);
  presses.p1 = true;
  const snap = sim.update(1 / 60);
  assert.equal(snap.phase, "resolve");
  assert.equal(snap.right.wins, 1);
  assert.equal(snap.left.wins, 0);
  assert.equal(snap.banner.title, "Too early!");
}

function testFasterShot() {
  const presses = { p1: false, p2: false };
  const sim = createPistols({
    left: { name: "Ada", brain: "human", figure: stub() },
    right: { name: "Bram", brain: "ai", figure: stub() },
    poll: () => ({ ...presses }),
  });
  stepUntil(sim, (snap) => snap.phase === "live", presses);
  presses.p1 = true;
  let snap = sim.update(1 / 60);
  presses.p1 = false;
  snap = stepUntil(sim, (next) => next.phase === "resolve", presses);
  assert.equal(snap.left.wins, 1);
  assert.equal(snap.banner.title, "Hit");
  assert.ok(snap.right.hp < 1);
  assert.equal(snap.left.hp, 1);
}

function testSlowShot() {
  const presses = { p1: false, p2: false };
  const sim = createPistols({
    left: { name: "Ada", brain: "human", figure: stub() },
    right: { name: "Bram", brain: "ai", figure: stub() },
    poll: () => ({ ...presses }),
  });
  stepUntil(sim, (snap) => snap.phase === "live", presses);
  const snap = stepUntil(sim, (next) => next.phase === "resolve", presses);
  assert.equal(snap.right.wins, 1);
  assert.equal(snap.left.wins, 0);
}

function empty() {
  return { light: false, heavy: false, dodge: false, block: false };
}

function makeBrawl(kind = "swords") {
  const input = { left: empty(), right: empty() };
  const sim = createBrawl({
    kind,
    debug: true,
    left: { name: "Ada", brain: "human", figure: stub(), poll: () => input.left },
    right: { name: "Bram", brain: "human", figure: stub(), poll: () => input.right },
  });
  return { sim, input };
}

function advance(sim, frames, input, dt = 1 / 60) {
  const events = [];
  let snap;
  for (let i = 0; i < frames; i += 1) {
    snap = sim.update(dt);
    events.push(...snap.events);
  }
  return { snap, events };
}

function testCutLands() {
  const { sim, input } = makeBrawl("swords");
  advance(sim, 70, input);
  input.left = { ...empty(), light: true };
  let { events } = advance(sim, 1, input);
  input.left = empty();
  const rest = advance(sim, 20, input);
  events = events.concat(rest.events);
  assert.ok(events.some((event) => event.type === "hit" && event.side === "right"));
  assert.ok(sim.debug.right.hp < 100);
}

function testDodge() {
  const { sim, input } = makeBrawl("swords");
  advance(sim, 70, input);
  input.left = { ...empty(), light: true };
  input.right = { ...empty(), dodge: true };
  advance(sim, 1, input);
  input.left = empty();
  input.right = empty();
  const { events } = advance(sim, 40, input);
  assert.equal(events.some((event) => event.type === "hit"), false);
  assert.equal(sim.debug.right.hp, 100);
}

function testBlockAndParry() {
  const blocked = makeBrawl("swords");
  advance(blocked.sim, 70, blocked.input);
  blocked.input.right = { ...empty(), block: true };
  advance(blocked.sim, 20, blocked.input);
  blocked.input.left = { ...empty(), light: true };
  advance(blocked.sim, 1, blocked.input);
  blocked.input.left = empty();
  const held = advance(blocked.sim, 30, blocked.input);
  assert.ok(held.events.some((event) => event.type === "hit" && event.blocked));
  assert.ok(blocked.sim.debug.right.hp > 90);
  assert.ok(blocked.sim.debug.right.hp < 100);

  const parry = makeBrawl("swords");
  advance(parry.sim, 70, parry.input);
  parry.input.left = { ...empty(), light: true };
  advance(parry.sim, 1, parry.input);
  parry.input.left = empty();
  advance(parry.sim, 8, parry.input);
  parry.input.right = { ...empty(), block: true };
  const swung = advance(parry.sim, 12, parry.input);
  assert.ok(swung.events.some((event) => event.type === "parry"));
  assert.equal(parry.sim.debug.right.hp, 100);
  assert.equal(parry.sim.debug.left.state, "hitstun");
}

function testGuardBreak() {
  const { sim, input } = makeBrawl("fists");
  advance(sim, 70, input);
  input.right = { ...empty(), block: true };
  sim.debug.right.guard = 10;
  input.left = { ...empty(), heavy: true };
  advance(sim, 1, input);
  input.left = empty();
  const { events } = advance(sim, 30, input);
  assert.ok(events.some((event) => event.type === "break"));
  assert.ok(sim.debug.right.hp < 90);
}

function testClothIsNotSkin() {
  const parse = (hex) => {
    const value = parseInt(String(hex).slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  };
  const lum = (hex) => {
    const [r, g, b] = parse(hex);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  };
  // The default amber fighter keeps an orange shirt. Black vanishes on the wall.
  assert.equal(clothForSkin("amber", "brick"), "brick");
  assert.equal(clothForSkin("amber", "clay"), "clay");
  assert.notEqual(clothForSkin("porcelain", "paper"), "paper");
  for (const skin of Object.keys(SKIN)) {
    const shirt = clothForSkin(skin, "brick");
    const pants = pantsForSkin(skin);
    assert.ok(lum(CLOTH[shirt]) > 0.08, `${skin} shirt ${shirt} is black`);
    assert.ok(lum(CLOTH[pants]) > 0.08, `${skin} pants ${pants} are black`);
    const [ar, ag, ab] = parse(SKIN[skin]);
    for (const picked of [shirt, pants]) {
      const [br, bg, bb] = parse(CLOTH[picked]);
      const distance = Math.hypot(ar - br, ag - bg, ab - bb);
      assert.ok(distance >= 48, `${skin} -> ${picked} (${distance.toFixed(0)})`);
    }
  }
}

const tests = [
  ["foul", testFoul],
  ["faster shot", testFasterShot],
  ["slow shot", testSlowShot],
  ["cut lands", testCutLands],
  ["dodge", testDodge],
  ["block and parry", testBlockAndParry],
  ["guard break", testGuardBreak],
  ["cloth is not skin", testClothIsNotSkin],
];

let failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`ok  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
}
if (failed) process.exit(1);
console.log(`${tests.length} tests passed`);
