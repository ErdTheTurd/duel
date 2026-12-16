/** Figure specs, the yard's named looks, and a stranger generator. */

export const BUILDS = ["lean", "sturdy", "broad"];
export const HAIR_STYLES = ["shaved", "crop", "sweep", "long", "knot", "tuft"];
export const EYE_SHAPES = ["round", "narrow", "wide"];
export const BROWS = ["straight", "arched", "heavy", "thin"];
export const NOSES = ["button", "straight", "broad"];
export const MOUTHS = ["neutral", "smirk", "stern"];
export const TOPS = ["tunic", "vest", "jacket", "sash"];
export const LEGS = ["trousers", "shorts", "wraps"];
export const HATS = ["none", "cap", "wide", "band", "wrap"];
export const ACCESSORIES = ["none", "scarf", "belt", "wraps", "earring"];

const FIRST = [
  "Mara", "Eddo", "Sera", "Bram", "Nia", "Otto", "Vesper", "Cal", "Juniper", "Harl",
  "Ida", "Pax", "Ludo", "Nessa", "Tamsin", "Bex", "Ivo", "Sable", "Wren", "Dory",
  "Fen", "Gita", "Hale", "Joss", "Kerr", "Linnet", "Ned", "Orla", "Pim", "Rook",
  "Sul", "Tess", "Uma", "Vail", "Wes", "Yarrow", "Bramble", "Cass", "Dol", "Ede",
];

const LAST = [
  "Quill", "Voss", "Flint", "Holt", "Peck", "Grell", "Dunn", "Derrow", "Beckett", "Arrow",
  "Brant", "Cole", "Dyer", "Fenn", "Gale", "Harper", "Ives", "Jarvis", "Lark", "Merritt",
  "Nash", "Pike", "Quarry", "Rowe", "Silt", "Tanner", "Vale", "Wick", "Yarn", "Ash",
  "Barrow", "Crowe", "Drift", "Edge", "Farrow", "Heddle", "Moss", "Pell", "Rook", "Sallow",
];

/** Hand-built sets. Options inside a set agree with each other. */
const LOOKS = [
  {
    build: "lean",
    skin: ["sand", "amber", "porcelain"],
    hairStyle: ["sweep", "crop", "long"],
    hairColor: ["umber", "soot", "saffron"],
    eyes: "narrow",
    brows: "straight",
    nose: "straight",
    mouth: "stern",
    eyeColor: ["umber", "indigo"],
    top: "jacket",
    legs: "trousers",
    cloth: "indigo",
    trim: "saffron",
    hat: "wide",
    accessory: "scarf",
  },
  {
    build: "lean",
    skin: ["porcelain", "sand"],
    hairStyle: ["knot", "sweep", "crop"],
    hairColor: ["soot", "wine", "umber"],
    eyes: "narrow",
    brows: "arched",
    nose: "straight",
    mouth: "smirk",
    eyeColor: ["indigo", "pine"],
    top: "vest",
    legs: "trousers",
    cloth: "pine",
    trim: "bone",
    hat: "none",
    accessory: "belt",
  },
  {
    build: "broad",
    skin: ["amber", "umber", "deep"],
    hairStyle: ["tuft", "shaved", "crop"],
    hairColor: ["soot", "umber", "bone"],
    eyes: "wide",
    brows: "heavy",
    nose: "broad",
    mouth: "stern",
    eyeColor: ["umber", "saffron"],
    top: "sash",
    legs: "shorts",
    cloth: "brick",
    trim: "bone",
    hat: "none",
    accessory: "wraps",
  },
  {
    build: "sturdy",
    skin: ["sand", "amber", "porcelain"],
    hairStyle: ["crop", "sweep", "shaved"],
    hairColor: ["umber", "soot", "saffron"],
    eyes: "round",
    brows: "straight",
    nose: "button",
    mouth: "neutral",
    eyeColor: ["pine", "indigo"],
    top: "tunic",
    legs: "trousers",
    cloth: "moss",
    trim: "umber",
    hat: "cap",
    accessory: "belt",
  },
  {
    build: "lean",
    skin: ["porcelain", "sand", "deep"],
    hairStyle: ["long", "knot", "sweep"],
    hairColor: ["soot", "pine", "wine"],
    eyes: "narrow",
    brows: "thin",
    nose: "straight",
    mouth: "smirk",
    eyeColor: ["indigo", "pine"],
    top: "jacket",
    legs: "trousers",
    cloth: "soot",
    trim: "wine",
    hat: "band",
    accessory: "earring",
  },
  {
    build: "broad",
    skin: ["sand", "amber", "umber"],
    hairStyle: ["crop", "shaved", "sweep"],
    hairColor: ["saffron", "umber", "bone"],
    eyes: "round",
    brows: "heavy",
    nose: "broad",
    mouth: "neutral",
    eyeColor: ["saffron", "umber"],
    top: "sash",
    legs: "wraps",
    cloth: "saffron",
    trim: "indigo",
    hat: "wide",
    accessory: "scarf",
  },
  {
    build: "sturdy",
    skin: ["amber", "umber", "sand"],
    hairStyle: ["crop", "sweep", "knot"],
    hairColor: ["soot", "bone", "umber"],
    eyes: "narrow",
    brows: "straight",
    nose: "straight",
    mouth: "stern",
    eyeColor: ["indigo", "umber"],
    top: "jacket",
    legs: "trousers",
    cloth: "indigo",
    trim: "bone",
    hat: "cap",
    accessory: "belt",
  },
  {
    build: "sturdy",
    skin: ["porcelain", "sand", "amber"],
    hairStyle: ["sweep", "long", "tuft"],
    hairColor: ["wine", "umber", "soot"],
    eyes: "wide",
    brows: "arched",
    nose: "button",
    mouth: "smirk",
    eyeColor: ["pine", "saffron"],
    top: "sash",
    legs: "trousers",
    cloth: "brick",
    trim: "soot",
    hat: "none",
    accessory: "none",
  },
];

export const DEFAULT_FIGURE = {
  name: "",
  build: "sturdy",
  skin: "amber",
  hairStyle: "sweep",
  hairColor: "soot",
  eyes: "round",
  brows: "heavy",
  nose: "straight",
  mouth: "smirk",
  eyeColor: "indigo",
  top: "jacket",
  legs: "trousers",
  cloth: "brick",
  trim: "bone",
  hat: "cap",
  accessory: "belt",
};

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function asList(value) {
  return Array.isArray(value) ? value : [value];
}

export function randomName() {
  return `${pick(FIRST)} ${pick(LAST)}`;
}

export function randomFigure(avoidName = "") {
  const look = pick(LOOKS);
  let name = randomName();
  let guard = 0;
  while (name === avoidName && guard < 6) {
    name = randomName();
    guard += 1;
  }
  return sanitizeFigure({
    name,
    build: look.build,
    skin: pick(asList(look.skin)),
    hairStyle: pick(asList(look.hairStyle)),
    hairColor: pick(asList(look.hairColor)),
    eyes: look.eyes,
    brows: look.brows,
    nose: look.nose,
    mouth: look.mouth,
    eyeColor: pick(asList(look.eyeColor)),
    top: look.top,
    legs: look.legs,
    cloth: look.cloth,
    trim: look.trim,
    hat: look.hat,
    accessory: look.accessory,
  });
}

function oneOf(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

export function sanitizeFigure(input) {
  if (!input || typeof input !== "object") return null;
  const base = DEFAULT_FIGURE;
  const name = String(input.name || "").replace(/\s+/g, " ").trim().slice(0, 22);
  return {
    name,
    build: oneOf(input.build, BUILDS, base.build),
    skin: oneOf(input.skin, ["porcelain", "sand", "amber", "umber", "deep"], base.skin),
    hairStyle: oneOf(input.hairStyle, HAIR_STYLES, base.hairStyle),
    hairColor: oneOf(input.hairColor, ["soot", "umber", "saffron", "wine", "bone", "pine"], base.hairColor),
    eyes: oneOf(input.eyes, EYE_SHAPES, base.eyes),
    brows: oneOf(input.brows, BROWS, base.brows),
    nose: oneOf(input.nose, NOSES, base.nose),
    mouth: oneOf(input.mouth, MOUTHS, base.mouth),
    eyeColor: oneOf(input.eyeColor, ["indigo", "pine", "umber", "saffron"], base.eyeColor),
    top: oneOf(input.top, TOPS, base.top),
    legs: oneOf(input.legs, LEGS, base.legs),
    cloth: oneOf(input.cloth, ["saffron", "brick", "pine", "indigo", "bone", "umber", "soot", "clay", "wine", "moss"], base.cloth),
    trim: oneOf(input.trim, ["saffron", "brick", "pine", "indigo", "bone", "umber", "soot", "clay", "wine", "moss"], base.trim),
    hat: oneOf(input.hat, HATS, base.hat),
    accessory: oneOf(input.accessory, ACCESSORIES, base.accessory),
  };
}

export function cloneFigure(figure) {
  return sanitizeFigure({ ...figure });
}
