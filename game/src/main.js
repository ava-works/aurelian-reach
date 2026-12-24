// Aurelian Reach entry point: world building, the game loop, movement,
// combat, quests, vehicles, modes and screenshot staging.
import { WORLD_SEED, MODES, DAY_LENGTH } from "./config.js";
import { generateWorld, tileAt, isWalkable } from "./world.js";
import { generatePeople, generateItems, generateCreatures, generateQuests, questCounts } from "./quests.js";
import { worldCounts } from "./world.js";
import { newGame, say, gainXp, addItem, useBeltItem, dayPhase, checkModeWin } from "./state.js";
import { makeInput, moveVector, consumePress, endFrame } from "./input.js";
import { drawWorld, drawHud, drawMapPanel, drawJournal, drawInventory, drawDialogue, drawTitle, drawHelp } from "./render.js";
import { ensureAudio, sfx, updateMusic } from "./audio.js";
import { makeRng, clamp, dist2 } from "./random.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed")) || WORLD_SEED;
const world = generateWorld(seed);
const content = {
  npcs: generatePeople(world, seed),
  items: generateItems(),
  species: generateCreatures(seed),
};
content.quests = generateQuests(world, content.npcs, content.items, content.species, seed);
const counts = { ...worldCounts(world), ...questCounts(content.quests, content.npcs, content.items, content.species), modes: MODES.length };
const input = makeInput(canvas);
const rng = makeRng(seed ^ 0x51ab);

let screen = "title";
let selectedMode = 0;
let state = newGame(world, content, "explore");
let creatures = spawnCreatures();
let lastTime = performance.now();
let stepTimer = 0;

function spawnCreatures() {
  const list = [];
  for (let i = 0; i < 90; i++) {
    const species = content.species[i % content.species.length];
    let x = 0, y = 0, tries = 0;
    do {
      x = 4 + rng() * 244;
      y = 4 + rng() * 160;
      tries++;
    } while (!isWalkable(world, x, y, null) && tries < 40);
    list.push({
      species, x, y, hp: species.hp, maxHp: species.hp,
      facing: rng() > 0.5 ? 1 : -1, phase: rng() * 6,
      wanderTimer: rng() * 3, dx: 0, dy: 0, attackTimer: 0,
    });
  }
  return list;
}

function startMode(modeId) {
  for (const quest of content.quests) { quest.state = "available"; quest.progress = 0; }
  for (const lm of world.landmarks) lm.found = false;
  for (const region of world.regions) region.discovered = false;
  state = newGame(world, content, modeId);
  creatures = spawnCreatures();
  screen = "play";
  const town = world.startTown;
  say(state, `Welcome to ${town.name}. Talk to the townsfolk (E), then follow the road.`);
  ensureAudio();
}

function nearestNpc(maxDist) {
  const p = state.player;
  let best = null, bestD = maxDist * maxDist;
  for (const npc of content.npcs) {
    const d = dist2(p.x, p.y, npc.x, npc.y);
    if (d < bestD) { bestD = d; best = npc; }
  }
  return best;
}
function nearestLandmark(maxDist) {
  const p = state.player;
  let best = null, bestD = maxDist * maxDist;
  for (const lm of world.landmarks) {
    const d = dist2(p.x, p.y, lm.x, lm.y);
    if (d < bestD) { bestD = d; best = lm; }
  }
  return best;
}
function nearestTown() {
  const p = state.player;
  let best = null, bestD = Infinity;
  for (const town of world.towns) {
    const d = dist2(p.x, p.y, town.x, town.y);
    if (d < bestD) { bestD = d; best = town; }
  }
  return { town: best, dist: Math.sqrt(bestD) };
}

function completeQuest(quest) {
  quest.state = "done";
  state.completedQuests += 1;
  state.player.gold += quest.reward;
  gainXp(state, 30);
  if (state.activeQuest === quest) state.activeQuest = null;
  say(state, `Quest complete: ${quest.title} (+${quest.reward} gold)`);
  sfx("quest");
  checkModeWin(state);
}
function questProgress(quest, amount) {
  quest.progress += amount;
  if (quest.progress >= quest.need) completeQuest(quest);
  else say(state, `${quest.title}: ${quest.progress}/${quest.need}`);
}

function interact() {
  const p = state.player;
  if (state.panel === "dialogue" && state.dialogueNpc) {
    const quest = content.quests.find((q) => q.giver === state.dialogueNpc.id && q.state === "available");
    if (quest) {
      quest.state = "active";
      state.activeQuest = quest;
      say(state, `Quest accepted: ${quest.title}. Follow the golden beam.`);
      sfx("quest");
    }
    state.panel = null;
    state.dialogueNpc = null;
    return;
  }
  if (p.vehicle) {
    p.vehicle = null;
    say(state, "You step down and stretch your legs.");
    return;
  }
  const npc = nearestNpc(2.4);
  if (npc) {
    state.panel = "dialogue";
    state.dialogueNpc = npc;
    sfx("talk");
    return;
  }
  const { town, dist } = nearestTown();
  const tile = tileAt(world, p.x, p.y);
  if (dist < town.size + 2) {
    p.vehicle = "cart";
    say(state, `You take the wayfarer cart from ${town.name}. Roads are faster.`);
    sfx("coin");
    return;
  }
  if (tile && !tile.water && nearWaterTile(p.x, p.y)) {
    p.vehicle = "skiff";
    say(state, "You push the skiff into the water. Sail with WASD.");
    sfx("splash");
    return;
  }
  const lm = nearestLandmark(2.6);
  if (lm) discoverLandmark(lm);
}
function nearWaterTile(x, y) {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const t = tileAt(world, x + dx, y + dy);
      if (t && t.water) return true;
    }
  }
  return false;
}
function discoverLandmark(lm) {
  if (!lm.found) {
    lm.found = true;
    state.landmarksFound += 1;
    gainXp(state, 18);
    say(state, `Landmark found: ${lm.name} (${state.landmarksFound}/36)`);
    sfx("discover");
  }
  const quest = state.activeQuest;
  if (quest && quest.landmark === lm.id && ["visit", "light", "recover", "gather"].includes(quest.kind)) {
    if (quest.kind === "gather") { addItem(state, quest.item, 1); questProgress(quest, 1); }
    else questProgress(quest, 1);
  }
  checkModeWin(state);
}

function attack() {
  const p = state.player;
  if (p.attackTimer > 0) return;
  p.attackTimer = 0.38;
  sfx("swing");
  let hitSomething = false;
  for (const c of creatures) {
    if (dist2(p.x, p.y, c.x, c.y) < 5.2) {
      c.hp -= 4 + p.level * 2;
      c.x += (c.x - p.x) * 0.24;
      c.y += (c.y - p.y) * 0.24;
      hitSomething = true;
      sfx("hit");
      if (c.hp <= 0) killCreature(c);
    }
  }
  if (!hitSomething) {
    const lm = nearestLandmark(2.8);
    if (lm) discoverLandmark(lm);
  }
}
function killCreature(c) {
  const p = state.player;
  gainXp(state, 12);
  addItem(state, c.species.drop, 1);
  say(state, `${c.species.name} driven off. It dropped ${content.items[c.species.drop].name}.`);
  const quest = state.activeQuest;
  if (quest && quest.kind === "hunt" && quest.creature === c.species.id) questProgress(quest, 1);
  if (state.mode === "nightwatch") {
    state.watchWave += 0.2;
    if (state.watchWave >= 5) checkModeWin(state);
  }
  const species = c.species;
  c.hp = species.hp;
  c.x = clamp(p.x + (rng() - 0.5) * 90, 4, 248);
  c.y = clamp(p.y + (rng() - 0.5) * 70, 4, 164);
  if (!isWalkable(world, c.x, c.y, null)) { c.x = world.spawn.x + 20; c.y = world.spawn.y + 12; }
}

function updatePlayer(dt) {
  const p = state.player;
  const move = moveVector(input);
  const sprinting = (input.keys.has("shift")) && p.stamina > 0 && !p.vehicle;
  let speed = p.vehicle === "cart" ? 10.5 : p.vehicle === "skiff" ? 8.5 : sprinting ? 8.6 : 5.6;
  const tile = tileAt(world, p.x, p.y);
  if (tile && tile.road && p.vehicle === "cart") speed *= 1.35;
  if (tile && tile.biome === "marsh" && !p.vehicle) speed *= 0.72;
  p.moving = move.active;
  if (move.active) {
    p.facing = move.dx !== 0 ? Math.sign(move.dx) : p.facing;
    const nx = p.x + move.dx * speed * dt;
    const ny = p.y + move.dy * speed * dt;
    if (isWalkable(world, nx, p.y, p.vehicle)) p.x = nx;
    if (isWalkable(world, p.x, ny, p.vehicle)) p.y = ny;
    if (sprinting) p.stamina = Math.max(0, p.stamina - dt * 7);
    stepTimer -= dt;
    if (stepTimer <= 0) { stepTimer = 0.34; sfx("step"); }
  } else {
    p.stamina = Math.min(p.maxStamina, p.stamina + dt * 5);
  }
  p.attackTimer = Math.max(0, p.attackTimer - dt);
  p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  // Discovery: region + nearby landmark + map reveal
  const here = tileAt(world, p.x, p.y);
  if (here) {
    const region = world.regions[here.region];
    if (!region.discovered) {
      region.discovered = true;
      state.regionsFound += 1;
      say(state, `Region charted: ${region.name} (${state.regionsFound}/12)`);
      sfx("discover");
      const quest = state.activeQuest;
      if (quest && quest.kind === "chart" && quest.region === region.id) questProgress(quest, 1);
    }
  }
  const lm = nearestLandmark(3.2);
  if (lm && !lm.found) discoverLandmark(lm);
  // Quest arrival checks
  const quest = state.activeQuest;
  if (quest && ["deliver", "escort"].includes(quest.kind)) {
    if (dist2(p.x, p.y, quest.target.x, quest.target.y) < 16) questProgress(quest, 1);
  }
  // Treasure caches
  if (state.mode === "treasure") {
    state.treasureTimer -= dt;
    for (const cache of state.caches) {
      if (!cache.found && dist2(p.x, p.y, cache.x, cache.y) < 4) {
        cache.found = true;
        state.cachesFound += 1;
        p.gold += 40;
        say(state, `Cache dug up near ${cache.near}! (${state.cachesFound}/12, +40 gold)`);
        sfx("coin");
        checkModeWin(state);
      }
    }
    if (state.treasureTimer <= 0 && !state.won) state.over = true;
  }
  if (p.hp <= 0) state.over = true;
}

function updateCreatures(dt) {
  const p = state.player;
  const night = dayPhase(state) === "night";
  for (const c of creatures) {
    const d2 = dist2(p.x, p.y, c.x, c.y);
    const active = c.species.nocturnal ? night || d2 < 30 : true;
    c.wanderTimer -= dt;
    if (c.wanderTimer <= 0) {
      c.wanderTimer = 1.5 + rng() * 2.5;
      const ang = rng() * Math.PI * 2;
      c.dx = Math.cos(ang); c.dy = Math.sin(ang);
    }
    let vx = c.dx, vy = c.dy, speed = c.species.speed;
    if (active && d2 < 64 && state.mode !== "treasure") {
      const d = Math.sqrt(d2) || 1;
      vx = (p.x - c.x) / d; vy = (p.y - c.y) / d;
      speed = c.species.speed * 1.7;
      if (d2 < 2.6 && p.hurtTimer <= 0 && !p.vehicle) {
        p.hp -= c.species.damage;
        p.hurtTimer = 0.8;
        say(state, `A ${c.species.name} bites for ${c.species.damage}!`);
        sfx("hurt");
      }
    }
    const nx = c.x + vx * speed * dt;
    const ny = c.y + vy * speed * dt;
    if (isWalkable(world, nx, c.y, null)) c.x = nx;
    if (isWalkable(world, c.x, ny, null)) c.y = ny;
    c.facing = vx !== 0 ? Math.sign(vx) : c.facing;
  }
}
function updateNpcs(dt, now) {
  for (const npc of content.npcs) {
    npc.x = npc.homeX + Math.sin(now * 0.24 + npc.phase) * 1.7;
    npc.y = npc.homeY + Math.cos(now * 0.19 + npc.phase) * 1.2;
  }
  void dt;
}

function update(dt, now) {
  if (screen === "title") {
    if (consumePress(input, "w") || consumePress(input, "arrowup")) selectedMode = (selectedMode + MODES.length - 1) % MODES.length;
    if (consumePress(input, "s") || consumePress(input, "arrowdown")) selectedMode = (selectedMode + 1) % MODES.length;
    if (consumePress(input, "enter") || input.clicked) startMode(MODES[selectedMode].id);
    return;
  }
  if (state.won || state.over) {
    if (consumePress(input, "enter")) screen = "title";
    return;
  }
  state.time += dt;
  state.messageTimer = Math.max(0, state.messageTimer - dt);
  state.weatherTimer -= dt;
  if (state.weatherTimer <= 0) {
    state.weatherTimer = 45 + rng() * 60;
    state.weather = rng() > 0.68 ? "rain" : "clear";
    if (state.weather === "rain") say(state, "Rain sweeps in over the Reach.");
  }
  if (consumePress(input, "escape")) { state.panel = null; state.dialogueNpc = null; }
  if (consumePress(input, "m")) state.panel = state.panel === "map" ? null : "map";
  if (consumePress(input, "q")) state.panel = state.panel === "journal" ? null : "journal";
  if (consumePress(input, "i")) state.panel = state.panel === "inventory" ? null : "inventory";
  if (consumePress(input, "h")) state.panel = state.panel === "help" ? null : "help";
  for (let i = 1; i <= 4; i++) {
    if (consumePress(input, String(i))) useBeltItem(state, i - 1, content.items);
  }
  if (consumePress(input, "e")) interact();
  if (consumePress(input, " ") || input.clicked) attack();
  if (!state.panel) {
    updatePlayer(dt);
    updateCreatures(dt);
  }
  updateNpcs(dt, now);
  updateMusic(dt, dayPhase(state) === "night");
}

function draw(now) {
  if (screen === "title") {
    drawTitle(ctx, world, counts, selectedMode, now);
    return;
  }
  drawWorld(ctx, world, content, state, creatures, now);
  drawHud(ctx, world, content, state, counts);
  if (state.panel === "map") drawMapPanel(ctx, world, state);
  if (state.panel === "journal") drawJournal(ctx, world, content, state);
  if (state.panel === "inventory") drawInventory(ctx, content, state);
  if (state.panel === "dialogue") drawDialogue(ctx, world, content, state);
  if (state.panel === "help") drawHelp(ctx);
}

function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastTime) / 1000);
  lastTime = nowMs;
  update(dt, nowMs / 1000);
  draw(nowMs / 1000);
  endFrame(input);
  requestAnimationFrame(frame);
}

// Screenshot staging: ?shot=cover|map|town|night poses a real game state.
function stageShot(name) {
  startMode("explore");
  const town = world.startTown;
  const firstQuest = content.quests.find((q) => q.giverTown === town.id) || content.quests[0];
  firstQuest.state = "active";
  state.activeQuest = firstQuest;
  if (name === "cover") {
    // One frame, whole game: town roofs behind, the named road running
    // diagonally to a watchtower landmark, quest beam on the landmark,
    // tracker + minimap proving task and map.
    const tower = world.landmarks
      .filter((l) => l.kind === "watchtower")
      .sort((a, b) => dist2(town.x, town.y, a.x, a.y) - dist2(town.x, town.y, b.x, b.y))[0];
    const towerQuest = content.quests.find((q) => q.landmark === tower.id && q.kind === "visit")
      || content.quests.find((q) => q.landmark === tower.id);
    if (towerQuest) {
      firstQuest.state = "available";
      towerQuest.state = "active";
      state.activeQuest = towerQuest;
    }
    state.player.x = town.x + (tower.x - town.x) * 0.42;
    state.player.y = town.y + (tower.y - town.y) * 0.42 + 1.5;
    state.player.facing = tower.x >= town.x ? 1 : -1;
    state.time = DAY_LENGTH * 0.34;
    say(state, `${town.name} behind you — ${tower.name} ahead.`);
  } else if (name === "map") {
    state.player.x = town.x + 3;
    state.player.y = town.y + 3;
    state.panel = "map";
    for (const lm of world.landmarks.slice(0, 9)) lm.found = true;
    state.landmarksFound = 9;
  } else if (name === "town") {
    // A different town and biome from the cover, close on the giver.
    const farTown = world.towns[world.towns.length - 3];
    const farQuest = content.quests.find((q) => q.giverTown === farTown.id) || firstQuest;
    const giver = content.npcs[farQuest.giver];
    firstQuest.state = "available";
    farQuest.state = "active";
    state.activeQuest = farQuest;
    state.player.x = giver.x + 1.6;
    state.player.y = giver.y + 1.2;
    state.panel = "dialogue";
    state.dialogueNpc = giver;
    state.time = DAY_LENGTH * 0.4;
  } else if (name === "night") {
    // Dusk, not full night: cart, lantern, road and landmark all read.
    const post = world.landmarks.find((l) => l.kind === "lantern post") || world.landmarks[0];
    state.player.x = post.x + 3.5;
    state.player.y = post.y + 3;
    state.player.vehicle = "cart";
    state.time = DAY_LENGTH * 0.63;
    post.found = true;
    state.landmarksFound = 4;
    say(state, "Dusk on the road. The lantern posts keep it kind.");
  }
  const here = tileAt(world, state.player.x, state.player.y);
  if (here && !world.regions[here.region].discovered) {
    world.regions[here.region].discovered = true;
    state.regionsFound = Math.max(state.regionsFound, 1);
  }
  state.messageTimer = 999;
  draw(12.5);
}
const shot = params.get("shot");
if (shot) stageShot(shot);
else draw(0);
requestAnimationFrame(frame);
window.__aurelian = { world, content, counts, getState: () => state };
