/** Shared online rules. No rendering, no network. */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const TIE_GAP = 0.03;
export const LATE_SHOT = 1.15;

export function makeRoomCode() {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const byte of bytes) out += ALPHABET[byte % ALPHABET.length];
  return out;
}

/** Room codes are short and use the duel: channel prefix only. */
export function normalizeCode(value) {
  const clean = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-HJ-NP-Z2-9]{4,6}$/.test(clean)) return "";
  return clean;
}

export function duelChannel(code) {
  const clean = normalizeCode(code);
  if (!clean) return "";
  return `duel:${clean}`;
}

export function judgePistol({ leftTime, rightTime, leftFoul, rightFoul }) {
  const lf = Boolean(leftFoul) || (typeof leftTime === "number" && leftTime < -0.04);
  const rf = Boolean(rightFoul) || (typeof rightTime === "number" && rightTime < -0.04);
  if (lf && rf) {
    return { winner: null, reason: "split", banner: { title: "Too early!", sub: "", kind: "bad" } };
  }
  if (lf) {
    return { winner: "right", reason: "foul", banner: { title: "Too early!", sub: "", kind: "bad" } };
  }
  if (rf) {
    return { winner: "left", reason: "foul", banner: { title: "Too early!", sub: "", kind: "bad" } };
  }
  const lt = shotTime(leftTime);
  const rt = shotTime(rightTime);
  const gapMs = Math.abs(Math.round(lt * 1000) - Math.round(rt * 1000));
  if (gapMs < 30) {
    return { winner: null, reason: "split", banner: { title: "Tie", sub: "", kind: "info" } };
  }
  const winner = lt < rt ? "left" : "right";
  return {
    winner,
    reason: "shot",
    banner: { title: "Hit", sub: "", kind: winner === "left" ? "good" : "bad" },
  };
}

function shotTime(time) {
  if (typeof time !== "number" || Number.isNaN(time)) return 9;
  if (time > LATE_SHOT) return 9;
  return Math.max(0, time);
}

/** A third person is refused. A guest needs a host. A host refuses a taken code. */
export function claimSeat({ role, members }) {
  const others = Array.isArray(members) ? members : [];
  if (others.length >= 2) return { ok: false, reason: "full" };
  if (role === "guest") {
    const host = others.find((member) => member.role === "host");
    if (!host) return { ok: false, reason: "missing" };
    return { ok: true, opponentId: host.id };
  }
  if (others.some((member) => member.role === "host") || others.length > 0) {
    return { ok: false, reason: "full" };
  }
  return { ok: true };
}
