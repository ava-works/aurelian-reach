// People, quests, items and creatures: generated against the real
// towns and landmarks of the continent, so every task can be finished.
import { makeRng, rngInt, rngPick } from "./random.js";

const FIRST = ["Mira", "Tomas", "Elowen", "Bram", "Sella", "Corin", "Anya", "Felix", "Odette", "Rurik", "Lina", "Caspar", "Ines", "Haldor", "Priya", "Silas", "Noor", "Edith", "Marlowe", "Tessa", "Alban", "Rhea", "Osman", "Wren"];
const LAST = ["Ashdown", "Bellwether", "Copperfield", "Dunmore", "Emberly", "Fairwind", "Goldleaf", "Holloway", "Ironwood", "Lantern", "Marsh", "Nightingale", "Oakenheel", "Perrin", "Quill", "Rook", "Saltmarsh", "Thistledown", "Underbough", "Vale", "Windermere", "Yarrow", "Zephyr", "Alder"];
export const ROLES = ["innkeeper", "blacksmith", "herbalist", "cartographer", "ferrymaster", "baker", "ranger", "tinker", "lighthouse keeper", "stablehand", "alchemist", "bard"];
const ROLE_LINES = {
  innkeeper: "Roads are safer with a full belly. Rest here any time.",
  blacksmith: "Mind the sparks. I can mend anything the road breaks.",
  herbalist: "The marsh herbs glow after rain. Bring me some, will you?",
  cartographer: "Every blank on my map itches. Chart what you find.",
  ferrymaster: "The skiff is yours when the water calls.",
  baker: "First loaf is free for wayfarers. House rule.",
  ranger: "Creatures grow bold at night. Keep your lantern lit.",
  tinker: "Gears, bells, buckles — I fix them all, eventually.",
  "lighthouse keeper": "My light has not gone out in thirty years.",
  stablehand: "The cart horse likes you. That is rare, trust me.",
  alchemist: "Do not drink the blue one. Or do. Science needs data.",
  bard: "I am writing the ballad of whoever crosses this continent.",
};
const ITEM_BASES = [
  ["travel bread", "food"], ["smoked trout", "food"], ["amber apple", "food"], ["honey cake", "food"],
  ["healing draught", "potion"], ["stamina tonic", "potion"], ["lantern oil", "potion"], ["frost salve", "potion"],
  ["iron shortsword", "weapon"], ["ashwood bow", "weapon"], ["copper mace", "weapon"], ["ranger spear", "weapon"],
  ["oak shield", "armor"], ["leather jerkin", "armor"], ["brass helm", "armor"], ["wayfarer cloak", "armor"],
  ["glowcap mushroom", "herb"], ["marsh reed", "herb"], ["ember pepper", "herb"], ["frost mint", "herb"],
  ["copper ore", "material"], ["pine resin", "material"], ["salt crystal", "material"], ["river pearl", "material"],
];
const ITEM_TIERS = ["plain", "sturdy", "fine"];
const CREATURE_A = ["Bramble", "Ember", "Frost", "Marsh", "Stone", "Gull", "Thorn", "Mist", "Cinder", "Reed", "Amber", "Night"];
const CREATURE_B = ["boar", "fox", "wisp", "crab", "stag", "owl", "serpent", "badger", "lynx", "toad", "raven", "wolf"];
const QUEST_VERBS = {
  deliver: "Carry", gather: "Gather", hunt: "Drive off", visit: "Reach",
  chart: "Chart", escort: "Escort", light: "Relight", recover: "Recover",
};

export function generatePeople(world, seed) {
  const rng = makeRng(seed ^ 0xbeef);
  const npcs = [];
  for (const town of world.towns) {
    const count = town.id === 0 ? 8 : 5;
    for (let i = 0; i < count && npcs.length < 96; i++) {
      const role = ROLES[(town.id * 5 + i) % ROLES.length];
      const ang = rng() * Math.PI * 2;
      const rad = 1.6 + rng() * (town.size - 2);
      npcs.push({
        id: npcs.length,
        name: rngPick(rng, FIRST) + " " + rngPick(rng, LAST),
        role, town: town.id,
        x: town.x + Math.cos(ang) * rad,
        y: town.y + Math.sin(ang) * rad * 0.8,
        homeX: 0, homeY: 0, phase: rng() * Math.PI * 2,
        line: ROLE_LINES[role], hue: rngInt(rng, 0, 7),
      });
      const npc = npcs[npcs.length - 1];
      npc.homeX = npc.x; npc.homeY = npc.y;
    }
  }
  while (npcs.length < 96) {
    const town = world.towns[npcs.length % world.towns.length];
    const role = ROLES[npcs.length % ROLES.length];
    npcs.push({
      id: npcs.length, name: rngPick(rng, FIRST) + " " + rngPick(rng, LAST),
      role, town: town.id, x: town.x + 1, y: town.y + 1,
      homeX: town.x + 1, homeY: town.y + 1, phase: rng() * 6,
      line: ROLE_LINES[role], hue: rngInt(rng, 0, 7),
    });
  }
  return npcs;
}

export function generateItems() {
  const items = [];
  for (const tier of ITEM_TIERS) {
    for (const [base, kind] of ITEM_BASES) {
      const tierIndex = ITEM_TIERS.indexOf(tier);
      items.push({
        id: items.length, name: tier + " " + base, kind, tier: tierIndex,
        power: 2 + tierIndex * 3 + (items.length % 4),
        price: 4 + tierIndex * 9 + (items.length % 7),
      });
    }
  }
  return items;
}

export function generateCreatures(seed) {
  const rng = makeRng(seed ^ 0xc0ffee);
  const species = [];
  for (let i = 0; i < 24; i++) {
    species.push({
      id: i,
      name: CREATURE_A[i % CREATURE_A.length] + " " + CREATURE_B[Math.floor(i / 2) % CREATURE_B.length],
      hp: 8 + rngInt(rng, 0, 26),
      speed: 0.7 + rng() * 1.5,
      damage: 1 + rngInt(rng, 0, 5),
      nocturnal: i % 3 === 2,
      hue: rngInt(rng, 0, 9),
      drop: rngInt(rng, 0, 71),
    });
  }
  return species;
}

export function generateQuests(world, npcs, items, species, seed) {
  const rng = makeRng(seed ^ 0x9a57);
  const kinds = Object.keys(QUEST_VERBS);
  const quests = [];
  for (let i = 0; i < 48; i++) {
    const kind = kinds[i % kinds.length];
    const giver = npcs[(i * 2) % npcs.length];
    const giverTown = world.towns[giver.town];
    const otherTown = world.towns[(giver.town + 1 + (i % (world.towns.length - 1))) % world.towns.length];
    const landmark = world.landmarks[i % world.landmarks.length];
    const item = items[(i * 3) % items.length];
    const creature = species[i % species.length];
    const region = world.regions[i % world.regions.length];
    const need = kind === "gather" || kind === "hunt" ? 3 + (i % 4) : 1;
    const target = {
      deliver: { x: otherTown.x, y: otherTown.y, label: otherTown.name },
      gather: { x: landmark.x, y: landmark.y, label: landmark.name },
      hunt: { x: landmark.x, y: landmark.y, label: landmark.name },
      visit: { x: landmark.x, y: landmark.y, label: landmark.name },
      chart: { x: region.cx, y: region.cy, label: region.name },
      escort: { x: otherTown.x, y: otherTown.y, label: otherTown.name },
      light: { x: landmark.x, y: landmark.y, label: landmark.name },
      recover: { x: landmark.x, y: landmark.y, label: landmark.name },
    }[kind];
    const detail = {
      deliver: `Take the ${item.name} to ${otherTown.name} for ${giver.name}.`,
      gather: `Collect ${need} ${item.name} near ${landmark.name}.`,
      hunt: `Drive off ${need} ${creature.name}s around ${landmark.name}.`,
      visit: `Stand at ${landmark.name} (${landmark.kind}) and mark it found.`,
      chart: `Cross into ${region.name} and chart the region.`,
      escort: `Walk with ${giver.name}'s cousin to ${otherTown.name}.`,
      light: `Relight the beacon at ${landmark.name} before nightfall.`,
      recover: `Recover the lost ${item.name} at ${landmark.name}.`,
    }[kind];
    quests.push({
      id: i, kind, need, giver: giver.id, giverTown: giverTown.id,
      item: item.id, creature: creature.id, landmark: landmark.id,
      region: region.id, target,
      title: `${QUEST_VERBS[kind]}: ${target.label}`,
      detail,
      reward: 12 + (i % 9) * 6,
      state: "available", progress: 0,
    });
  }
  return quests;
}

export function questCounts(quests, npcs, items, species) {
  return {
    quests: quests.length,
    questKinds: new Set(quests.map((q) => q.kind)).size,
    npcs: npcs.length,
    roles: new Set(npcs.map((n) => n.role)).size,
    items: items.length,
    species: species.length,
  };
}
