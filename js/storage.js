import { sanitizeFigure } from "./cast.js";

const KEY = "duel.hollis-yard.v1";

const EMPTY = { you: null, second: null, mute: false };

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const data = JSON.parse(raw);
    return {
      you: sanitizeFigure(data.you),
      second: sanitizeFigure(data.second),
      mute: Boolean(data.mute),
    };
  } catch {
    return { ...EMPTY };
  }
}

export function writeSave(save) {
  const next = {
    you: sanitizeFigure(save.you),
    second: sanitizeFigure(save.second),
    mute: Boolean(save.mute),
  };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
