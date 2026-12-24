// Aurelian Reach — shared constants for the continent, camera and HUD.
export const GAME_TITLE = "Aurelian Reach";
export const GAME_TAGLINE = "Cross a living continent — every road leads somewhere worth naming.";
export const WORLD_SEED = 20261224;
export const TILE = 32;
export const WORLD_W = 252;
export const WORLD_H = 168;
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const DAY_LENGTH = 480; // seconds for a full day/night cycle
export const BIOMES = [
  { id: "meadow", name: "Sunmeadow", ground: "#7fae4e", dark: "#6b9840", accent: "#a8c96a" },
  { id: "pinewood", name: "Pinewood", ground: "#4e7d46", dark: "#3f6839", accent: "#6da05c" },
  { id: "steppe", name: "Amber Steppe", ground: "#c2a15c", dark: "#ab8b4a", accent: "#dcc07e" },
  { id: "marsh", name: "Reedmarsh", ground: "#5d8a6b", dark: "#4c7358", accent: "#84ad8b" },
  { id: "frost", name: "Frostmere", ground: "#b9cdd6", dark: "#9fb8c4", accent: "#e2eef2" },
  { id: "ember", name: "Emberfall", ground: "#8a5a44", dark: "#74493a", accent: "#b57a52" },
  { id: "coast", name: "Gullcoast", ground: "#d8c690", dark: "#c2ad74", accent: "#efe0b0" },
  { id: "highland", name: "Stonehigh", ground: "#8d9077", dark: "#767a62", accent: "#aab08e" },
];
export const REGION_NAMES = [
  "Verdant Crown", "Pinefall Reach", "Amber Expanse", "Reedwater Fen",
  "Frostmere Vale", "Emberfall Basin", "Gullcoast Strand", "Stonehigh March",
  "Lanternwood", "Saltwind Flats", "Mistral Downs", "Cinderwood Edge",
];
export const MODES = [
  { id: "explore", name: "Wayfarer", blurb: "Free-roam the continent, take quests, chart every region." },
  { id: "cartographer", name: "Cartographer", blurb: "Reveal the whole map and pin all 36 landmarks." },
  { id: "treasure", name: "Relic Hunt", blurb: "Race the clock to dig up 12 buried relic caches." },
  { id: "nightwatch", name: "Night Watch", blurb: "Hold the lantern posts against waves of night creatures." },
];
export const CONTROLS = [
  ["WASD / Arrows", "Move"],
  ["Shift", "Sprint (stamina)"],
  ["Mouse click / Space", "Attack or gather"],
  ["E", "Talk, enter cart/skiff, use"],
  ["M", "World map"],
  ["Q", "Quest journal"],
  ["I", "Inventory"],
  ["1-4", "Use belt item"],
  ["Esc", "Close panel"],
];
