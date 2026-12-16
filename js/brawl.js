/** Shared yard fight for The Edge (swords) and The Pit (fists). */

const WORD = ["one", "two", "three"];

export const KITS = {
  swords: {
    id: "swords",
    stamina: true,
    guard: false,
    parry: 0.09,
    clock: 40,
    light: { startup: 0.16, active: 0.12, recovery: 0.3, damage: 14, stun: 0.32, cost: 18, block: 0.22 },
    heavy: { startup: 0.34, active: 0.14, recovery: 0.4, damage: 26, stun: 0.46, cost: 32, block: 0.3 },
    dodge: { startup: 0.06, active: 0.18, recovery: 0.18, cost: 22 },
    blockDrain: 14,
    regen: 24,
  },
  fists: {
    id: "fists",
    stamina: false,
    guard: true,
    parry: 0,
    clock: 40,
    light: { startup: 0.1, active: 0.08, recovery: 0.2, damage: 9, stun: 0.26, cost: 0, block: 0.25, guardDmg: 16 },
    heavy: { startup: 0.22, active: 0.12, recovery: 0.32, damage: 18, stun: 0.4, cost: 0, block: 0.6, guardDmg: 30 },
    dodge: { startup: 0.05, active: 0.16, recovery: 0.16, cost: 0 },
    guardRegen: 18,
  },
};

const EMPTY = { light: false, heavy: false, dodge: false, block: false };

export function createBrawl(opts) {
  const kit = KITS[opts.kind];
  const left = makeFighter("left", opts.left);
  const right = makeFighter("right", opts.right);
  const fighters = { left, right };
  const state = {
    phase: "intro",
    t: 0,
    fightT: 0,
    round: 1,
    wins: { left: 0, right: 0 },
    banner: { title: opts.kind === "swords" ? "The Edge" : "The Pit", sub: "Round one", kind: "info" },
    note: "",
    noteT: 0,
    match: false,
    ended: false,
    events: [],
  };

  function emit(event) {
    state.events.push(event);
  }

  function say(title, sub, kind, time = 0.8) {
    state.banner = { title, sub, kind };
    state.noteT = time;
  }

  function tryStart(f, name) {
    const move = kit[name];
    if (!move) return false;
    if (kit.stamina && f.stamina < move.cost) {
      f.buffer = null;
      if (f.brain === "human") {
        say("No wind", "Let it come back.", "bad", 0.55);
        emit({ type: "nowind", side: f.side });
      }
      return false;
    }
    if (kit.stamina) f.stamina = Math.max(0, f.stamina - move.cost);
    f.state = name === "dodge" ? "dodge" : "move";
    f.moveName = name;
    f.moveT = 0;
    f.didHit = false;
    f.buffer = null;
    f.figure.play(name);
    emit({ type: "swing", side: f.side, move: name });
    return true;
  }

  function queue(f, name) {
    f.buffer = name;
    f.bufferT = 0.14;
  }

  function readCommand(f, foe) {
    if (state.phase !== "fight") return EMPTY;
    if (f.state === "ko" || f.state === "win" || f.state === "hitstun") return EMPTY;
    if (f.brain === "human") return f.poll ? f.poll() : EMPTY;
    return aiCommand(f, foe);
  }

  function aiCommand(f, foe) {
    const ai = f.ai;
    if (f.state !== "idle" && f.state !== "block") return EMPTY;
    if (ai.holdBlock > 0) {
      ai.holdBlock -= ai.dt;
      return { ...EMPTY, block: true };
    }
    ai.wait -= ai.dt;
    if (ai.wait > 0) return EMPTY;
    const plan = decide(f, foe);
    ai.wait = 0.2 + Math.random() * 0.22;
    if (plan === "block") {
      ai.holdBlock = 0.25 + Math.random() * 0.4;
      return { ...EMPTY, block: true };
    }
    if (plan === "light" || plan === "heavy" || plan === "dodge") {
      return { light: plan === "light", heavy: plan === "heavy", dodge: plan === "dodge", block: false };
    }
    return EMPTY;
  }

  function decide(f, foe) {
    const foeMove = foe.state === "move" ? kit[foe.moveName] : null;
    const foeStartup = foeMove && foe.moveT < foeMove.startup;
    const foeRecovery = foeMove && foe.moveT > foeMove.startup + foeMove.active;
    if (f.state === "block" && f.blockT > 0.75) return Math.random() < 0.5 ? "dodge" : "light";
    if (foeStartup) {
      const heavy = foe.moveName === "heavy";
      const roll = Math.random();
      if (heavy) {
        if (roll < 0.34) return "dodge";
        if (roll < 0.78) return "block";
        return canPay(f, "light") ? "light" : "dodge";
      }
      if (roll < 0.22) return "block";
      if (roll < 0.4) return "dodge";
      return canPay(f, "light") ? "light" : "block";
    }
    if (foeRecovery && canPay(f, "light")) return Math.random() < 0.72 ? "light" : "heavy";
    if (kit.stamina && f.stamina < 22) return "idle";
    const roll = Math.random();
    if (roll < 0.4) return canPay(f, "light") ? "light" : "idle";
    if (roll < 0.62) return canPay(f, "heavy") ? "heavy" : "light";
    if (roll < 0.76) return "block";
    if (roll < 0.88) return canPay(f, "dodge") ? "dodge" : "idle";
    return "idle";
  }

  function canPay(f, name) {
    if (!kit.stamina) return true;
    return f.stamina >= kit[name].cost;
  }

  function advance(f, cmd, dt) {
    f.dt = dt;
    if (cmd.light) queue(f, "light");
    if (cmd.heavy) queue(f, "heavy");
    if (cmd.dodge) queue(f, "dodge");
    f.wantBlock = Boolean(cmd.block);
    if (f.buffer) {
      f.bufferT -= dt;
      if (f.bufferT <= 0) f.buffer = null;
    }

    if (f.state === "hitstun") {
      f.stunT -= dt;
      if (f.stunT <= 0) {
        f.state = "idle";
        f.figure.play("idle");
      }
      return;
    }

    if (f.state === "move" || f.state === "dodge") {
      f.moveT += dt;
      const move = kit[f.moveName];
      const total = move.startup + move.active + move.recovery;
      if (f.moveT >= total) {
        f.state = "idle";
        f.moveName = null;
        f.figure.play("idle");
      }
      return;
    }

    if (f.state === "block") {
      f.blockT += dt;
      if (f.buffer && tryStart(f, f.buffer)) return;
      if (!f.wantBlock) {
        f.state = "idle";
        f.figure.play("idle");
        return;
      }
      if (kit.stamina) {
        f.stamina -= kit.blockDrain * dt;
        if (f.stamina <= 0) {
          f.stamina = 0;
          f.state = "hitstun";
          f.stunT = 0.48;
          f.buffer = null;
          f.figure.play("hit");
          say("Wind broken", `${f.name} had nothing left to parry.`, "bad", 0.7);
          emit({ type: "break", side: f.side });
        }
      }
      return;
    }

    if (f.state === "idle") {
      f.figure.play("idle");
      if (f.buffer && tryStart(f, f.buffer)) return;
      if (f.wantBlock) {
        f.state = "block";
        f.blockT = 0;
        f.figure.play("block");
      }
    }
  }

  function striking(f) {
    if (f.state !== "move" || f.didHit) return false;
    const move = kit[f.moveName];
    const prev = f.moveT - (f.dt || 0);
    return prev < move.startup && f.moveT >= move.startup;
  }

  function inIFrames(f) {
    if (f.state !== "dodge") return false;
    const move = kit.dodge;
    return f.moveT >= move.startup && f.moveT <= move.startup + move.active;
  }

  function resolve(atk, def) {
    if (!striking(atk)) return;
    const move = kit[atk.moveName];
    atk.didHit = true;
    if (inIFrames(def) || def.state === "ko" || def.state === "win") return;
    const snap = {
      state: def.state,
      blockT: def.blockT,
      guard: def.guard,
    };

    if (snap.state === "block" && kit.parry && snap.blockT <= kit.parry) {
      atk.state = "hitstun";
      atk.stunT = 0.42;
      atk.moveName = null;
      atk.buffer = null;
      atk.figure.play("hit");
      def.stamina = Math.min(100, def.stamina + 14);
      say("Parry", `${def.name} turned it aside.`, "good", 0.6);
      emit({ type: "parry", side: def.side });
      return;
    }

    let damage = move.damage;
    let stun = move.stun;
    let blocked = false;

    if (snap.state === "block" && kit.guard) {
      if (snap.guard <= move.guardDmg) {
        def.guard = 0;
        damage = move.damage;
        stun = 0.62;
        say("Guard broke", `${def.name} is open.`, "bad", 0.7);
        emit({ type: "break", side: def.side });
      } else {
        def.guard -= move.guardDmg;
        damage = Math.max(1, Math.round(move.damage * move.block));
        stun = 0.14;
        blocked = true;
      }
    } else if (snap.state === "block") {
      damage = Math.max(1, Math.round(move.damage * move.block));
      stun = 0.15;
      blocked = true;
      def.stamina = Math.max(0, def.stamina - 8);
    }

    def.hp = Math.max(0, def.hp - damage);
    def.state = "hitstun";
    def.stunT = stun;
    def.moveName = null;
    def.buffer = null;
    def.figure.play("hit");
    def.flash = 0.62;
    emit({ type: "hit", side: def.side, amount: damage, blocked, move: atk.moveName });
  }

  function koCheck() {
    const leftDown = left.hp <= 0;
    const rightDown = right.hp <= 0;
    if (!leftDown && !rightDown) return;
    if (leftDown && rightDown) {
      left.hp = left.hpPrev;
      right.hp = right.hpPrev;
      left.state = "idle";
      right.state = "idle";
      left.figure.play("idle");
      right.figure.play("idle");
      say("Clinch", "You dropped together. The round holds.", "info", 0.9);
      emit({ type: "clinch" });
      return;
    }
    const winner = leftDown ? "right" : "left";
    const loser = leftDown ? "left" : "right";
    state.wins[winner] += 1;
    fighters[loser].state = "ko";
    fighters[loser].figure.play("ko");
    fighters[winner].state = "win";
    fighters[winner].figure.play("win");
    state.phase = "ko";
    state.t = 0;
    state.koWinner = winner;
    say(
      state.wins[winner] >= 2 ? "Settled" : "Down",
      `${fighters[winner].name} takes the round.`,
      winner === "left" ? "good" : "bad",
      1.4,
    );
    emit({ type: "ko", side: loser });
    if (state.wins[winner] >= 2) state.match = true;
  }

  function timeCheck() {
    if (state.fightT < kit.clock) return;
    if (left.hp === right.hp) {
      state.fightT = kit.clock - 8;
      say("Still even", "The clock gives you another breath.", "info", 0.8);
      return;
    }
    const winner = left.hp > right.hp ? "left" : "right";
    state.wins[winner] += 1;
    const loser = winner === "left" ? "right" : "left";
    fighters[loser].state = "ko";
    fighters[loser].figure.play("ko");
    fighters[winner].state = "win";
    fighters[winner].figure.play("win");
    state.phase = "ko";
    state.t = 0;
    state.koWinner = winner;
    say("Time", `${fighters[winner].name} still has more left.`, winner === "left" ? "good" : "bad", 1.2);
    if (state.wins[winner] >= 2) state.match = true;
    emit({ type: "ko", side: loser });
  }

  function resetRound() {
    for (const f of [left, right]) {
      f.hp = 100;
      f.hpTrail = 100;
      f.stamina = 100;
      f.guard = 100;
      f.state = "idle";
      f.moveName = null;
      f.buffer = null;
      f.didHit = false;
      f.flash = 0;
      f.figure.flash(0);
      f.figure.play("idle");
      f.ai.wait = 0.35 + Math.random() * 0.3;
      f.ai.holdBlock = 0;
    }
    state.round += 1;
    state.phase = "intro";
    state.t = 0;
    state.fightT = 0;
    state.banner = {
      title: `Round ${WORD[state.round - 1] || state.round}`,
      sub: `${state.wins.left} — ${state.wins.right}`,
      kind: "info",
    };
  }

  function endMatch() {
    if (state.ended) return;
    state.ended = true;
    state.phase = "end";
    const winner = state.wins.left > state.wins.right ? "left" : "right";
    if (opts.onEnd) {
      opts.onEnd({
        winner,
        wins: { ...state.wins },
        kind: opts.kind,
        youWon: winner === "left",
      });
    }
  }

  function update(dt) {
    state.events = [];
    if (state.noteT > 0) state.noteT -= dt;
    state.t += dt;

    if (state.phase === "intro") {
      if (state.t > 1.0) {
        state.phase = "fight";
        state.t = 0;
        state.banner = { title: "Go", sub: "The yard is open.", kind: "good" };
        state.noteT = 0.45;
      }
    } else if (state.phase === "fight") {
      state.fightT += dt;
      left.hpPrev = left.hp;
      right.hpPrev = right.hp;
      noticeThreat(left, right, dt);
      noticeThreat(right, left, dt);
      left.ai.dt = dt;
      right.ai.dt = dt;
      const leftCmd = readCommand(left, right);
      const rightCmd = readCommand(right, left);
      advance(left, leftCmd, dt);
      advance(right, rightCmd, dt);
      resolve(left, right);
      resolve(right, left);
      koCheck();
      if (state.phase === "fight") timeCheck();
      regen(left, dt);
      regen(right, dt);
    } else if (state.phase === "ko") {
      if (state.t > 1.55) {
        if (state.match) endMatch();
        else resetRound();
      }
    }

    for (const f of [left, right]) {
      f.flash = Math.max(0, (f.flash || 0) - dt * 6);
      f.figure.flash(f.flash);
      if (f.hpTrail > f.hp) f.hpTrail += (f.hp - f.hpTrail) * Math.min(1, dt * 2.2);
      else f.hpTrail = f.hp;
      f.figure.update(dt);
    }

    if (state.noteT <= 0 && state.phase === "fight") {
      state.banner = { title: "", sub: "", kind: "info" };
    }

    return snapshot();
  }

  function regen(f, dt) {
    if (kit.stamina && f.state !== "block" && f.state !== "ko") {
      const rate = f.state === "idle" ? kit.regen : kit.regen * 0.4;
      f.stamina = Math.min(100, f.stamina + rate * dt);
    }
    if (kit.guard && f.state !== "block" && f.state !== "ko") {
      f.guard = Math.min(100, f.guard + kit.guardRegen * dt);
    }
  }

  function noticeThreat(f, foe, dt) {
    if (f.brain !== "ai") return;
    if (foe.state === "move" && foe.moveT <= dt + 0.0001) {
      const move = kit[foe.moveName];
      if (foe.moveT < move.startup) {
        const react = foe.moveName === "heavy" ? 0.1 + Math.random() * 0.12 : 0.16 + Math.random() * 0.12;
        f.ai.wait = Math.min(f.ai.wait, react);
      }
    }
  }

  function bar(f, key) {
    if (key === "hp") return f.hp / 100;
    if (key === "trail") return f.hpTrail / 100;
    if (key === "stamina") return kit.stamina ? f.stamina / 100 : null;
    if (key === "guard") return kit.guard ? f.guard / 100 : null;
    return null;
  }

  function sideSnap(f) {
    return {
      name: f.name,
      hp: bar(f, "hp"),
      trail: bar(f, "trail"),
      stamina: bar(f, "stamina"),
      guard: bar(f, "guard"),
      wins: state.wins[f.side],
    };
  }

  function snapshot() {
    const timeLeft = state.phase === "fight" ? Math.max(0, kit.clock - state.fightT) : null;
    return {
      kind: opts.kind,
      phase: state.phase,
      banner: state.banner,
      round: state.round,
      timeLeft,
      paused: false,
      ended: state.ended,
      left: sideSnap(left),
      right: sideSnap(right),
      events: state.events.slice(),
    };
  }

  left.figure.play("idle");
  right.figure.play("idle");
  return {
    update,
    snapshot,
    debug: opts.debug ? { left, right, kit } : null,
  };
}

function makeFighter(side, spec) {
  return {
    side,
    name: spec.name,
    brain: spec.brain,
    figure: spec.figure,
    poll: spec.poll,
    hp: 100,
    hpPrev: 100,
    hpTrail: 100,
    stamina: 100,
    guard: 100,
    state: "idle",
    moveName: null,
    moveT: 0,
    stunT: 0,
    blockT: 0,
    didHit: false,
    buffer: null,
    bufferT: 0,
    wantBlock: false,
    flash: 0,
    ai: { wait: 0.45, holdBlock: 0, dt: 0 },
  };
}
