/** Supabase Realtime room. Broadcast carries inputs and match state. Presence carries who is here. */

import { createClient } from "../vendor/supabase.js";
import { sanitizeFigure } from "./cast.js";
import { duelChannel } from "./online-rules.js";

export const SUPABASE_URL = "https://vlubgmlvelzqghlotiex.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_nRs2SxPif7sDkQE3kk0tcA_OW2QTHQG";

export function createPlayer(figure) {
  const clean = sanitizeFigure(figure) || sanitizeFigure({ name: "Player" });
  clean.name = clean.name || "Player";
  return {
    id: crypto.randomUUID(),
    name: clean.name,
    figure: clean,
  };
}

let sharedClient = null;

function client() {
  if (!sharedClient) {
    sharedClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      realtime: { params: { eventsPerSecond: 30 } },
    });
  }
  return sharedClient;
}

/**
 * Join duel:<code> only. Resolves once the channel is subscribed.
 * Call announce() after the room is known to be free and not full.
 */
export function connectRoom({ code, role, player, onEvent }) {
  const topic = duelChannel(code);
  if (!topic.startsWith("duel:")) return Promise.reject(new Error("bad room"));

  const supabase = client();
  const channel = supabase.channel(topic, {
    config: {
      broadcast: { self: false, ack: false },
      presence: { key: player.id },
    },
  });

  const members = new Map();
  const queue = [];
  const replied = new Map();
  let open = false;
  let intentional = false;
  let announced = false;
  let closed = false;
  let opponentId = null;
  let beatTimer = 0;
  let watchTimer = 0;
  let pingTimer = 0;
  let offset = 0;
  let frozen = null;
  const samples = [];

  function emit(type, extra) {
    onEvent({ type, ...extra });
  }

  function publicSelf() {
    return {
      id: player.id,
      role,
      name: player.name,
      figure: player.figure,
    };
  }

  function opponent() {
    return opponentId ? members.get(opponentId) || null : null;
  }

  function others() {
    return [...members.values()];
  }

  function emitRoster() {
    emit("roster", { opponents: others(), opponent: opponent() });
  }

  function note(meta) {
    if (!meta || meta.id === player.id) return;
    if (meta.role !== "host" && meta.role !== "guest") return;
    const figure = sanitizeFigure(meta.figure);
    if (!figure) return;
    figure.name = String(meta.name || figure.name || "Player").slice(0, 22);
    if (role === "host" && meta.role === "host") {
      if (announced && player.id > meta.id) emit("yield");
      return;
    }
    if (role === "host" && meta.role === "guest" && opponentId && opponentId !== meta.id) {
      sendRaw({ type: "full", to: meta.id });
      return;
    }
    if (role === "host" && meta.role === "guest" && !opponentId) opponentId = meta.id;
    if (role === "guest" && meta.role === "host" && !opponentId) opponentId = meta.id;
    const prev = members.get(meta.id);
    const entry = {
      id: meta.id,
      role: meta.role,
      name: figure.name,
      figure,
      beat: performance.now(),
      figureKey: JSON.stringify(figure),
    };
    members.set(meta.id, entry);
    if (!prev || prev.figureKey !== entry.figureKey || prev.name !== entry.name || prev.role !== entry.role) {
      emitRoster();
    }
  }

  function mark(id) {
    const entry = members.get(id);
    if (entry) entry.beat = performance.now();
  }

  function sendRaw(payload) {
    const message = { ...payload, from: player.id };
    if (!open) {
      queue.push(message);
      return;
    }
    const sent = channel.send({ type: "broadcast", event: "msg", payload: message });
    if (sent && typeof sent.catch === "function") sent.catch(() => {});
  }

  channel.on("broadcast", { event: "msg" }, ({ payload }) => {
    if (!payload || typeof payload !== "object") return;
    if (payload.from) mark(payload.from);
    if (payload.type === "ping") {
      if (role === "host") sendRaw({ type: "pong", t: payload.t, hostNow: performance.now(), to: payload.from });
      return;
    }
    if (payload.type === "pong" && payload.to === player.id && role === "guest") {
      const rtt = performance.now() - payload.t;
      if (rtt >= 0 && rtt < 2000 && typeof payload.hostNow === "number") {
        samples.push(payload.hostNow - (payload.t + rtt / 2));
        if (samples.length > 5) samples.shift();
        const sorted = [...samples].sort((a, b) => a - b);
        offset = sorted[Math.floor(sorted.length / 2)];
        if (samples.length <= 5) sendRaw({ type: "clock" });
      }
      return;
    }
    if (payload.type === "knock") {
      if (!announced || role !== "host") return;
      if (payload.role === "host" || (opponentId && payload.from !== opponentId)) {
        sendRaw({ type: "full", to: payload.from });
        return;
      }
      sendRaw({ type: "here", ...publicSelf(), to: payload.from });
      return;
    }
    if (payload.type === "full") {
      if (payload.to === player.id) emit("full");
      return;
    }
    if (payload.type === "here" || payload.type === "hello") {
      note(payload);
      if (payload.type === "hello" && announced && payload.from && payload.from !== player.id) {
        const last = replied.get(payload.from) || 0;
        if (performance.now() - last > 2000) {
          replied.set(payload.from, performance.now());
          sendRaw({ type: "here", ...publicSelf(), to: payload.from });
        }
      }
      return;
    }
    if (payload.type === "bye") {
      if (!payload.from || !members.has(payload.from)) return;
      const wasOpponent = payload.from === opponentId;
      members.delete(payload.from);
      if (wasOpponent) {
        opponentId = null;
        emit("left");
      } else emitRoster();
      return;
    }
    emit("message", { message: payload });
  });

  channel.on("presence", { event: "sync" }, () => {
    const state = channel.presenceState();
    for (const list of Object.values(state)) {
      const meta = Array.isArray(list) ? list[0] : null;
      if (meta) note(meta);
    }
  });

  function announce() {
    announced = true;
    channel.track(publicSelf());
    sendRaw({ type: "hello", ...publicSelf() });
  }

  let dropped = false;
  function detach() {
    if (dropped) return;
    dropped = true;
    clearInterval(beatTimer);
    clearInterval(watchTimer);
    clearInterval(pingTimer);
    channel.unsubscribe();
    supabase.removeChannel(channel);
  }

  function leave() {
    if (closed) return;
    closed = true;
    intentional = true;
    if (open && announced) sendRaw({ type: "bye" });
    channel.untrack();
    detach();
  }

  function watch() {
    const t = performance.now();
    let dropped = false;
    for (const [id, entry] of members) {
      if (t - entry.beat > 3500) {
        members.delete(id);
        if (id === opponentId) {
          opponentId = null;
          emit("left");
          return;
        }
        dropped = true;
      }
    }
    if (dropped) emitRoster();
  }

  const ready = new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      intentional = true;
      detach();
      reject(new Error("timeout"));
    }, 8000);
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        open = true;
        for (const message of queue.splice(0, queue.length)) {
          const sent = channel.send({ type: "broadcast", event: "msg", payload: message });
          if (sent && typeof sent.catch === "function") sent.catch(() => {});
        }
        beatTimer = setInterval(() => {
          if (announced) sendRaw({ type: "hello", ...publicSelf() });
        }, 1000);
        watchTimer = setInterval(watch, 500);
        if (role === "guest") {
          const ping = () => sendRaw({ type: "ping", t: performance.now() });
          ping();
          pingTimer = setInterval(ping, 800);
        }
        resolve();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        intentional = true;
        detach();
        reject(new Error(status));
      } else if (status === "CLOSED" && !intentional) {
        emit("closed");
      }
    });
  });

  return ready.then(() => ({
    id: player.id,
    role,
    announce,
    leave,
    send: sendRaw,
    opponent,
    others,
    now() {
      if (role !== "guest") return performance.now();
      return performance.now() + (frozen == null ? offset : frozen);
    },
    freeze() {
      if (role === "guest" && samples.length) frozen = offset;
    },
    thaw() {
      frozen = null;
    },
    clockReady() {
      return role === "host" || samples.length > 0;
    },
  }));
}
