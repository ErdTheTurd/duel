/**
 * Five pigments: ink, paper, clay, pine, dust.
 * Other names are lighter or darker mixes of those, not extra hues.
 */
export const PALETTE = {
  ink: "#1A1612",
  paper: "#F3E6C8",
  clay: "#C65A28",
  pine: "#2A5648",
  dust: "#C6A56E",
  soot: "#1A1612",
  parchment: "#F3E6C8",
  bone: "#F3E6C8",
  saffron: "#C65A28",
  brick: "#A34422",
  indigo: "#1A1612",
  umber: "#8A4A30",
  dustDark: "#A68452",
  moss: "#2A5648",
  wine: "#8A3A24",
  pewter: "#C6A56E",
  steel: "#F3E6C8",
  skyNoon: "#E7D4B0",
  skyCourt: "#E4D0AE",
  skyPit: "#D9C4A0",
  skyTitle: "#E7D4B0",
  skyPortrait: "#E4CFAA",
  flash: "#F7F1E2",
};

export const SKIN = {
  porcelain: "#F3E6C8",
  sand: "#E2C09A",
  amber: "#C48458",
  umber: "#8A5436",
  deep: "#3E2C24",
};

export const HAIR = {
  ink: "#1A1612",
  clay: "#8A3E24",
  paper: "#E7D3A4",
  pine: "#1E4036",
  dust: "#A68452",
  soot: "#1A1612",
  umber: "#8A3E24",
  saffron: "#C65A28",
  wine: "#8A3E24",
  bone: "#E7D3A4",
};

export const CLOTH = {
  paper: "#F3E6C8",
  clay: "#C65A28",
  pine: "#2A5648",
  ink: "#1A1612",
  dust: "#C6A56E",
  saffron: "#C65A28",
  brick: "#A34422",
  indigo: "#1A1612",
  bone: "#F3E6C8",
  umber: "#8A4A30",
  soot: "#1A1612",
  wine: "#8A3A24",
  moss: "#2A5648",
};

export const EYE = {
  ink: "#1A1612",
  pine: "#2A5648",
  clay: "#8A3E24",
  indigo: "#1A1612",
  umber: "#8A3E24",
  saffron: "#C65A28",
};

export const SKIN_LABEL = {
  porcelain: "Porcelain",
  sand: "Sand",
  amber: "Amber",
  umber: "Umber",
  deep: "Deep",
};

export const HAIR_LABEL = {
  ink: "Ink",
  clay: "Clay",
  paper: "Paper",
  pine: "Pine",
  dust: "Dust",
};

export const CLOTH_LABEL = {
  paper: "Paper",
  clay: "Clay",
  pine: "Pine",
  ink: "Ink",
  dust: "Dust",
};

export const EYE_LABEL = {
  ink: "Ink",
  pine: "Pine",
  clay: "Clay",
};

function luminance(hex) {
  const value = parseInt(String(hex).slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

const SHIRT_COLORS = ["paper", "clay", "pine", "ink", "dust"];

function channelDistance(a, b) {
  const parse = (hex) => {
    const value = parseInt(String(hex).slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  };
  const [ar, ag, ab] = parse(a);
  const [br, bg, bb] = parse(b);
  return Math.hypot(ar - br, ag - bg, ab - bb);
}

/** Far enough that a garment cannot read as bare skin. Ink is excluded: it vanishes on the dark wall. */
function readable(skinHex, clothHex) {
  return channelDistance(skinHex, clothHex) >= 48
    && Math.abs(luminance(skinHex) - luminance(clothHex)) >= 0.1
    && luminance(clothHex) > 0.08;
}

const SHIRT_FALLBACK = ["clay", "pine", "dust", "paper"];
const PANTS_DARK = ["umber", "pine", "clay", "dust"];
const PANTS_LIGHT_SKIN = ["clay", "pine", "umber", "dust"];

/** Keep an orange or green shirt. Do not rewrite it to black. */
export function clothForSkin(skinKey, clothKey) {
  const skin = SKIN[skinKey] || SKIN.amber;
  const key = CLOTH[clothKey] ? clothKey : "clay";
  if (readable(skin, CLOTH[key])) return key;
  let best = "clay";
  let gap = -1;
  for (const candidate of SHIRT_FALLBACK) {
    const next = channelDistance(skin, CLOTH[candidate]);
    if (readable(skin, CLOTH[candidate]) && next > gap) {
      gap = next;
      best = candidate;
    }
  }
  return best;
}

/** Dark pants that stay off the skin and off a pure-black wall. */
export function pantsForSkin(skinKey) {
  const skin = SKIN[skinKey] || SKIN.amber;
  const order = luminance(skin) < 0.28 ? PANTS_LIGHT_SKIN : PANTS_DARK;
  for (const key of order) {
    if (readable(skin, CLOTH[key])) return key;
  }
  return "pine";
}

export function applyPalette(root = document.documentElement) {
  for (const [name, value] of Object.entries(PALETTE)) {
    root.style.setProperty(`--${name}`, value);
  }
}
