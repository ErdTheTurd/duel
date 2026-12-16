/** Hollis Yard palette. Flat ink, paper, and clay. No neon, no glass. */
export const PALETTE = {
  ink: "#1C1915",
  soot: "#2A2420",
  parchment: "#E4D2B0",
  bone: "#F6EBD6",
  saffron: "#E09A2B",
  brick: "#B8432F",
  pine: "#2C5C4E",
  indigo: "#2A3550",
  umber: "#6E4A32",
  clay: "#C46A3A",
  dust: "#C6A67A",
  dustDark: "#A68558",
  moss: "#6E8A62",
  wine: "#6E2430",
  pewter: "#8D8880",
  steel: "#D5D0C6",
  skyNoon: "#D9C4A0",
  skyCourt: "#C5D0CB",
  skyPit: "#DCC7AE",
  skyTitle: "#D7C3A4",
  skyPortrait: "#C9B48A",
  flash: "#F7F1E4",
};

export const SKIN = {
  porcelain: "#F2D2BA",
  sand: "#E0B088",
  amber: "#C17E52",
  umber: "#8D5A3C",
  deep: "#51362C",
};

export const HAIR = {
  soot: "#1C1915",
  umber: "#6A3828",
  saffron: "#C4841A",
  wine: "#6E2430",
  bone: "#E4D2B0",
  pine: "#1B3A34",
};

export const CLOTH = {
  saffron: "#E09A2B",
  brick: "#B8432F",
  pine: "#2C5C4E",
  indigo: "#2A3550",
  bone: "#F3E6D0",
  umber: "#6E4A32",
  soot: "#2A2420",
  clay: "#C46A3A",
  wine: "#6E2430",
  moss: "#6E8A62",
};

export const EYE = {
  indigo: "#2A3550",
  pine: "#2C5C4E",
  umber: "#6E4A32",
  saffron: "#A86B12",
};

export const SKIN_LABEL = {
  porcelain: "Porcelain",
  sand: "Sand",
  amber: "Amber",
  umber: "Umber",
  deep: "Deep",
};

export const HAIR_LABEL = {
  soot: "Soot",
  umber: "Umber",
  saffron: "Saffron",
  wine: "Wine",
  bone: "Bone",
  pine: "Pine",
};

export const CLOTH_LABEL = {
  saffron: "Saffron",
  brick: "Brick",
  pine: "Pine",
  indigo: "Indigo",
  bone: "Bone",
  umber: "Umber",
  soot: "Soot",
  clay: "Clay",
  wine: "Wine",
  moss: "Moss",
};

export const EYE_LABEL = {
  indigo: "Indigo",
  pine: "Pine",
  umber: "Umber",
  saffron: "Saffron",
};

export function applyPalette(root = document.documentElement) {
  for (const [name, value] of Object.entries(PALETTE)) {
    root.style.setProperty(`--${name}`, value);
  }
}
