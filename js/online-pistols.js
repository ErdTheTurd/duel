/** Host-judged pistols. Both clients share one draw time and the host's result. */

import { judgePistol } from "./online-rules.js";

const LATE_MS = 1150;
const GRACE_MS = 350;

export function createNetPistols(opts) {
  const role = opts.role === "guest" ? "guest" : "host";
  const me = role === "host" ? "left" : "right";
  const figures = opts.figures;
  const inbox = [];
  let capturing = false;
  const state = {
    phase: "wait",
    round: 1,
    wins: { left: 0, right: 0 },
    hp: { left: 1, right: 1 },
    trail: { left: 1, right: 1 },
    banner: { title: "Round 1", sub: "", kind: "info" },
    events: [],
    ended: false,
    drawAt: 0,
    holdAt: 0,
    feintAt: -1,
    feinted: false,
    leftTime: null,
    rightTime: null,
    leftFoul: false,
    rightFoul: false,
    firedLocal: false,
    heard: { left: false, right: false },
    reason: "",
    match: false,
    winner: null,
    flash: { left: 0, right: 0 },
    t: 0,
    foulWait: 0,
    repeat: null,
    repeatT: 0,
    resolved: false,
    attempt: 0,
    armed: false,
    waitT: 0,
    lastResolve: null,
    resolveSend: 0,
  };

  function fig(side) {
    return side === "left" ? figures.left : figures.right;
  }

  function pushEvent(event) {
    if (capturing) state.events.push(event);
    else inbox.push(event);
  }

  function hideGuns() {
    if (figures.left.weapon) figures.left.weapon.visible = false;
    if (figures.right.weapon) figures.right.weapon.visible = false;
  }

  function showGun(side) {
    const weapon = fig(side).weapon;
    if (weapon) weapon.visible = true;
  }

  function peer() {
    return opts.peerId ? opts.peerId() : "";
  }

  function applySchedule(msg) {
    state.phase = "intro";
    state.round = msg.round || 1;
    state.wins = {
      left: Number(msg.wins && msg.wins.left) || 0,
      right: Number(msg.wins && msg.wins.right) || 0,
    };
    state.hp = {
      left: typeof msg.hp?.left === "number" ? msg.hp.left : 1,
      right: typeof msg.hp?.right === "number" ? msg.hp.right : 1,
    };
    state.trail = { left: state.hp.left, right: state.hp.right };
    state.holdAt = msg.holdAt;
    state.drawAt = msg.drawAt;
    state.feintAt = typeof msg.feintAt === "number" ? msg.feintAt : -1;
    state.feinted = false;
    state.leftTime = null;
    state.rightTime = null;
    state.leftFoul = false;
    state.rightFoul = false;
    state.firedLocal = false;
    state.heard = { left: false, right: false };
    state.reason = "";
    state.winner = null;
    state.match = false;
    state.resolved = false;
    state.foulWait = 0;
    state.attempt = msg.attempt || state.attempt;
    state.repeat = null;
    state.repeatT = 0;
    state.lastResolve = null;
    state.t = 0;
    state.banner = { title: `Round ${state.round}`, sub: "", kind: "info" };
    hideGuns();
    fig("left").play("idle");
    fig("right").play("idle");
    if (opts.freeze) opts.freeze();
  }

  function arm(round, wins, hp) {
    state.attempt += 1;
    const t = opts.now();
    const holdFor = opts.quick ? 0.45 : 1.35 + Math.random() * 2.05;
    const holdAt = t + 1050;
    const drawAt = holdAt + holdFor * 1000;
    let feintAt = -1;
    if (!opts.quick && Math.random() < 0.6) {
      const span = Math.max(0.2, holdFor - 0.8);
      feintAt = holdAt + (0.45 + Math.random() * span) * 1000;
      if (feintAt > drawAt - 200) feintAt = -1;
    }
    const msg = {
      type: "schedule",
      round,
      wins: { left: wins.left, right: wins.right },
      hp: { left: hp.left, right: hp.right },
      holdAt,
      drawAt,
      feintAt,
      attempt: state.attempt,
    };
    applySchedule(msg);
    opts.send(msg);
  }

  function hostResolve() {
    if (state.resolved || state.ended) return;
    state.resolved = true;
    const judged = judgePistol({
      leftTime: state.leftTime,
      rightTime: state.rightTime,
      leftFoul: state.leftFoul,
      rightFoul: state.rightFoul,
    });
    const wins = { left: state.wins.left, right: state.wins.right };
    const hp = { left: state.hp.left, right: state.hp.right };
    if (judged.winner) wins[judged.winner] += 1;
    if (judged.reason === "shot" && judged.winner) {
      const loser = judged.winner === "left" ? "right" : "left";
      hp[loser] = Math.max(0, hp[loser] - 0.5);
    }
    const msg = {
      type: "resolve",
      winner: judged.winner,
      reason: judged.reason,
      banner: judged.banner,
      wins,
      hp,
      match: wins.left >= 2 || wins.right >= 2,
      round: state.round,
      attempt: state.attempt,
    };
    state.lastResolve = msg;
    state.resolveSend = 0;
    applyResolve(msg);
    opts.send(msg);
  }

  function applyResolve(msg) {
    if (msg.attempt !== state.attempt) return;
    if (state.phase === "resolve" || state.phase === "end" || state.ended) return;
    const prevHp = { left: state.hp.left, right: state.hp.right };
    state.phase = "resolve";
    state.t = 0;
    state.reason = msg.reason;
    state.winner = msg.winner;
    state.wins = {
      left: Number(msg.wins.left) || 0,
      right: Number(msg.wins.right) || 0,
    };
    state.hp = {
      left: typeof msg.hp?.left === "number" ? msg.hp.left : state.hp.left,
      right: typeof msg.hp?.right === "number" ? msg.hp.right : state.hp.right,
    };
    state.banner = msg.banner || { title: "Hit", sub: "", kind: "info" };
    state.match = Boolean(msg.match);
    state.repeat = null;
    state.resolved = true;
    if (opts.thaw) opts.thaw();
    if (msg.reason === "shot" && msg.winner) {
      const loser = msg.winner === "left" ? "right" : "left";
      if (!state.heard[msg.winner]) {
        showGun(msg.winner);
        fig(msg.winner).play("draw");
        pushEvent({ type: "shot", side: msg.winner });
        state.heard[msg.winner] = true;
      }
      state.trail[loser] = prevHp[loser];
      fig(loser).play("hit");
      state.flash[loser] = 1;
      pushEvent({ type: "hit", side: loser, amount: 0.5 });
    } else if (msg.reason === "foul" && msg.winner) {
      const loser = msg.winner === "left" ? "right" : "left";
      if (!state.heard[loser]) {
        showGun(loser);
        fig(loser).play("foul");
        pushEvent({ type: "foul", side: loser });
        state.heard[loser] = true;
      }
    } else if (msg.reason === "split" && state.banner.title === "Too early!") {
      showGun("left");
      showGun("right");
      fig("left").play("foul");
      fig("right").play("foul");
      pushEvent({ type: "foul", side: "both" });
    }
  }

  function endMatch() {
    if (state.ended) return;
    state.ended = true;
    state.phase = "end";
    const winner = state.wins.left >= 2 ? "left" : state.wins.right >= 2 ? "right" : state.winner;
    if (winner) {
      const loser = winner === "left" ? "right" : "left";
      fig(winner).play("win");
      fig(loser).play("ko");
      pushEvent({ type: "ko", side: loser });
    }
    if (opts.onEnd && winner) {
      opts.onEnd({
        winner,
        wins: { left: state.wins.left, right: state.wins.right },
        kind: "pistols",
      });
    }
  }

  function localShoot() {
    if (state.ended || state.firedLocal) return;
    if (state.phase !== "hold" && state.phase !== "live") return;
    const t = opts.now();
    if (t < state.drawAt - 40) {
      state.firedLocal = true;
      state[`${me}Foul`] = true;
      state.heard[me] = true;
      showGun(me);
      fig(me).play("foul");
      pushEvent({ type: "foul", side: me });
      state.repeat = { type: "foul", side: me, attempt: state.attempt };
      state.repeatT = 0;
      opts.send(state.repeat);
      if (role === "host") state.foulWait = 0.18;
      return;
    }
    const reaction = Math.max(0, (t - state.drawAt) / 1000);
    state.firedLocal = true;
    state[`${me}Time`] = reaction;
    state.heard[me] = true;
    showGun(me);
    fig(me).play("draw");
    pushEvent({ type: "shot", side: me });
    state.repeat = { type: "shot", side: me, time: reaction, attempt: state.attempt };
    state.repeatT = 0;
    opts.send(state.repeat);
  }

  function noteRemote(kind, msg) {
    if (!peer() || msg.from !== peer()) return;
    if (msg.attempt !== state.attempt) return;
    const side = role === "host" ? "right" : "left";
    if (kind === "foul") {
      if (state[`${side}Foul`]) return;
      state[`${side}Foul`] = true;
      if (!state.heard[side]) {
        showGun(side);
        fig(side).play("foul");
        pushEvent({ type: "foul", side });
        state.heard[side] = true;
      }
      if (role === "host") {
        if (state.leftFoul && state.rightFoul) hostResolve();
        else state.foulWait = Math.max(state.foulWait, 0.18);
      }
      return;
    }
    if (state[`${side}Time`] == null && typeof msg.time === "number") state[`${side}Time`] = msg.time;
    if (state[`${side}Foul`]) return;
    if (!state.heard[side]) {
      state.heard[side] = true;
      showGun(side);
      fig(side).play("draw");
      pushEvent({ type: "shot", side });
    }
  }

  function ingest(msg) {
    if (!msg || state.ended) return;
    if (msg.type === "schedule" && role === "guest") {
      if (peer() && msg.from !== peer()) return;
      applySchedule(msg);
      return;
    }
    if (msg.type === "shot") noteRemote("shot", msg);
    if (msg.type === "foul") noteRemote("foul", msg);
    if (msg.type === "resolve" && role === "guest") {
      if (peer() && msg.from !== peer()) return;
      applyResolve(msg);
    }
  }

  function update(dt) {
    state.events = inbox.splice(0, inbox.length);
    capturing = true;
    const poll = opts.poll ? opts.poll() : {};
    if (poll.shoot) localShoot();
    const t = opts.now();

    if (role === "host" && !state.armed) {
      if (!opts.ready || opts.ready()) {
        arm(1, { left: 0, right: 0 }, { left: 1, right: 1 });
        state.armed = true;
      } else {
        state.waitT += dt;
        if (state.waitT > 4 && opts.onWaitFail) opts.onWaitFail();
      }
    }

    if (state.repeat && (state.phase === "hold" || state.phase === "live")) {
      state.repeatT += dt;
      if (state.repeatT > 0.15) {
        state.repeatT = 0;
        opts.send(state.repeat);
      }
    }

    if (state.phase === "intro" && t >= state.holdAt) {
      state.phase = "hold";
      state.banner = { title: "Wait", sub: "", kind: "hold" };
      hideGuns();
      fig("left").play("idle");
      fig("right").play("idle");
    } else if (state.phase === "hold" && t >= state.drawAt) {
      state.phase = "live";
      state.banner = { title: "Draw!", sub: "", kind: "good" };
      pushEvent({ type: "draw" });
    } else if (state.phase === "hold" && !state.feinted && state.feintAt > 0 && t >= state.feintAt) {
      state.feinted = true;
      fig("right").play("twitch");
    }

    if (role === "host" && state.foulWait > 0 && !state.resolved) {
      state.foulWait -= dt;
      if (state.foulWait <= 0 && (state.leftFoul || state.rightFoul)) hostResolve();
    }

    if (role === "host" && state.phase === "live" && !state.resolved && state.foulWait <= 0) {
      const both = state.leftTime != null && state.rightTime != null;
      const late = t > state.drawAt + LATE_MS + GRACE_MS;
      if (both || late) hostResolve();
    }

    if (state.phase === "resolve") {
      state.t += dt;
      if (role === "host" && state.lastResolve) {
        state.resolveSend += dt;
        if (state.resolveSend > 0.25) {
          state.resolveSend = 0;
          opts.send(state.lastResolve);
        }
      }
      if (state.t > 1.65) {
        if (state.match || state.wins.left >= 2 || state.wins.right >= 2) {
          if (role === "host" || state.match) endMatch();
        } else if (role === "host") {
          const nextRound = state.reason === "split" ? state.round : state.round + 1;
          arm(nextRound, state.wins, state.hp);
        }
      }
    }

    for (const side of ["left", "right"]) {
      state.flash[side] = Math.max(0, state.flash[side] - dt * 5);
      fig(side).flash(state.flash[side]);
      fig(side).update(dt);
    }
    capturing = false;
    return snapshot();
  }

  function snapshot() {
    return {
      kind: "pistols",
      phase: state.phase,
      banner: state.banner,
      round: state.round,
      timeLeft: null,
      paused: false,
      ended: state.ended,
      left: {
        name: opts.leftName || "Player 1",
        hp: state.hp.left,
        trail: state.trail.left,
        stamina: null,
        guard: null,
        wins: state.wins.left,
      },
      right: {
        name: opts.rightName || "Player 2",
        hp: state.hp.right,
        trail: state.trail.right,
        stamina: null,
        guard: null,
        wins: state.wins.right,
      },
      events: state.events.slice(),
    };
  }

  hideGuns();
  fig("left").play("idle");
  fig("right").play("idle");
  if (role === "host" && typeof opts.ready !== "function") {
    arm(1, { left: 0, right: 0 }, { left: 1, right: 1 });
    state.armed = true;
  }

  return { update, snapshot, ingest };
}
