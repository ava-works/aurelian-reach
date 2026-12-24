// Player state and the four modes: health, stamina, gold, inventory,
// quest progress, map discovery and mode objectives.
import { WORLD_W, WORLD_H, DAY_LENGTH } from "./config.js";
import { clamp } from "./random.js";

export function newGame(world, content, modeId) {
  return {
    mode: modeId,
    time: DAY_LENGTH * 0.32, // mid-morning
    weather: "clear",
    weatherTimer: 40,
    player: {
      x: world.spawn.x, y: world.spawn.y, vx: 0, vy: 0,
      facing: 1, moving: false, vehicle: null,
      hp: 40, maxHp: 40, stamina: 30, maxStamina: 30,
      gold: 25, level: 1, xp: 0, attackTimer: 0, hurtTimer: 0,
    },
    inventory: new Map([[0, 2], [4, 1], [6, 1]]),
    belt: [4, 5, 0, 6],
    activeQuest: null,
    completedQuests: 0,
    discovered: new Uint8Array(WORLD_W * WORLD_H),
    landmarksFound: 0,
    regionsFound: 0,
    caches: modeId === "treasure" ? makeCaches(world) : [],
    cachesFound: 0,
    treasureTimer: 300,
    watchWave: 0,
    watchPosts: world.landmarks.filter((l) => l.kind === "lantern post").slice(0, 3),
    message: "",
    messageTimer: 0,
    panel: null, // map | journal | inventory | dialogue | help
    dialogueNpc: null,
    won: false,
    over: false,
  };
}

function makeCaches(world) {
  const caches = [];
  const spots = world.landmarks.filter((_, i) => i % 3 === 0).slice(0, 12);
  for (const spot of spots) {
    caches.push({ x: spot.x + 2, y: spot.y + 1, found: false, near: spot.name });
  }
  return caches;
}

export function say(state, text) {
  state.message = text;
  state.messageTimer = 4.5;
}

export function gainXp(state, amount) {
  const p = state.player;
  p.xp += amount;
  while (p.xp >= p.level * 40) {
    p.xp -= p.level * 40;
    p.level += 1;
    p.maxHp += 6;
    p.hp = p.maxHp;
    say(state, `Level ${p.level}! The road feels shorter already.`);
  }
}

export function addItem(state, itemId, count = 1) {
  state.inventory.set(itemId, (state.inventory.get(itemId) || 0) + count);
}

export function useBeltItem(state, slot, items) {
  const itemId = state.belt[slot];
  const held = state.inventory.get(itemId) || 0;
  if (!held) { say(state, "That belt slot is empty."); return false; }
  const item = items[itemId];
  const p = state.player;
  if (item.kind === "food") p.hp = clamp(p.hp + item.power * 2, 0, p.maxHp);
  else if (item.name.includes("stamina")) p.stamina = p.maxStamina;
  else if (item.kind === "potion") p.hp = clamp(p.hp + item.power * 3, 0, p.maxHp);
  else { say(state, `${item.name} is not for using here.`); return false; }
  state.inventory.set(itemId, held - 1);
  say(state, `Used ${item.name}.`);
  return true;
}

export function dayPhase(state) {
  const t = (state.time % DAY_LENGTH) / DAY_LENGTH;
  if (t < 0.22) return "dawn";
  if (t < 0.55) return "day";
  if (t < 0.68) return "dusk";
  return "night";
}
export function darkness(state) {
  const t = (state.time % DAY_LENGTH) / DAY_LENGTH;
  if (t < 0.18) return 0.25 - t;
  if (t < 0.58) return 0;
  if (t < 0.72) return (t - 0.58) * 4.4;
  if (t < 0.94) return 0.62;
  return 0.62 - (t - 0.94) * 6;
}

export function modeObjective(state) {
  if (state.mode === "cartographer") {
    return `Landmarks pinned ${state.landmarksFound}/36 · regions ${state.regionsFound}/12`;
  }
  if (state.mode === "treasure") {
    const left = Math.max(0, Math.ceil(state.treasureTimer));
    return `Caches ${state.cachesFound}/12 · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} left`;
  }
  if (state.mode === "nightwatch") {
    return `Night Watch wave ${state.watchWave + 1} · hold the lantern posts`;
  }
  return `Quests done ${state.completedQuests}/48 · landmarks ${state.landmarksFound}/36`;
}

export function checkModeWin(state) {
  if (state.mode === "cartographer" && state.landmarksFound >= 36) state.won = true;
  if (state.mode === "treasure" && state.cachesFound >= 12) state.won = true;
  if (state.mode === "nightwatch" && state.watchWave >= 5) state.won = true;
  if (state.mode === "explore" && state.completedQuests >= 12) state.won = true;
  return state.won;
}
