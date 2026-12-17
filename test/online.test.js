import assert from "node:assert/strict";
import { claimSeat, duelChannel, judgePistol, makeRoomCode, normalizeCode } from "../js/online-rules.js";
import { createNetPistols } from "../js/online-pistols.js";

function testCode() {
  const code = makeRoomCode();
  assert.equal(code.length, 5);
  assert.equal(normalizeCode(code), code);
  assert.equal(duelChannel(code), `duel:${code}`);
  assert.equal(normalizeCode("ab-12"), "");
  assert.equal(normalizeCode("test2"), "TEST2");
  assert.equal(duelChannel("nope/room"), "");
  assert.equal(duelChannel(""), "");
  assert.ok(duelChannel("DUEL2").startsWith("duel:"));
}

function testJudge() {
  const fast = judgePistol({ leftTime: 0.2, rightTime: 0.48, leftFoul: false, rightFoul: false });
  assert.equal(fast.winner, "left");
  assert.equal(fast.reason, "shot");
  const late = judgePistol({ leftTime: 0.4, rightTime: 0.12, leftFoul: false, rightFoul: false });
  assert.equal(late.winner, "right");
  const tie = judgePistol({ leftTime: 0.3, rightTime: 0.329, leftFoul: false, rightFoul: false });
  assert.equal(tie.winner, null);
  assert.equal(tie.reason, "split");
  assert.equal(tie.banner.title, "Tie");
  const edge = judgePistol({ leftTime: 0.3, rightTime: 0.331, leftFoul: false, rightFoul: false });
  assert.equal(edge.winner, "left");
  const foul = judgePistol({ leftTime: null, rightTime: null, leftFoul: true, rightFoul: false });
  assert.equal(foul.winner, "right");
  assert.equal(foul.banner.title, "Too early!");
  const both = judgePistol({ leftTime: null, rightTime: null, leftFoul: true, rightFoul: true });
  assert.equal(both.winner, null);
  const timeout = judgePistol({ leftTime: 0.2, rightTime: null, leftFoul: false, rightFoul: false });
  assert.equal(timeout.winner, "left");
  const early = judgePistol({ leftTime: -0.2, rightTime: 0.1, leftFoul: false, rightFoul: false });
  assert.equal(early.winner, "right");
  assert.equal(early.reason, "foul");
  const edgeMs = judgePistol({ leftTime: 0.32, rightTime: 0.35, leftFoul: false, rightFoul: false });
  assert.equal(edgeMs.winner, "left");
  assert.equal(edgeMs.reason, "shot");
  const inside = judgePistol({ leftTime: 0.32, rightTime: 0.349, leftFoul: false, rightFoul: false });
  assert.equal(inside.winner, null);
}

function testSeat() {
  const open = claimSeat({ role: "guest", members: [{ id: "h", role: "host" }] });
  assert.equal(open.ok, true);
  assert.equal(open.opponentId, "h");
  const missing = claimSeat({ role: "guest", members: [] });
  assert.equal(missing.ok, false);
  assert.equal(missing.reason, "missing");
  const full = claimSeat({
    role: "guest",
    members: [{ id: "h", role: "host" }, { id: "g", role: "guest" }],
  });
  assert.equal(full.reason, "full");
  const hostFree = claimSeat({ role: "host", members: [] });
  assert.equal(hostFree.ok, true);
  const hostTaken = claimSeat({ role: "host", members: [{ id: "h", role: "host" }] });
  assert.equal(hostTaken.reason, "full");
}

function stub() {
  return {
    plays: [],
    play(name) { this.plays.push(name); },
    update() {},
    flash() {},
    weapon: { visible: false, userData: {} },
  };
}

function testSyncedPistols() {
  let clock = 5000;
  const now = () => clock;
  let guest;
  const queued = [];
  const hostPoll = { shoot: false };
  const guestPoll = { shoot: false };
  const hostEnds = [];
  const guestEnds = [];
  const host = createNetPistols({
    role: "host",
    quick: true,
    now,
    leftName: "Ada",
    rightName: "Bram",
    selfId: "h",
    peerId: () => "g",
    figures: { left: stub(), right: stub() },
    poll: () => ({ shoot: hostPoll.shoot }),
    send(msg) {
      const packet = { ...msg, from: "h" };
      if (guest) guest.ingest(packet);
      else queued.push(packet);
    },
    onEnd(result) { hostEnds.push(result); },
  });
  guest = createNetPistols({
    role: "guest",
    quick: true,
    now,
    leftName: "Ada",
    rightName: "Bram",
    selfId: "g",
    peerId: () => "h",
    figures: { left: stub(), right: stub() },
    poll: () => ({ shoot: guestPoll.shoot }),
    send(msg) { host.ingest({ ...msg, from: "g" }); },
    onEnd(result) { guestEnds.push(result); },
  });
  for (const msg of queued.splice(0)) guest.ingest(msg);

  function step(frames, act) {
    let snapH;
    let snapG;
    for (let i = 0; i < frames; i += 1) {
      clock += 1000 / 60;
      hostPoll.shoot = false;
      guestPoll.shoot = false;
      if (act) act();
      snapH = host.update(1 / 60);
      snapG = guest.update(1 / 60);
    }
    return { snapH, snapG };
  }

  function shootRound(hostDelay, guestDelay) {
    let guard = 0;
    while (host.snapshot().phase !== "live" && guard < 400) {
      step(1);
      guard += 1;
    }
    assert.equal(host.snapshot().phase, "live");
    assert.equal(guest.snapshot().banner.title, "Draw!");
    step(guestDelay);
    step(1, () => { guestPoll.shoot = true; });
    step(Math.max(0, hostDelay - guestDelay));
    step(1, () => { hostPoll.shoot = true; });
    guard = 0;
    while (host.snapshot().phase !== "intro" && host.snapshot().phase !== "end" && guard < 200) {
      step(1);
      guard += 1;
    }
  }

  shootRound(12, 2);
  assert.equal(host.snapshot().right.wins, guest.snapshot().right.wins);
  assert.equal(host.snapshot().right.wins, 1);
  shootRound(14, 3);
  step(20);
  assert.equal(hostEnds.length, 1);
  assert.equal(guestEnds.length, 1);
  assert.equal(hostEnds[0].winner, "right");
  assert.equal(guestEnds[0].winner, "right");
  assert.deepEqual(hostEnds[0].wins, guestEnds[0].wins);
  assert.equal(hostEnds[0].wins.right, 2);
}

function testFoulRound() {
  let clock = 8000;
  const now = () => clock;
  let guest;
  const queued = [];
  const guestPoll = { shoot: false };
  const host = createNetPistols({
    role: "host",
    quick: true,
    now,
    peerId: () => "g",
    figures: { left: stub(), right: stub() },
    poll: () => ({ shoot: false }),
    send(msg) {
      const packet = { ...msg, from: "h" };
      if (guest) guest.ingest(packet);
      else queued.push(packet);
    },
  });
  guest = createNetPistols({
    role: "guest",
    quick: true,
    now,
    peerId: () => "h",
    figures: { left: stub(), right: stub() },
    poll: () => ({ shoot: guestPoll.shoot }),
    send(msg) { host.ingest({ ...msg, from: "g" }); },
  });
  for (const msg of queued.splice(0)) guest.ingest(msg);
  let guard = 0;
  while (host.snapshot().phase !== "hold" && guard < 200) {
    clock += 1000 / 60;
    host.update(1 / 60);
    guest.update(1 / 60);
    guard += 1;
  }
  assert.equal(host.snapshot().phase, "hold");
  guestPoll.shoot = true;
  clock += 1000 / 60;
  host.update(1 / 60);
  guest.update(1 / 60);
  guestPoll.shoot = false;
  guard = 0;
  while (host.snapshot().banner.title !== "Too early!" && guard < 30) {
    clock += 1000 / 60;
    host.update(1 / 60);
    guest.update(1 / 60);
    guard += 1;
  }
  assert.equal(host.snapshot().banner.title, "Too early!");
  assert.equal(guest.snapshot().banner.title, "Too early!");
  assert.equal(host.snapshot().left.wins, 1);
  assert.equal(guest.snapshot().left.wins, 1);
  assert.equal(host.snapshot().right.wins, 0);
}

testCode();
testJudge();
testSeat();
testSyncedPistols();
testFoulRound();
console.log("online rules ok");
