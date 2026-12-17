const down = new Set();
const queued = new Set();

let attached = false;

function swallow(event) {
  const tag = event.target && event.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON" || tag === "A") return false;
  return ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter"].includes(event.code);
}

export function attachInput() {
  if (attached) return;
  attached = true;
  window.addEventListener("keydown", (event) => {
    if (event.repeat) return;
    if (swallow(event)) event.preventDefault();
    down.add(event.code);
    queued.add(event.code);
  });
  window.addEventListener("keyup", (event) => {
    down.delete(event.code);
  });
  window.addEventListener("blur", () => {
    down.clear();
    queued.clear();
  });
}

export function held(code) {
  return down.has(code);
}

export function consumePress(code) {
  if (!queued.has(code)) return false;
  queued.delete(code);
  return true;
}

export function endFrame() {
  queued.clear();
}
