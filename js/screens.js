import {
  ACCESSORIES,
  BROWS,
  BUILDS,
  EYE_SHAPES,
  HAIR_STYLES,
  HATS,
  LEGS,
  MOUTHS,
  NOSES,
  TOPS,
} from "./cast.js";
import { CLOTH, CLOTH_LABEL, EYE, EYE_LABEL, HAIR, HAIR_LABEL, SKIN, SKIN_LABEL } from "./palette.js";

const BUILD_NOTE = {
  lean: "Slim",
  sturdy: "Medium",
  broad: "Broad",
};

const HAIR_NOTE = {
  shaved: "None",
  crop: "Short",
  sweep: "Side",
  long: "Long",
  knot: "Bun",
  tuft: "Spiky",
};

const TOP_NOTE = {
  tunic: "Shirt",
  vest: "Vest",
  jacket: "Jacket",
  sash: "Sash",
};

const LEG_NOTE = {
  trousers: "Pants",
  shorts: "Shorts",
  wraps: "Wraps",
};

const HAT_NOTE = {
  none: "None",
  cap: "Cap",
  wide: "Wide",
  band: "Band",
  wrap: "Cloth",
};

const ACCESSORY_NOTE = {
  none: "None",
  scarf: "Scarf",
  belt: "Belt",
  wraps: "Wraps",
  earring: "Earring",
};

const FACE_NOTE = {
  round: "Round",
  narrow: "Narrow",
  wide: "Wide",
  straight: "Straight",
  arched: "Arched",
  heavy: "Thick",
  thin: "Thin",
  button: "Small",
  broad: "Wide",
  neutral: "Neutral",
  smirk: "Smile",
  stern: "Frown",
};

function choiceRow(key, values, notes, current) {
  return `
    <div class="choices" data-key="${key}">
      ${values.map((value) => `
        <button type="button" class="choice ${value === current ? "is-selected" : ""}" data-key="${key}" data-value="${value}" aria-pressed="${value === current}">
          ${notes[value] || value}
        </button>
      `).join("")}
    </div>
  `;
}

function pickSwatch(map, labels) {
  const out = {};
  for (const key of Object.keys(labels)) out[key] = map[key];
  return out;
}

function swatchRow(key, map, labels, current) {
  return `
    <div class="swatches" data-key="${key}">
      ${Object.entries(map).map(([value, color]) => `
        <button type="button" class="swatch ${value === current ? "is-selected" : ""}" style="--swatch:${color}" data-key="${key}" data-value="${value}" aria-pressed="${value === current}" aria-label="${labels[value]}"></button>
      `).join("")}
    </div>
  `;
}

export function renderTitle(root, model, actions) {
  const name = model.you?.name || "";
  root.innerHTML = `
    <div class="title-screen">
      <aside class="yard-sign">
        <h1>Duel</h1>
        ${name ? `<p class="who">${escapeHtml(name)}</p>` : ""}
        <button type="button" class="btn primary" data-action="call">Play</button>
        <button type="button" class="btn" data-action="shape">Character</button>
        <button type="button" class="btn" data-action="rules">Settings</button>
      </aside>
      <button type="button" class="mute" data-action="mute" aria-pressed="${model.mute}">Sound</button>
    </div>
  `;
  bind(root, {
    call: actions.call,
    shape: actions.shape,
    rules: actions.rules,
    mute: actions.mute,
  });
}

export function renderSelect(root, model, actions) {
  root.innerHTML = `
    <div class="select-screen">
      <header class="select-head">
        <button type="button" class="btn tiny" data-action="back">Menu</button>
        <h2>Play</h2>
      </header>
      <div class="mode-grid">
        <article class="card tilt-a">
          <h3>Pistols</h3>
          <button type="button" class="btn primary" data-action="pistols">Play</button>
        </article>
        <article class="card tilt-b">
          <h3>Swords</h3>
          <button type="button" class="btn primary" data-action="swords">Play</button>
        </article>
        <article class="card tilt-c">
          <h3>Fists</h3>
          <button type="button" class="btn primary" data-action="fists">Play</button>
        </article>
      </div>
      <div class="chair-row">
        <p>Opponent</p>
        <div class="segment">
          <button type="button" class="choice ${model.hotseat ? "" : "is-selected"}" data-action="ai" aria-pressed="${!model.hotseat}">CPU</button>
          <button type="button" class="choice ${model.hotseat ? "is-selected" : ""}" data-action="hot" aria-pressed="${model.hotseat}">Player 2</button>
          <button type="button" class="choice" data-action="online">Online</button>
        </div>
        <button type="button" class="btn tiny" data-action="second">Edit Player 2</button>
      </div>
    </div>
  `;
  bind(root, {
    back: actions.back,
    pistols: () => actions.pick("pistols"),
    swords: () => actions.pick("swords"),
    fists: () => actions.pick("fists"),
    ai: () => actions.chair(false),
    hot: () => actions.chair(true),
    online: actions.online,
    second: actions.second,
  });
}

export function renderCreator(root, model, actions) {
  const d = model.draft;
  root.innerHTML = `
    <div class="creator">
        <p class="drag-hint">Drag to turn</p>
      <form class="sheet" autocomplete="off">
        <header class="sheet-head">
          <button type="button" class="btn tiny" data-action="back">Menu</button>
          <p class="kicker">${model.which === "you" ? "Player 1" : "Player 2"}</p>
        </header>
        <div class="segment chair-switch">
          <button type="button" class="choice ${model.which === "you" ? "is-selected" : ""}" data-action="you">Player 1</button>
          <button type="button" class="choice ${model.which === "second" ? "is-selected" : ""}" data-action="second">Player 2</button>
        </div>
        <label class="field">
          <span>Name</span>
          <input name="figure-name" maxlength="22" placeholder="Name" value="${escapeAttr(d.name)}" />
        </label>
        <section>
          <h3>Body</h3>
          ${choiceRow("build", BUILDS, BUILD_NOTE, d.build)}
        </section>
        <section>
          <h3>Skin</h3>
          ${swatchRow("skin", SKIN, SKIN_LABEL, d.skin)}
        </section>
        <section>
          <h3>Hair</h3>
          ${choiceRow("hairStyle", HAIR_STYLES, HAIR_NOTE, d.hairStyle)}
          ${swatchRow("hairColor", pickSwatch(HAIR, HAIR_LABEL), HAIR_LABEL, d.hairColor)}
        </section>
        <section>
          <h3>Face</h3>
          <p class="sub">Eyes</p>
          ${choiceRow("eyes", EYE_SHAPES, FACE_NOTE, d.eyes)}
          ${swatchRow("eyeColor", pickSwatch(EYE, EYE_LABEL), EYE_LABEL, d.eyeColor)}
          <p class="sub">Brows</p>
          ${choiceRow("brows", BROWS, FACE_NOTE, d.brows)}
          <p class="sub">Nose</p>
          ${choiceRow("nose", NOSES, FACE_NOTE, d.nose)}
          <p class="sub">Mouth</p>
          ${choiceRow("mouth", MOUTHS, FACE_NOTE, d.mouth)}
        </section>
        <section>
          <h3>Clothes</h3>
          <p class="sub">Top</p>
          ${choiceRow("top", TOPS, TOP_NOTE, d.top)}
          <p class="sub">Legs</p>
          ${choiceRow("legs", LEGS, LEG_NOTE, d.legs)}
          <p class="sub">Cloth</p>
          ${swatchRow("cloth", pickSwatch(CLOTH, CLOTH_LABEL), CLOTH_LABEL, d.cloth)}
          <p class="sub">Trim</p>
          ${swatchRow("trim", pickSwatch(CLOTH, CLOTH_LABEL), CLOTH_LABEL, d.trim)}
        </section>
        <section>
          <h3>Hat and extras</h3>
          ${choiceRow("hat", HATS, HAT_NOTE, d.hat)}
          ${choiceRow("accessory", ACCESSORIES, ACCESSORY_NOTE, d.accessory)}
        </section>
        <footer class="sheet-foot">
          <button type="button" class="btn" data-action="spin">Random</button>
          <button type="button" class="btn primary" data-action="save">Save</button>
        </footer>
      </form>
    </div>
  `;
  const form = root.querySelector("form");
  form.addEventListener("submit", (event) => event.preventDefault());
  const input = root.querySelector("input");
  input.addEventListener("input", () => actions.name(input.value));
  root.querySelectorAll("[data-key][data-value]").forEach((button) => {
    button.addEventListener("click", () => {
      actions.set(button.dataset.key, button.dataset.value);
    });
  });
  bind(root, {
    back: actions.back,
    you: () => actions.chair("you"),
    second: () => actions.chair("second"),
    spin: actions.spin,
    save: actions.save,
  });
}

export function renderRules(root, actions) {
  root.innerHTML = `
    <div class="modal">
      <article class="sheet rules">
        <header class="sheet-head">
          <p class="kicker">Settings</p>
          <button type="button" class="btn tiny" data-action="close">Menu</button>
        </header>
        <section>
          <h3>Sound</h3>
          <button type="button" class="btn" data-action="mute">${actions.muted ? "Sound off" : "Sound on"}</button>
        </section>
        <section>
          <h3>Pistols</h3>
          <p>Player 1: Space</p>
          <p>Player 2: Enter</p>
          <p>Wait for Draw. Too early loses the round.</p>
        </section>
        <section>
          <h3>Swords and Fists</h3>
          <p>Player 1: J attack, K heavy, L block, Space dodge</p>
          <p>Player 2: F attack, G heavy, H block, R dodge</p>
        </section>
        <section>
          <h3>Match</h3>
          <p>Best of 3. Esc pauses a local match. M toggles sound.</p>
        </section>
        <section>
          <h3>Online</h3>
          <p>Create Room or Join Room, then the host picks the duel.</p>
          <p>Pistols: Space. Swords and fists: J attack, K heavy, L block, Space dodge.</p>
          <p>Menu leaves the match. Esc does not pause online.</p>
        </section>
      </article>
    </div>
  `;
  bind(root, { close: actions.close, mute: actions.mute });
}

function whole(value) {
  const n = Number(value);
  return Number.isFinite(n) ? String(Math.max(0, Math.round(n))) : "0";
}

export function renderResult(root, model, actions) {
  const score = `${whole(model.wins && model.wins.left)} - ${whole(model.wins && model.wins.right)}`;
  let title = "You lose";
  if (model.hotseat) title = model.youWon ? "Player 1 wins" : "Player 2 wins";
  else if (model.youWon) title = "You win";
  root.innerHTML = `
    <div class="result">
      <article class="poster result-card">
        <p class="kicker">${escapeHtml(model.modeLabel)} ${escapeHtml(score)}</p>
        <h2 class="wordmark small" data-field="result-title"><span>${escapeHtml(title)}</span></h2>
        <div class="stack">
          <button type="button" class="btn primary" data-action="again">Rematch</button>
          <button type="button" class="btn" data-action="leave">Menu</button>
        </div>
      </article>
    </div>
  `;
  bind(root, {
    again: actions.again,
    modes: actions.modes,
    leave: actions.leave,
  });
}

export function mountHud(root, actions) {
  root.innerHTML = `
    <div class="hud">
      <div class="plates">
        <div class="plate left">
          <div class="plate-top">
            <strong class="who" data-field="left-name"></strong>
            <span class="hp-num" data-field="left-hp"></span>
          </div>
          <div class="pips" data-field="left-pips"></div>
          <div class="meter hp" data-field="left-meter"><i class="trail"></i><i class="fill"></i></div>
          <div class="meter wind" data-field="left-wind"><i class="fill"></i></div>
          <div class="meter guard" data-field="left-guard"><i class="fill"></i></div>
        </div>
        <div class="clock" data-field="clock"></div>
        <div class="plate right">
          <div class="plate-top">
            <span class="hp-num" data-field="right-hp"></span>
            <strong class="who" data-field="right-name"></strong>
          </div>
          <div class="pips right" data-field="right-pips"></div>
          <div class="meter hp" data-field="right-meter"><i class="trail"></i><i class="fill"></i></div>
          <div class="meter wind" data-field="right-wind"><i class="fill"></i></div>
          <div class="meter guard" data-field="right-guard"><i class="fill"></i></div>
        </div>
      </div>
      <div class="banner" data-field="banner" hidden>
        <strong data-field="banner-title"></strong>
        <span data-field="banner-sub"></span>
      </div>
      <p class="hint" data-field="hint"></p>
      <button type="button" class="mute fight-mute" data-action="mute">Sound</button>
      ${actions.online ? `<button type="button" class="mute fight-leave" data-action="quit">Menu</button>` : ""}
      <div class="modal pause" data-field="pause" hidden>
        <article class="poster">
          <h2>Paused</h2>
          <div class="stack">
            <button type="button" class="btn primary" data-action="resume">Resume</button>
            <button type="button" class="btn" data-action="quit">Menu</button>
          </div>
        </article>
      </div>
    </div>
  `;
  bind(root, { resume: actions.resume, quit: actions.quit, mute: actions.mute });
  const q = (name) => root.querySelector(`[data-field="${name}"]`);
  const fields = {
    leftName: q("left-name"),
    rightName: q("right-name"),
    leftHp: q("left-hp"),
    rightHp: q("right-hp"),
    leftPips: q("left-pips"),
    rightPips: q("right-pips"),
    leftMeter: q("left-meter"),
    rightMeter: q("right-meter"),
    leftWind: q("left-wind"),
    rightWind: q("right-wind"),
    leftGuard: q("left-guard"),
    rightGuard: q("right-guard"),
    clock: q("clock"),
    banner: q("banner"),
    bannerTitle: q("banner-title"),
    bannerSub: q("banner-sub"),
    hint: q("hint"),
    pause: q("pause"),
    mute: root.querySelector("[data-action='mute']"),
  };
  let lastBanner = "";

  function pips(el, wins) {
    const html = [0, 1, 2].map((i) => `<i class="${i < wins ? "on" : ""}"></i>`).join("");
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  function meter(el, value, trail) {
    if (value == null) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    const fill = el.querySelector(".fill");
    fill.style.width = `${Math.max(0, Math.min(100, value * 100))}%`;
    const trailEl = el.querySelector(".trail");
    if (trailEl && trail != null) trailEl.style.width = `${Math.max(0, Math.min(100, trail * 100))}%`;
  }

  return {
    setHint(text) {
      fields.hint.textContent = text;
    },
    setMute(muted) {
      fields.mute.textContent = "Sound";
      fields.mute.setAttribute("aria-pressed", String(muted));
    },
    paint(snap, paused) {
      fields.leftName.textContent = snap.left.name;
      fields.rightName.textContent = snap.right.name;
      pips(fields.leftPips, snap.left.wins);
      pips(fields.rightPips, snap.right.wins);
      const showHp = snap.left.hp != null;
      fields.leftHp.hidden = !showHp;
      fields.rightHp.hidden = !showHp;
      if (showHp) {
        fields.leftHp.textContent = String(Math.round(snap.left.hp * 100));
        fields.rightHp.textContent = String(Math.round(snap.right.hp * 100));
      }
      meter(fields.leftMeter, snap.left.hp, snap.left.trail);
      meter(fields.rightMeter, snap.right.hp, snap.right.trail);
      meter(fields.leftWind, snap.left.stamina);
      meter(fields.rightWind, snap.right.stamina);
      meter(fields.leftGuard, snap.left.guard);
      meter(fields.rightGuard, snap.right.guard);
      if (snap.timeLeft == null) {
        fields.clock.hidden = true;
      } else {
        fields.clock.hidden = false;
        fields.clock.textContent = formatClock(snap.timeLeft);
      }
      const title = snap.banner?.title || "";
      const sub = snap.banner?.sub || "";
      const key = `${title}|${sub}`;
      if (!title) {
        fields.banner.hidden = true;
      } else {
        fields.banner.hidden = false;
        fields.banner.dataset.kind = snap.banner.kind || "info";
        if (key !== lastBanner) {
          lastBanner = key;
          fields.bannerTitle.textContent = title;
          fields.bannerSub.textContent = sub;
          fields.banner.classList.remove("slam");
          void fields.banner.offsetWidth;
          fields.banner.classList.add("slam");
        }
      }
      fields.pause.hidden = !paused;
    },
  };
}

function formatClock(seconds) {
  const s = Math.ceil(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function bind(root, map) {
  root.querySelectorAll("[data-action]").forEach((node) => {
    const action = map[node.dataset.action];
    if (!action) return;
    node.addEventListener("click", (event) => {
      event.preventDefault();
      action();
    });
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll('"', "&quot;");
}

const DUEL_LABEL = { pistols: "Pistols", swords: "Swords", fists: "Fists" };

export function renderOnline(root, model, actions) {
  root.innerHTML = `
    <div class="online-menu" data-screen="online">
      <article class="sheet online-sheet">
        <header class="sheet-head">
          <button type="button" class="btn tiny" data-action="back">Menu</button>
          <h2>Online</h2>
        </header>
        <button type="button" class="btn primary" data-action="create">Create Room</button>
        <form class="join-row" autocomplete="off">
          <label class="field">
            <span>Room code</span>
            <input name="room-code" maxlength="6" autocapitalize="characters" spellcheck="false" placeholder="Code" value="${escapeAttr(model.code || "")}" />
          </label>
          <button type="submit" class="btn" data-action="join">Join Room</button>
        </form>
        ${model.error ? `<p class="note">${escapeHtml(model.error)}</p>` : ""}
      </article>
    </div>
  `;
  const form = root.querySelector("form");
  const input = root.querySelector("input");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    actions.join(input.value);
  });
  bind(root, {
    back: actions.back,
    create: actions.create,
    join: () => actions.join(input.value),
  });
}

export function renderLobby(root, model, actions) {
  const waiting = !model.opponentName;
  const kind = DUEL_LABEL[model.kind] || "Pistols";
  root.innerHTML = `
    <div class="lobby" data-screen="lobby" data-role="${model.role}" data-kind="${model.kind || "pistols"}">
      <aside class="yard-sign lobby-sign">
        <p class="kicker">Online</p>
        <p class="fine">Room code</p>
        <p class="room-code" data-field="code">${escapeHtml(model.code)}</p>
        <button type="button" class="btn tiny" data-action="copy">Copy</button>
        <p class="who" data-field="you">${escapeHtml(model.youName || "")}</p>
        <p class="note" data-field="status">${waiting ? "Waiting for opponent" : escapeHtml(model.opponentName)}</p>
        ${model.role === "host" && !waiting ? `
          <div class="segment">
            <button type="button" class="choice ${model.kind === "pistols" ? "is-selected" : ""}" data-action="pistols">Pistols</button>
            <button type="button" class="choice ${model.kind === "swords" ? "is-selected" : ""}" data-action="swords">Swords</button>
            <button type="button" class="choice ${model.kind === "fists" ? "is-selected" : ""}" data-action="fists">Fists</button>
          </div>
          <button type="button" class="btn primary" data-action="start">Start</button>
        ` : ""}
        ${model.role === "guest" && !waiting ? `<p class="note">${kind}</p><p class="note">Waiting for host</p>` : ""}
        <button type="button" class="btn tiny" data-action="back">Menu</button>
      </aside>
    </div>
  `;
  bind(root, {
    back: actions.back,
    copy: () => actions.copy(model.code),
    pistols: () => actions.pick("pistols"),
    swords: () => actions.pick("swords"),
    fists: () => actions.pick("fists"),
    start: actions.start,
  });
}

export function renderNotice(root, model, actions) {
  root.innerHTML = `
    <div class="result" data-screen="notice">
      <article class="poster result-card notice-card">
        <h2 data-field="notice">${escapeHtml(model.title)}</h2>
        <div class="stack">
          <button type="button" class="btn primary" data-action="leave">Menu</button>
        </div>
      </article>
    </div>
  `;
  bind(root, { leave: actions.leave });
}

export const HINTS = {
  pistols: "Player 1: Space. Player 2: Enter. Wait for Draw.",
  swords: "Player 1: J attack, K heavy, L block, Space dodge. Player 2: F attack, G heavy, H block, R dodge.",
  fists: "Player 1: J attack, K heavy, L block, Space dodge. Player 2: F attack, G heavy, H block, R dodge.",
};

export const MODE_LABEL = {
  pistols: "Pistols",
  swords: "Swords",
  fists: "Fists",
};
