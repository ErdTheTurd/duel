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
  lean: "Long limb, narrow shoulder",
  sturdy: "The yard standard",
  broad: "Wide through the chest",
};

const HAIR_NOTE = {
  shaved: "Shaved",
  crop: "Crop",
  sweep: "Side sweep",
  long: "Long",
  knot: "Knot",
  tuft: "Tuft",
};

const TOP_NOTE = {
  tunic: "Tunic",
  vest: "Vest",
  jacket: "Jacket",
  sash: "Sash",
};

const LEG_NOTE = {
  trousers: "Trousers",
  shorts: "Shorts",
  wraps: "Wraps",
};

const HAT_NOTE = {
  none: "Bare",
  cap: "Flat cap",
  wide: "Wide brim",
  band: "Band",
  wrap: "Wrap",
};

const ACCESSORY_NOTE = {
  none: "None",
  scarf: "Scarf",
  belt: "Belt",
  wraps: "Forearm wraps",
  earring: "Earring",
};

const FACE_NOTE = {
  round: "Round",
  narrow: "Narrow",
  wide: "Wide",
  straight: "Straight",
  arched: "Arched",
  heavy: "Heavy",
  thin: "Thin",
  button: "Button",
  broad: "Broad",
  neutral: "Level",
  smirk: "Smirk",
  stern: "Stern",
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
  const name = model.you ? model.you.name : "No figure on the books";
  root.innerHTML = `
    <div class="title-screen">
      <div class="poster">
        <p class="kicker">Hollis Yard · Plate 04</p>
        <h1 class="wordmark"><span class="ghost" aria-hidden="true">Duel</span><span>Duel</span></h1>
        <p class="tag">Settle it in iron, steel, or skin.</p>
        <p class="who">${escapeHtml(name)}</p>
        <div class="stack">
          <button type="button" class="btn primary" data-action="call">Call the yard</button>
          <button type="button" class="btn" data-action="shape">Shape your figure</button>
          <button type="button" class="btn" data-action="rules">Posted rules</button>
        </div>
        <p class="foot-note">Best of three. The yard keeps the score.</p>
      </div>
      <button type="button" class="mute" data-action="mute" aria-pressed="${model.mute}">${model.mute ? "Sound off" : "Sound on"}</button>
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
        <button type="button" class="btn tiny" data-action="back">Back</button>
        <div>
          <p class="kicker">Choose the yard</p>
          <h2>Three ways to settle it</h2>
        </div>
      </header>
      <div class="mode-grid">
        <article class="card tilt-a">
          <div class="mark pistols" aria-hidden="true"><i></i><i></i></div>
          <p class="kicker">01</p>
          <h3>The Mark</h3>
          <p>Pistols. Wait for the word. Draw on it, never before.</p>
          <button type="button" class="btn primary" data-action="pistols">Step to the mark</button>
        </article>
        <article class="card tilt-b">
          <div class="mark swords" aria-hidden="true"><i></i><i></i></div>
          <p class="kicker">02</p>
          <h3>The Edge</h3>
          <p>Swords. Cut, hew, and parry. Wind is the meter.</p>
          <button type="button" class="btn primary" data-action="swords">Draw steel</button>
        </article>
        <article class="card tilt-c">
          <div class="mark fists" aria-hidden="true"><i></i><i></i></div>
          <p class="kicker">03</p>
          <h3>The Pit</h3>
          <p>Fists. Jab, kick, guard, weave. Break the guard or lose it.</p>
          <button type="button" class="btn primary" data-action="fists">Enter the pit</button>
        </article>
      </div>
      <div class="chair-row">
        <p class="kicker">Across from you</p>
        <div class="segment">
          <button type="button" class="choice ${model.hotseat ? "" : "is-selected"}" data-action="ai" aria-pressed="${!model.hotseat}">A stranger</button>
          <button type="button" class="choice ${model.hotseat ? "is-selected" : ""}" data-action="hot" aria-pressed="${model.hotseat}">Second chair</button>
        </div>
        <p class="chair-note">${model.hotseat
          ? (model.hasSecond ? "The second chair uses the figure you saved for them." : "No second figure yet. They will wear a borrowed face, or you can shape one.")
          : "The stranger is cut from the same yard, with a look of their own."}</p>
        <button type="button" class="btn tiny" data-action="second">Shape the second chair</button>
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
    second: actions.second,
  });
}

export function renderCreator(root, model, actions) {
  const d = model.draft;
  root.innerHTML = `
    <div class="creator">
      <p class="drag-hint">Drag the figure to turn it</p>
      <form class="sheet" autocomplete="off">
        <header class="sheet-head">
          <button type="button" class="btn tiny" data-action="back">Back</button>
          <p class="kicker">${model.which === "you" ? "Your figure" : "Second chair"}</p>
        </header>
        <div class="segment chair-switch">
          <button type="button" class="choice ${model.which === "you" ? "is-selected" : ""}" data-action="you">You</button>
          <button type="button" class="choice ${model.which === "second" ? "is-selected" : ""}" data-action="second">Second chair</button>
        </div>
        ${model.hint ? `<p class="hint">${escapeHtml(model.hint)}</p>` : ""}
        <label class="field">
          <span>Name on the books</span>
          <input name="figure-name" maxlength="22" placeholder="The New Hand" value="${escapeAttr(d.name)}" />
        </label>
        <section>
          <h3>Build</h3>
          ${choiceRow("build", BUILDS, BUILD_NOTE, d.build)}
        </section>
        <section>
          <h3>Skin</h3>
          ${swatchRow("skin", SKIN, SKIN_LABEL, d.skin)}
        </section>
        <section>
          <h3>Hair</h3>
          ${choiceRow("hairStyle", HAIR_STYLES, HAIR_NOTE, d.hairStyle)}
          ${swatchRow("hairColor", HAIR, HAIR_LABEL, d.hairColor)}
        </section>
        <section>
          <h3>Face</h3>
          <p class="sub">Eyes</p>
          ${choiceRow("eyes", EYE_SHAPES, FACE_NOTE, d.eyes)}
          ${swatchRow("eyeColor", EYE, EYE_LABEL, d.eyeColor)}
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
          ${swatchRow("cloth", CLOTH, CLOTH_LABEL, d.cloth)}
          <p class="sub">Trim</p>
          ${swatchRow("trim", CLOTH, CLOTH_LABEL, d.trim)}
        </section>
        <section>
          <h3>Hat and extras</h3>
          ${choiceRow("hat", HATS, HAT_NOTE, d.hat)}
          ${choiceRow("accessory", ACCESSORIES, ACCESSORY_NOTE, d.accessory)}
        </section>
        <footer class="sheet-foot">
          <button type="button" class="btn" data-action="spin">Spin a look</button>
          <button type="button" class="btn primary" data-action="save">Save the figure</button>
          <p class="fine">Kept on this machine only.</p>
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
          <p class="kicker">Posted rules</p>
          <button type="button" class="btn tiny" data-action="close">Close</button>
        </header>
        <section>
          <h3>The Mark</h3>
          <p>Both of you wait. When the board says Draw, fire. Space for the first chair, Enter for the second. Move before the word and you foul the round. The cleaner, quicker shot takes it. A gap under three hundredths is a split and the mark is run again. First to two.</p>
        </section>
        <section>
          <h3>The Edge</h3>
          <p>J cuts, K hews, hold L to parry, Space slips back. The second chair uses F, G, H, and R. Cuts spend wind. With no wind, the swing will not leave your hand, and a parry held too long breaks. Tap the parry as the blade arrives to turn it aside. A held parry only shortens the cut. First to two rounds.</p>
        </section>
        <section>
          <h3>The Pit</h3>
          <p>Same keys. J jabs, K kicks, hold L to guard, Space weaves. A guard soaks jabs and suffers kicks. Empty the guard and the next clean hit breaks it. Weave has a short beat where you cannot be touched. First to two rounds.</p>
        </section>
        <section>
          <h3>The yard</h3>
          <p>Esc pauses a match. M toggles sound. Figures stay in the books of this browser. A stranger across the yard is built from the same parts as you, never from anywhere else.</p>
        </section>
      </article>
    </div>
  `;
  bind(root, { close: actions.close });
}

export function renderResult(root, model, actions) {
  const score = `${model.wins.left} — ${model.wins.right}`;
  let title = "Dust.";
  let sub = "Walk it off. The board still has your mark.";
  if (model.hotseat) {
    title = "Settled.";
    sub = `${model.winnerName} takes the yard.`;
  } else if (model.youWon) {
    title = "Settled.";
    sub = "The yard keeps your name for the afternoon.";
  }
  root.innerHTML = `
    <div class="result">
      <article class="poster result-card">
        <p class="kicker">${escapeHtml(model.modeLabel)} · ${score}</p>
        <h2 class="wordmark small"><span class="ghost" aria-hidden="true">${escapeHtml(title)}</span><span>${escapeHtml(title)}</span></h2>
        <p class="tag">${escapeHtml(sub)}</p>
        <div class="stack">
          <button type="button" class="btn primary" data-action="again">Again</button>
          <button type="button" class="btn" data-action="modes">Another yard</button>
          <button type="button" class="btn" data-action="leave">Leave the yard</button>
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
      <div class="modal pause" data-field="pause" hidden>
        <article class="poster">
          <p class="kicker">Hold</p>
          <h2>Paused</h2>
          <div class="stack">
            <button type="button" class="btn primary" data-action="resume">Resume</button>
            <button type="button" class="btn" data-action="quit">Leave the yard</button>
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
      fields.mute.textContent = muted ? "Sound off" : "Sound on";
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

export const HINTS = {
  pistols: "First chair Space to draw. Second chair Enter. Wait for Draw.",
  swords: "J cut · K hew · L parry · Space slip. Second chair F G H R.",
  fists: "J jab · K kick · L guard · Space weave. Second chair F G H R.",
};

export const MODE_LABEL = {
  pistols: "The Mark",
  swords: "The Edge",
  fists: "The Pit",
};
