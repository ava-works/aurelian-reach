// Continent generation: elevation, biomes, regions, towns, roads,
// rivers and landmarks, all from one seed so the map always matches.
import { WORLD_W, WORLD_H, WORLD_SEED, BIOMES, REGION_NAMES } from "./config.js";
import { makeRng, rngInt, rngPick, fbm, hash2, clamp, dist2 } from "./random.js";

export const LANDMARK_KINDS = [
  "lighthouse", "windmill", "watchtower", "stone circle", "shrine", "ruin",
  "observatory", "mine", "harbor", "great tree", "waterfall", "lantern post",
];
const TOWN_A = ["Bramble", "Lantern", "Ember", "Gull", "Stone", "Reed", "Amber", "Frost", "Pine", "Salt", "Mist", "Cinder", "Hollow", "Bright", "Thorn", "Willow", "Copper", "Harbor"];
const TOWN_B = ["ford", "haven", "wick", "mere", "gate", "fall", "shore", "crest", "holt", "marsh", "spire", "dock", "field", "watch", "bridge", "combe", "reach", "port"];
const LANDMARK_A = ["Old", "High", "Silent", "Golden", "Broken", "First", "Last", "Hidden", "Singing", "Watching", "Sunken", "Burning"];
const LANDMARK_B = ["Beacon", "Crown", "Steps", "Bell", "Gate", "Throne", "Spire", "Garden", "Vault", "Crossing", "Eye", "Hearth"];

export function tileIndex(x, y) {
  return y * WORLD_W + x;
}
export function inWorld(x, y) {
  return x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;
}

function biomeFor(elev, moist, x, y) {
  if (elev < 0.34) return "water";
  if (elev < 0.375) return "coast";
  if (elev > 0.78) return "highland";
  if (y < WORLD_H * 0.2 && elev > 0.5) return "frost";
  if (moist < 0.34) return elev > 0.62 ? "ember" : "steppe";
  if (moist > 0.72) return elev < 0.48 ? "marsh" : "pinewood";
  if (moist > 0.55) return "pinewood";
  return "meadow";
}

export function generateWorld(seed = WORLD_SEED) {
  const rng = makeRng(seed);
  const tiles = new Array(WORLD_W * WORLD_H);
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const nx = x / WORLD_W, ny = y / WORLD_H;
      const edge = Math.min(nx, 1 - nx, ny, 1 - ny);
      const falloff = clamp(edge * 4.2, 0, 1);
      const elev = clamp(fbm(x / 34, y / 34, seed, 4) * 0.95 + falloff * 0.22 - 0.1, 0, 1);
      const moist = fbm(x / 46 + 9, y / 46 + 3, seed ^ 0x5eed, 3);
      const biome = biomeFor(elev, moist, x, y);
      tiles[tileIndex(x, y)] = {
        x, y, elev, moist, biome,
        water: biome === "water",
        road: false, bridge: false, town: -1, region: 0,
        prop: hash2(x, y, seed ^ 0x9e37),
      };
    }
  }
  // Twelve named regions in a 4x3 lattice; each tile knows its region.
  const regions = REGION_NAMES.map((name, i) => ({
    id: i, name,
    cx: ((i % 4) + 0.5) * (WORLD_W / 4),
    cy: (Math.floor(i / 4) + 0.5) * (WORLD_H / 3),
    biome: BIOMES[i % BIOMES.length].id,
    discovered: false,
  }));
  for (const t of tiles) {
    const rx = Math.min(3, Math.floor(t.x / (WORLD_W / 4)));
    const ry = Math.min(2, Math.floor(t.y / (WORLD_H / 3)));
    t.region = ry * 4 + rx;
  }
  const landTiles = tiles.filter((t) => !t.water && t.elev < 0.8);
  function spacedSpot(minDist, taken, filter) {
    for (let tries = 0; tries < 400; tries++) {
      const t = landTiles[Math.floor(rng() * landTiles.length)];
      if (filter && !filter(t)) continue;
      if (taken.every((p) => dist2(t.x, t.y, p.x, p.y) >= minDist * minDist)) return t;
    }
    return null;
  }
  // Eighteen towns, spread across the continent, one of them the start.
  const towns = [];
  const townNames = new Set();
  while (towns.length < 18) {
    const spot = spacedSpot(26, towns, (t) => t.elev > 0.38 && t.elev < 0.72);
    if (!spot) break;
    let name = rngPick(rng, TOWN_A) + rngPick(rng, TOWN_B);
    if (townNames.has(name)) name = name + " " + (towns.length + 1);
    townNames.add(name);
    towns.push({
      id: towns.length, name, x: spot.x, y: spot.y,
      region: spot.region, biome: spot.biome,
      size: rngInt(rng, 5, 9), houses: [],
    });
  }
  towns.sort((a, b) => dist2(a.x, a.y, WORLD_W / 2, WORLD_H / 2) - dist2(b.x, b.y, WORLD_W / 2, WORLD_H / 2));
  towns.forEach((town, i) => { town.id = i; });
  for (const town of towns) {
    for (let dy = -town.size; dy <= town.size; dy++) {
      for (let dx = -town.size; dx <= town.size; dx++) {
        const x = town.x + dx, y = town.y + dy;
        if (!inWorld(x, y) || dx * dx + dy * dy > town.size * town.size) continue;
        const t = tiles[tileIndex(x, y)];
        if (!t.water) t.town = town.id;
      }
    }
    const houseCount = 7 + town.size;
    for (let i = 0; i < houseCount; i++) {
      const ang = (i / houseCount) * Math.PI * 2 + rng() * 0.5;
      const rad = 2.2 + rng() * (town.size - 2.6);
      town.houses.push({
        x: town.x + Math.cos(ang) * rad,
        y: town.y + Math.sin(ang) * rad * 0.82,
        w: rngRangeHouse(rng), hue: rngInt(rng, 0, 5), tall: rng() > 0.72,
      });
    }
  }
  function rngRangeHouse(r) { return 1.1 + r() * 0.9; }
  // Roads: every town joins its two nearest neighbours; bridges cross water.
  const roadPairs = new Set();
  const routes = [];
  for (const town of towns) {
    const near = towns.filter((o) => o !== town)
      .sort((a, b) => dist2(town.x, town.y, a.x, a.y) - dist2(town.x, town.y, b.x, b.y))
      .slice(0, 2);
    for (const other of near) {
      const key = Math.min(town.id, other.id) + "-" + Math.max(town.id, other.id);
      if (roadPairs.has(key)) continue;
      roadPairs.add(key);
      routes.push(carveRoad(tiles, town, other, rng));
    }
  }
  // Thirty-six landmarks, three of each kind, away from town centres.
  const landmarks = [];
  const lmNames = new Set();
  for (let i = 0; i < 36; i++) {
    const kind = LANDMARK_KINDS[i % LANDMARK_KINDS.length];
    const spot = spacedSpot(17, [...towns, ...landmarks],
      (t) => kind === "harbor" || kind === "lighthouse"
        ? nearWater(tiles, t.x, t.y, 4)
        : t.elev > 0.4);
    if (!spot) continue;
    let name = rngPick(rng, LANDMARK_A) + " " + rngPick(rng, LANDMARK_B);
    if (lmNames.has(name)) name = name + " " + (i + 1);
    lmNames.add(name);
    landmarks.push({
      id: landmarks.length, kind, name, x: spot.x, y: spot.y,
      region: spot.region, found: false,
    });
  }
  const start = towns[0];
  return {
    seed, tiles, regions, towns, landmarks, routes,
    spawn: { x: start.x + 1.5, y: start.y + 2.5 },
    startTown: start,
  };
}

function nearWater(tiles, x, y, r) {
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (inWorld(x + dx, y + dy) && tiles[tileIndex(x + dx, y + dy)].water) return true;
    }
  }
  return false;
}

function carveRoad(tiles, a, b, rng) {
  const points = [];
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2);
  const bend = (rng() - 0.5) * 0.35;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const sway = Math.sin(t * Math.PI) * bend;
    const x = a.x + (b.x - a.x) * t - (b.y - a.y) * sway;
    const y = a.y + (b.y - a.y) * t + (b.x - a.x) * sway;
    points.push({ x, y });
    const tx = Math.round(x), ty = Math.round(y);
    if (inWorld(tx, ty)) {
      const tile = tiles[tileIndex(tx, ty)];
      if (tile.water) tile.bridge = true;
      else tile.road = true;
    }
  }
  return { from: a.id, to: b.id, points, length: Math.round(steps / 2) };
}

export function tileAt(world, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (!inWorld(tx, ty)) return null;
  return world.tiles[tileIndex(tx, ty)];
}
export function isWalkable(world, x, y, vehicle) {
  const t = tileAt(world, x, y);
  if (!t) return false;
  if (vehicle === "skiff") return t.water || t.bridge;
  if (t.water) return t.bridge;
  return t.elev < 0.86;
}
export function worldCounts(world) {
  return {
    regions: world.regions.length,
    towns: world.towns.length,
    landmarks: world.landmarks.length,
    routes: world.routes.length,
    routeTiles: world.tiles.filter((t) => t.road || t.bridge).length,
    landTiles: world.tiles.filter((t) => !t.water).length,
  };
}
