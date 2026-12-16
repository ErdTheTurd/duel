/** The Mark. Wait for the word, then draw. Early is a foul. */

const WORD = ["one", "two", "three"];

function fmt(time) {
  if (typeof time !== "number" || time >= 8) return "late";
  return `${time.toFixed(2)}s`;
}

export function createPistols(opts) {
  const left = sideState("left", opts.left);
  const right = sideState("right", opts.right);
  const state = {
    round: 1,
    wins: { left: 0, right: 0 },
    phase: "intro",
    t: 0,
    holdFor: 2,
    liveT: 0,
    aiAt: 0.35,
    feintAt: -1,
    feinted: false,
    reason: "",
    winner: null,
    match: false,
    ended: false,
    banner: { title: "The Mark", sub: "Round one", kind: "info" },
    events: [],
  };

  function emit(event) {
    state.events.push(event);
    if (opts.onEvent) opts.onEvent(event);
  }

  function hideGuns() {
    if (left.figure.weapon) left.figure.weapon.visible = false;
    if (right.figure.weapon) right.figure.weapon.visible = false;
  }

  function beginHold() {
    state.phase = "hold";
    state.t = 0;
    state.liveT = 0;
    state.holdFor = opts.quick ? 0.45 : 1.35 + Math.random() * 2.05;
    state.aiAt = 0.26 + Math.random() * 0.2;
    state.feintAt = Math.random() < 0.6 ? 0.45 + Math.random() * Math.max(0.2, state.holdFor - 0.8) : -1;
    state.feinted = false;
    left.time = null;
    right.time = null;
    state.winner = null;
    state.reason = "";
    state.banner = { title: "Hold", sub: "Wait for the word", kind: "hold" };
    left.figure.play("idle");
    right.figure.play("idle");
    hideGuns();
  }

  function goLive() {
    state.phase = "live";
    state.liveT = 0;
    state.t = 0;
    state.banner = { title: "Draw", sub: "Now", kind: "good" };
    emit({ type: "draw" });
  }

  function award(winner, reason, banner) {
    state.phase = "resolve";
    state.t = 0;
    state.winner = winner;
    state.reason = reason;
    state.banner = banner;
    if (winner) {
      state.wins[winner] += 1;
      if (state.wins[winner] >= 2) state.match = true;
    }
  }

  function foul(side) {
    const fig = side === "left" ? left.figure : right.figure;
    if (fig.weapon) fig.weapon.visible = true;
    fig.play("foul");
    const other = side === "left" ? "right" : "left";
    const name = side === "left" ? left.name : right.name;
    award(other, "foul", {
      title: "Foul",
      sub: `${name} moved on the hold.`,
      kind: "bad",
    });
    emit({ type: "foul", side });
  }

  function fire(side, time) {
    const who = side === "left" ? left : right;
    if (who.time != null) return;
    who.time = time;
    if (who.figure.weapon) who.figure.weapon.visible = true;
    who.figure.play("draw");
    emit({ type: "shot", side });
  }

  function finishExchange() {
    if (state.phase === "resolve") return;
    if (left.time == null) left.time = 9;
    if (right.time == null) right.time = 9;
    const gap = Math.abs(left.time - right.time);
    if (gap < 0.03) {
      award(null, "split", {
        title: "Split",
        sub: "Too close. The mark is run again.",
        kind: "info",
      });
      return;
    }
    const winner = left.time < right.time ? "left" : "right";
    const loser = winner === "left" ? "right" : "left";
    const loserFig = loser === "left" ? left.figure : right.figure;
    const loserState = loser === "left" ? left : right;
    loserFig.play("hit");
    loserState.flash = 1;
    emit({ type: "hit", side: loser, amount: 1 });
    const who = winner === "left" ? left : right;
    award(winner, "shot", {
      title: `${who.name} takes it`,
      sub: `${fmt(left.time)} against ${fmt(right.time)}`,
      kind: winner === "left" ? "good" : "bad",
    });
  }

  function bothResolved() {
    return left.time != null && right.time != null;
  }

  function update(dt) {
    state.events = [];
    state.t += dt;
    const poll = opts.poll ? opts.poll() : { p1: false, p2: false };

    if (state.phase === "intro") {
      if (state.t > 1.05) beginHold();
    } else if (state.phase === "hold") {
      const p1 = poll.p1;
      const p2 = right.brain !== "ai" && poll.p2;
      if (p1 && p2) {
        if (left.figure.weapon) left.figure.weapon.visible = true;
        if (right.figure.weapon) right.figure.weapon.visible = true;
        left.figure.play("foul");
        right.figure.play("foul");
        state.phase = "between";
        state.t = 0;
        state.reason = "split";
        state.banner = { title: "Double foul", sub: "Both jumped. Run it again.", kind: "bad" };
        emit({ type: "foul", side: "both" });
      } else if (p1) foul("left");
      else if (p2) foul("right");
      else {
        if (!state.feinted && state.feintAt > 0 && state.t >= state.feintAt) {
          state.feinted = true;
          right.figure.play("twitch");
        }
        if (state.t >= state.holdFor) goLive();
      }
    } else if (state.phase === "live") {
      state.liveT += dt;
      if (poll.p1 || (opts.quick && state.liveT > 0.16)) fire("left", opts.quick && !poll.p1 ? 0.16 : state.liveT);
      if (right.brain === "ai") {
        if (state.liveT >= state.aiAt) fire("right", state.aiAt);
      } else if (poll.p2) fire("right", state.liveT);
      if (bothResolved()) finishExchange();
      else if (state.liveT > 1.15) finishExchange();
    } else if (state.phase === "resolve") {
      if (state.t > 1.65) {
        if (state.match) endMatch();
        else {
          if (state.reason !== "split") state.round += 1;
          state.phase = "between";
          state.t = 0;
          state.banner = {
            title: `Round ${WORD[state.round - 1] || state.round}`,
            sub: `${state.wins.left} — ${state.wins.right}`,
            kind: "info",
          };
        }
      }
    } else if (state.phase === "between") {
      if (state.t > 0.85) beginHold();
    }

    left.flash = Math.max(0, left.flash - dt * 5);
    right.flash = Math.max(0, right.flash - dt * 5);
    left.figure.flash(left.flash);
    right.figure.flash(right.flash);
    left.figure.update(dt);
    right.figure.update(dt);
    return snapshot();
  }

  function endMatch() {
    if (state.ended) return;
    state.ended = true;
    state.phase = "end";
    const winner = state.wins.left >= 2 ? "left" : state.wins.right >= 2 ? "right" : state.winner;
    const loser = winner === "left" ? "right" : "left";
    (winner === "left" ? left : right).figure.play("win");
    (loser === "left" ? left : right).figure.play("ko");
    if (opts.onEnd) {
      opts.onEnd({
        winner,
        wins: { ...state.wins },
        kind: "pistols",
        youWon: winner === "left",
      });
    }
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
        name: left.name,
        hp: null,
        trail: null,
        stamina: null,
        guard: null,
        wins: state.wins.left,
      },
      right: {
        name: right.name,
        hp: null,
        trail: null,
        stamina: null,
        guard: null,
        wins: state.wins.right,
      },
      events: state.events.slice(),
    };
  }

  hideGuns();
  left.figure.play("idle");
  right.figure.play("idle");

  return { update, snapshot };
}

function sideState(side, spec) {
  return {
    side,
    name: spec.name,
    brain: spec.brain,
    figure: spec.figure,
    time: null,
    flash: 0,
  };
}
