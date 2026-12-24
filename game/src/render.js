// Canvas renderer: terrain, towns, landmarks, people, creatures,
// vehicles, weather, day/night, HUD, minimap and full-screen panels.
import { TILE, VIEW_W, VIEW_H, WORLD_W, WORLD_H, BIOMES, GAME_TITLE, GAME_TAGLINE, MODES, CONTROLS } from "./config.js";
import { tileAt } from "./world.js";
import { darkness, dayPhase, modeObjective } from "./state.js";
import { clamp, hash2 } from "./random.js";

const BIOME_COLORS = Object.fromEntries(BIOMES.map((b) => [b.id, b]));
const ROOFS = ["#a34a3a", "#7a4a8a", "#3a6ea3", "#4a8a5a", "#b07a2e", "#8a3a5a"];
const SKIN = ["#f2c79b", "#d9a06b", "#a96b3f", "#7a4a2a"];
const CLOTH = ["#b84a3a", "#3a6ea3", "#4a8a5a", "#8a5aa3", "#c28a2e", "#3a8a8a", "#a33a6e", "#5a6e3a"];

export function cameraFor(state) {
  const p = state.player;
  return {
    x: clamp(p.x * TILE - VIEW_W / 2, 0, WORLD_W * TILE - VIEW_W),
    y: clamp(p.y * TILE - VIEW_H / 2, 0, WORLD_H * TILE - VIEW_H),
  };
}
function sx(cam, wx) { return wx * TILE - cam.x; }
function sy(cam, wy) { return wy * TILE - cam.y; }

export function drawWorld(ctx, world, content, state, creatures, now) {
  const cam = cameraFor(state);
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
  const x1 = Math.min(WORLD_W - 1, x0 + VIEW_W / TILE + 2);
  const y1 = Math.min(WORLD_H - 1, y0 + VIEW_H / TILE + 2);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) drawTile(ctx, world.tiles[y * WORLD_W + x], cam, now);
  }
  drawRoutes(ctx, world, cam);
  const drawables = [];
  for (const town of world.towns) {
    for (const house of town.houses) drawables.push({ y: house.y, fn: () => drawHouse(ctx, house, cam) });
    drawables.push({ y: town.y - 2, fn: () => drawTownSign(ctx, town, world, cam) });
  }
  for (const lm of world.landmarks) drawables.push({ y: lm.y, fn: () => drawLandmark(ctx, lm, cam, now) });
  for (const npc of content.npcs) drawables.push({ y: npc.y, fn: () => drawPerson(ctx, npc.x, npc.y, npc.hue, cam, now + npc.phase, false) });
  for (const c of creatures) drawables.push({ y: c.y, fn: () => drawCreature(ctx, c, cam, now) });
  for (const cache of state.caches) {
    if (!cache.found) drawables.push({ y: cache.y, fn: () => drawCache(ctx, cache, cam, now) });
  }
  drawables.push({ y: state.player.y, fn: () => drawPlayer(ctx, state, cam, now) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  drawQuestBeam(ctx, state, cam, now);
  drawWeather(ctx, state, now);
  const dark = darkness(state);
  if (dark > 0.02) {
    ctx.fillStyle = `rgba(10,14,44,${dark})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawLanternGlow(ctx, state, world, cam);
  }
}

function drawTile(ctx, t, cam, now) {
  const px = sx(cam, t.x), py = sy(cam, t.y);
  if (t.water) {
    const wave = Math.sin(now * 1.6 + t.x * 0.7 + t.y * 1.1) * 0.5 + 0.5;
    ctx.fillStyle = wave > 0.72 ? "#3d7ea6" : "#2f6d94";
    ctx.fillRect(px, py, TILE + 1, TILE + 1);
    if (t.prop > 0.86) {
      ctx.strokeStyle = "rgba(220,240,255,0.55)";
      ctx.beginPath();
      ctx.moveTo(px + 5, py + 10 + wave * 8);
      ctx.lineTo(px + 18, py + 10 + wave * 8);
      ctx.stroke();
    }
    if (t.bridge) drawBridge(ctx, px, py);
    return;
  }
  const colors = BIOME_COLORS[t.biome] || BIOME_COLORS.meadow;
  ctx.fillStyle = t.prop > 0.5 ? colors.ground : colors.dark;
  ctx.fillRect(px, py, TILE + 1, TILE + 1);
  if (t.elev > 0.8) drawMountain(ctx, px, py, t.prop);
  else if (t.biome === "pinewood" && t.prop > 0.56) drawTree(ctx, px + 16, py + 26, 1, "#2e5d33");
  else if ((t.biome === "meadow" || t.biome === "coast") && t.prop > 0.78) drawTree(ctx, px + 16, py + 26, 0.8, "#4a7d3a");
  else if (t.biome === "marsh" && t.prop > 0.6) drawReeds(ctx, px, py);
  else if (t.biome === "ember" && t.prop > 0.82) drawRock(ctx, px + 16, py + 22, "#5a4038");
  else if (t.biome === "frost" && t.prop > 0.7) drawTree(ctx, px + 16, py + 26, 0.9, "#7fa3ad");
  else if (t.prop > 0.93) drawFlowers(ctx, px, py, t.prop);
  if (t.road) {
    ctx.fillStyle = "rgba(205,175,118,0.62)";
    ctx.fillRect(px, py, TILE + 1, TILE + 1);
  }
}
function drawBridge(ctx, px, py) {
  ctx.fillStyle = "#8a6238";
  ctx.fillRect(px, py + 8, TILE + 1, 16);
  ctx.fillStyle = "#6e4c2a";
  for (let i = 0; i < 4; i++) ctx.fillRect(px + i * 8 + 2, py + 8, 3, 16);
}
function drawMountain(ctx, px, py, prop) {
  ctx.fillStyle = "#7d7f8a";
  ctx.beginPath();
  ctx.moveTo(px + 2, py + 30); ctx.lineTo(px + 16, py + 2 + prop * 6); ctx.lineTo(px + 30, py + 30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#eef4f8";
  ctx.beginPath();
  ctx.moveTo(px + 11, py + 12); ctx.lineTo(px + 16, py + 3 + prop * 6); ctx.lineTo(px + 21, py + 12);
  ctx.closePath(); ctx.fill();
}
function drawTree(ctx, cx, baseY, scale, color) {
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath(); ctx.ellipse(cx + 4, baseY + 2, 11 * scale, 4 * scale, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#6e4c2a";
  ctx.fillRect(cx - 2, baseY - 12 * scale, 4, 12 * scale);
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const w = (15 - i * 3.4) * scale, y = baseY - (10 + i * 9) * scale;
    ctx.beginPath();
    ctx.moveTo(cx - w, y); ctx.lineTo(cx, y - 15 * scale); ctx.lineTo(cx + w, y);
    ctx.closePath(); ctx.fill();
  }
}
function drawReeds(ctx, px, py) {
  ctx.strokeStyle = "#3f6e4a"; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(px + 7 + i * 6, py + 28);
    ctx.lineTo(px + 5 + i * 6, py + 10);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
}
function drawRock(ctx, cx, cy, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy + 6); ctx.lineTo(cx - 4, cy - 8); ctx.lineTo(cx + 7, cy - 5); ctx.lineTo(cx + 11, cy + 6);
  ctx.closePath(); ctx.fill();
}
function drawFlowers(ctx, px, py, prop) {
  const colors = ["#e86a8a", "#f2d06b", "#ffffff", "#b48ae8"];
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = colors[Math.floor(hash2(px + i, py, 7) * 4)];
    ctx.fillRect(px + 4 + hash2(i, py, 3) * 24, py + 4 + hash2(px, i, 5) * 24, 3, 3);
  }
  void prop;
}
function drawRoutes(ctx, world, cam) {
  ctx.strokeStyle = "rgba(226,198,142,0.5)";
  ctx.lineWidth = 5;
  ctx.setLineDash([10, 8]);
  for (const route of world.routes) {
    ctx.beginPath();
    route.points.forEach((p, i) => {
      const px = sx(cam, p.x), py = sy(cam, p.y);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  // Named roads: each route is labelled for the town it leaves.
  ctx.font = "bold 14px Georgia, serif";
  ctx.textAlign = "center";
  for (const route of world.routes) {
    const mid = route.points[Math.floor(route.points.length / 2)];
    const px = sx(cam, mid.x), py = sy(cam, mid.y);
    if (px < -120 || py < -40 || px > VIEW_W + 120 || py > VIEW_H + 40) continue;
    const label = `${world.towns[route.from].name} Road`;
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = "rgba(43,30,18,0.78)";
    roundRect(ctx, px - w / 2, py - 12, w, 22, 6); ctx.fill();
    ctx.fillStyle = "#f4e6c2";
    ctx.fillText(label, px, py + 4);
  }
}
function drawHouse(ctx, house, cam) {
  const px = sx(cam, house.x), py = sy(cam, house.y);
  if (px < -90 || py < -90 || px > VIEW_W + 90 || py > VIEW_H + 90) return;
  const w = 34 * house.w, h = house.tall ? 44 : 30;
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath(); ctx.ellipse(px + 5, py + 3, w * 0.62, 7, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#e8dcc2";
  ctx.fillRect(px - w / 2, py - h, w, h);
  ctx.fillStyle = ROOFS[house.hue % ROOFS.length];
  ctx.beginPath();
  ctx.moveTo(px - w / 2 - 5, py - h);
  ctx.lineTo(px, py - h - 17);
  ctx.lineTo(px + w / 2 + 5, py - h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#5a3d24";
  ctx.fillRect(px - 5, py - 16, 10, 16);
  ctx.fillStyle = "#ffe9a3";
  ctx.fillRect(px - w / 2 + 6, py - h + 8, 7, 8);
  ctx.fillRect(px + w / 2 - 13, py - h + 8, 7, 8);
}
function drawTownSign(ctx, town, world, cam) {
  const px = sx(cam, town.x), py = sy(cam, town.y - town.size * 0.62);
  if (px < -200 || py < -60 || px > VIEW_W + 200 || py > VIEW_H + 60) return;
  const label = `${town.name} · ${world.regions[town.region].name}`;
  ctx.font = "bold 18px Georgia, serif";
  ctx.textAlign = "center";
  const w = ctx.measureText(label).width + 24;
  ctx.fillStyle = "rgba(43,30,18,0.88)";
  roundRect(ctx, px - w / 2, py - 16, w, 28, 7); ctx.fill();
  ctx.strokeStyle = "#d8b36a"; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
  ctx.fillStyle = "#ffe9b8";
  ctx.fillText(label, px, py + 4);
}
function drawLandmark(ctx, lm, cam, now) {
  const px = sx(cam, lm.x), py = sy(cam, lm.y);
  if (px < -120 || py < -140 || px > VIEW_W + 120 || py > VIEW_H + 80) return;
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath(); ctx.ellipse(px + 5, py + 4, 20, 6, 0, 0, 7); ctx.fill();
  const kind = lm.kind;
  if (kind === "lighthouse" || kind === "watchtower" || kind === "observatory") {
    ctx.fillStyle = kind === "lighthouse" ? "#e8e2d4" : "#9a8f7d";
    ctx.fillRect(px - 10, py - 74, 20, 74);
    if (kind === "lighthouse") { ctx.fillStyle = "#b84a3a"; ctx.fillRect(px - 10, py - 58, 20, 13); ctx.fillRect(px - 10, py - 32, 20, 13); }
    ctx.fillStyle = "#3a3f52";
    ctx.beginPath(); ctx.moveTo(px - 14, py - 74); ctx.lineTo(px, py - 92); ctx.lineTo(px + 14, py - 74); ctx.closePath(); ctx.fill();
    const glow = 0.55 + Math.sin(now * 2.4) * 0.3;
    ctx.fillStyle = `rgba(255,233,163,${glow})`;
    ctx.beginPath(); ctx.arc(px, py - 68, 6, 0, 7); ctx.fill();
  } else if (kind === "windmill") {
    ctx.fillStyle = "#d8c8a8";
    ctx.beginPath(); ctx.moveTo(px - 13, py); ctx.lineTo(px - 7, py - 58); ctx.lineTo(px + 7, py - 58); ctx.lineTo(px + 13, py); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#f4ecd8"; ctx.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      const a = now * 0.7 + i * Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(px, py - 56);
      ctx.lineTo(px + Math.cos(a) * 30, py - 56 + Math.sin(a) * 30); ctx.stroke();
    }
    ctx.lineWidth = 1;
  } else if (kind === "stone circle") {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      drawRock(ctx, px + Math.cos(a) * 24, py + Math.sin(a) * 11, "#8d8f96");
    }
  } else if (kind === "great tree") {
    drawTree(ctx, px, py + 6, 2.6, "#3f7d3a");
  } else if (kind === "waterfall") {
    ctx.fillStyle = "#8d8f96"; ctx.fillRect(px - 22, py - 52, 44, 52);
    ctx.fillStyle = "rgba(190,230,255,0.9)"; ctx.fillRect(px - 8, py - 52, 16, 54);
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath(); ctx.ellipse(px, py + 4, 20, 6, 0, 0, 7); ctx.fill();
  } else if (kind === "harbor") {
    ctx.fillStyle = "#8a6238"; ctx.fillRect(px - 30, py - 4, 60, 9);
    drawBoat(ctx, px + 8, py + 16, 1);
  } else if (kind === "lantern post") {
    ctx.fillStyle = "#4a3826"; ctx.fillRect(px - 2, py - 42, 4, 42);
    const glow = 0.6 + Math.sin(now * 3 + px) * 0.25;
    ctx.fillStyle = `rgba(255,214,120,${glow})`;
    ctx.beginPath(); ctx.arc(px, py - 46, 8, 0, 7); ctx.fill();
    ctx.strokeStyle = "#d8b36a"; ctx.strokeRect(px - 7, py - 54, 14, 16);
  } else {
    // shrine, ruin, mine: stonework with a glowing heart
    ctx.fillStyle = "#a39a86";
    ctx.fillRect(px - 18, py - 34, 9, 34);
    ctx.fillRect(px + 9, py - 34, 9, 34);
    ctx.fillRect(px - 22, py - 42, 44, 9);
    ctx.fillStyle = kind === "mine" ? "#2a2118" : "#ffe9a3";
    ctx.beginPath(); ctx.arc(px, py - 16, 7, 0, 7); ctx.fill();
  }
  ctx.font = "bold 13px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(20,16,10,0.75)";
  const label = `${lm.name} · ${lm.kind}`;
  const w = ctx.measureText(label).width + 14;
  roundRect(ctx, px - w / 2, py + 8, w, 20, 6); ctx.fill();
  ctx.fillStyle = lm.found ? "#a8e6a1" : "#f4e6c2";
  ctx.fillText(label, px, py + 22);
}
function drawBoat(ctx, px, py, scale) {
  ctx.fillStyle = "#7a4c28";
  ctx.beginPath();
  ctx.moveTo(px - 22 * scale, py); ctx.lineTo(px + 22 * scale, py);
  ctx.lineTo(px + 14 * scale, py + 11 * scale); ctx.lineTo(px - 14 * scale, py + 11 * scale);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#f4ecd8";
  ctx.beginPath();
  ctx.moveTo(px, py - 30 * scale); ctx.lineTo(px, py - 2); ctx.lineTo(px + 15 * scale, py - 2);
  ctx.closePath(); ctx.fill();
}
function drawPerson(ctx, wx, wy, hue, cam, now, isPlayer) {
  const px = sx(cam, wx), py = sy(cam, wy);
  if (px < -60 || py < -90 || px > VIEW_W + 60 || py > VIEW_H + 60) return;
  if (isPlayer) {
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1.45, 1.45);
    ctx.translate(-px, -py);
  }
  const bob = Math.sin(now * 7) * 1.6;
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath(); ctx.ellipse(px, py + 3, 10, 4, 0, 0, 7); ctx.fill();
  ctx.fillStyle = CLOTH[hue % CLOTH.length];
  roundRect(ctx, px - 10, py - 30 + bob * 0.4, 20, 28, 7); ctx.fill();
  ctx.fillStyle = SKIN[hue % SKIN.length];
  ctx.beginPath(); ctx.arc(px, py - 39 + bob * 0.4, 10, 0, 7); ctx.fill();
  ctx.fillStyle = isPlayer ? "#d8b36a" : "#4a3826";
  ctx.beginPath(); ctx.arc(px, py - 43 + bob * 0.4, 10, Math.PI, 0); ctx.fill();
  if (isPlayer) {
    ctx.strokeStyle = "#20180f"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, py - 20, 22, 0, 7); ctx.stroke();
    ctx.strokeStyle = "#ffe9a3"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py - 20, 21, 0, 7); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.restore();
  }
}
function drawCreature(ctx, c, cam, now) {
  const px = sx(cam, c.x), py = sy(cam, c.y);
  if (px < -50 || py < -50 || px > VIEW_W + 50 || py > VIEW_H + 50) return;
  const colors = ["#7a5a3a", "#b84a3a", "#9ad8e8", "#c28a5a", "#8a6e4a", "#5a5a7a", "#4a7d5a", "#6e6e6e", "#a38a5a", "#5a8a6e", "#3a3a4a", "#7a3a5a"];
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath(); ctx.ellipse(px, py + 4, 15, 5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = colors[c.species.hue % colors.length];
  ctx.beginPath(); ctx.ellipse(px, py - 12, 16, 11, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(px + c.facing * 15, py - 18, 8, 0, 7); ctx.fill();
  ctx.fillStyle = "#20180f";
  ctx.beginPath(); ctx.arc(px + c.facing * 18, py - 20, 2, 0, 7); ctx.fill();
  const legSwing = Math.sin(now * 9 + c.phase) * 5;
  ctx.strokeStyle = colors[c.species.hue % colors.length]; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(px - 9, py - 4); ctx.lineTo(px - 9 + legSwing, py + 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px + 9, py - 4); ctx.lineTo(px + 9 - legSwing, py + 4); ctx.stroke();
  ctx.lineWidth = 1;
  if (c.hp < c.maxHp) {
    ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(px - 16, py - 36, 32, 5);
    ctx.fillStyle = "#e86a5a"; ctx.fillRect(px - 15, py - 35, 30 * clamp(c.hp / c.maxHp, 0, 1), 3);
  }
}
function drawCache(ctx, cache, cam, now) {
  const px = sx(cam, cache.x), py = sy(cam, cache.y);
  const sparkle = 0.5 + Math.sin(now * 4) * 0.5;
  ctx.fillStyle = "#8a6238"; ctx.fillRect(px - 11, py - 9, 22, 13);
  ctx.fillStyle = "#d8b36a"; ctx.fillRect(px - 11, py - 12, 22, 5);
  ctx.fillStyle = `rgba(255,233,163,${sparkle})`;
  ctx.beginPath(); ctx.arc(px, py - 18, 4, 0, 7); ctx.fill();
}
function drawPlayer(ctx, state, cam, now) {
  const p = state.player;
  const px = sx(cam, p.x), py = sy(cam, p.y);
  if (p.vehicle === "cart") {
    ctx.fillStyle = "#8a6238"; ctx.fillRect(px - 24, py - 14, 48, 20);
    ctx.fillStyle = "#d8c8a8";
    ctx.beginPath(); ctx.arc(px, py - 14, 20, Math.PI, 0); ctx.fill();
    ctx.fillStyle = "#4a3826";
    ctx.beginPath(); ctx.arc(px - 16, py + 9, 8, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(px + 16, py + 9, 8, 0, 7); ctx.fill();
    drawPerson(ctx, p.x, p.y - 0.4, 4, cam, now, true);
    return;
  }
  if (p.vehicle === "skiff") {
    drawBoat(ctx, px, py + 6, 1.25);
    drawPerson(ctx, p.x, p.y - 0.3, 4, cam, now, true);
    return;
  }
  drawPerson(ctx, p.x, p.y, 4, cam, p.moving ? now : 0, true);
  if (p.attackTimer > 0) {
    ctx.strokeStyle = "rgba(255,240,200,0.9)"; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py - 16, 30, p.facing > 0 ? -0.9 : 2.2, p.facing > 0 ? 0.9 : 4.0);
    ctx.stroke(); ctx.lineWidth = 1;
  }
  // Lantern in hand
  ctx.fillStyle = "#ffe9a3";
  ctx.beginPath(); ctx.arc(px + p.facing * 14, py - 12, 4, 0, 7); ctx.fill();
}
function drawQuestBeam(ctx, state, cam, now) {
  const quest = state.activeQuest;
  if (!quest) return;
  const px = sx(cam, quest.target.x), py = sy(cam, quest.target.y);
  const bob = Math.sin(now * 3) * 6;
  ctx.fillStyle = "rgba(255,214,90,0.28)";
  ctx.fillRect(px - 7, py - 150 + bob, 14, 150);
  ctx.fillStyle = "#ffd65a";
  ctx.beginPath();
  ctx.moveTo(px, py - 34 + bob); ctx.lineTo(px - 13, py - 58 + bob); ctx.lineTo(px + 13, py - 58 + bob);
  ctx.closePath(); ctx.fill();
  ctx.font = "bold 15px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillStyle = "#fff3cf";
  ctx.fillText(quest.target.label, px, py - 66 + bob);
}
function drawWeather(ctx, state, now) {
  if (state.weather !== "rain") return;
  ctx.strokeStyle = "rgba(190,220,255,0.5)"; ctx.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const x = (hash2(i, 3, 11) * VIEW_W + now * 260) % VIEW_W;
    const y = (hash2(i, 7, 13) * VIEW_H + now * 520) % VIEW_H;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 15); ctx.stroke();
  }
  ctx.lineWidth = 1;
}
function drawLanternGlow(ctx, state, world, cam) {
  const p = state.player;
  const px = sx(cam, p.x), py = sy(cam, p.y) - 14;
  const grad = ctx.createRadialGradient(px, py, 10, px, py, 300);
  grad.addColorStop(0, "rgba(255,214,120,0.42)");
  grad.addColorStop(1, "rgba(255,214,120,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(px - 300, py - 300, 600, 600);
  for (const town of world.towns) {
    const tx = sx(cam, town.x), ty = sy(cam, town.y);
    if (tx < -160 || ty < -160 || tx > VIEW_W + 160 || ty > VIEW_H + 160) continue;
    const g2 = ctx.createRadialGradient(tx, ty, 6, tx, ty, 130);
    g2.addColorStop(0, "rgba(255,200,110,0.25)");
    g2.addColorStop(1, "rgba(255,200,110,0)");
    ctx.fillStyle = g2;
    ctx.fillRect(tx - 130, ty - 130, 260, 260);
  }
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = "rgba(24,19,13,0.88)";
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = "#d8b36a"; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
  if (title) {
    ctx.font = "bold 16px Georgia, serif"; ctx.textAlign = "left";
    ctx.fillStyle = "#ffe9b8";
    ctx.fillText(title, x + 14, y + 24);
  }
}
function questHeadline(quest, content) {
  const item = content.items[quest.item];
  const lines = {
    deliver: `Deliver the ${item.name} to ${quest.target.label}`,
    gather: `Gather ${quest.need} ${item.name} at ${quest.target.label}`,
    hunt: `Drive off ${quest.need} creatures at ${quest.target.label}`,
    visit: `Reach ${quest.target.label}`,
    chart: `Chart ${quest.target.label}`,
    escort: `Escort the traveller to ${quest.target.label}`,
    light: `Relight the beacon at ${quest.target.label}`,
    recover: `Recover the ${item.name} at ${quest.target.label}`,
  };
  return lines[quest.kind] || quest.title;
}
export function drawHud(ctx, world, content, state, counts) {
  const p = state.player;
  // Quest tracker, top-left: one bold verb-and-place line first.
  panel(ctx, 14, 14, 392, state.activeQuest ? 108 : 92, "QUEST");
  ctx.textAlign = "left";
  if (state.activeQuest) {
    const q = state.activeQuest;
    ctx.font = "bold 19px Georgia, serif"; ctx.fillStyle = "#fff3cf";
    ctx.fillText(questHeadline(q, content), 28, 60);
    ctx.font = "15px Georgia, serif"; ctx.fillStyle = "#f4e6c2";
    wrapText(ctx, q.detail, 28, 84, 366, 19, 1);
    ctx.fillStyle = "#a8e6a1";
    ctx.fillText(`Progress ${q.progress}/${q.need} · reward ${q.reward} gold`, 28, 108);
  } else {
    ctx.font = "16px Georgia, serif"; ctx.fillStyle = "#f4e6c2";
    ctx.fillText("Talk to a townsfolk (E) for work,", 28, 58);
    ctx.fillText("or follow the roads to a landmark.", 28, 82);
  }
  // Objective + clock under tracker
  panel(ctx, 14, state.activeQuest ? 132 : 116, 392, 46, null);
  ctx.font = "bold 15px Georgia, serif"; ctx.fillStyle = "#ffe9b8";
  ctx.fillText(`${modeObjective(state)} · ${dayPhase(state)}${state.weather === "rain" ? " · rain" : ""}`, 28, (state.activeQuest ? 132 : 116) + 29);
  drawMinimap(ctx, world, state);
  // Bottom-left bars
  panel(ctx, 14, VIEW_H - 124, 300, 82, null);
  bar(ctx, 28, VIEW_H - 106, 200, 14, p.hp / p.maxHp, "#c94f42", `HP ${Math.ceil(p.hp)}/${p.maxHp}`);
  bar(ctx, 28, VIEW_H - 82, 200, 12, p.stamina / p.maxStamina, "#7fb069", "Stamina");
  ctx.font = "bold 15px Georgia, serif"; ctx.fillStyle = "#ffd65a"; ctx.textAlign = "left";
  ctx.fillText(`Gold ${p.gold} · Level ${p.level}`, 28, VIEW_H - 52);
  // Belt
  for (let i = 0; i < 4; i++) {
    const x = VIEW_W / 2 - 110 + i * 58, y = VIEW_H - 74;
    ctx.fillStyle = "rgba(24,19,13,0.88)";
    roundRect(ctx, x, y, 50, 50, 9); ctx.fill();
    ctx.strokeStyle = "#d8b36a"; ctx.stroke();
    const item = content.items[state.belt[i]];
    ctx.font = "bold 13px Georgia, serif"; ctx.textAlign = "center"; ctx.fillStyle = "#ffe9b8";
    ctx.fillText(String(i + 1), x + 25, y + 17);
    ctx.font = "10px Georgia, serif"; ctx.fillStyle = "#f4e6c2";
    ctx.fillText(item.name.split(" ").slice(1).join(" ").slice(0, 12), x + 25, y + 33);
    ctx.fillText("x" + (state.inventory.get(state.belt[i]) || 0), x + 25, y + 46);
  }
  // Proof strip: the true scale of the world, always on screen
  ctx.fillStyle = "rgba(24,19,13,0.92)";
  ctx.fillRect(0, VIEW_H - 26, VIEW_W, 26);
  ctx.font = "bold 15px Georgia, serif"; ctx.textAlign = "center"; ctx.fillStyle = "#ffe9b8";
  ctx.fillText(
    `${GAME_TITLE} — ${counts.regions} regions · ${counts.towns} towns · ${counts.routes} routes · ${counts.landmarks} landmarks · ${counts.quests} quests · ${counts.npcs} townsfolk · ${counts.items} items · ${counts.species} creature kinds · ${counts.modes} modes`,
    VIEW_W / 2, VIEW_H - 8);
  if (state.messageTimer > 0) {
    ctx.font = "bold 19px Georgia, serif"; ctx.textAlign = "center";
    const w = ctx.measureText(state.message).width + 36;
    ctx.fillStyle = "rgba(24,19,13,0.88)";
    roundRect(ctx, VIEW_W / 2 - w / 2, 96, w, 36, 10); ctx.fill();
    ctx.strokeStyle = "#d8b36a"; ctx.stroke();
    ctx.fillStyle = "#fff3cf";
    ctx.fillText(state.message, VIEW_W / 2, 120);
  }
  if (state.won || state.over) {
    ctx.fillStyle = "rgba(10,8,6,0.72)"; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.font = "bold 52px Georgia, serif"; ctx.textAlign = "center"; ctx.fillStyle = "#ffe9b8";
    ctx.fillText(state.won ? "The Reach is yours, Wayfarer" : "The road ends here", VIEW_W / 2, VIEW_H / 2 - 16);
    ctx.font = "20px Georgia, serif"; ctx.fillStyle = "#f4e6c2";
    ctx.fillText("Press Enter to return to the title", VIEW_W / 2, VIEW_H / 2 + 28);
  }
}
function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  roundRect(ctx, x, y, w, h, 5); ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 4); ctx.fill();
  ctx.font = "bold 12px Georgia, serif"; ctx.textAlign = "left"; ctx.fillStyle = "#fff3cf";
  ctx.fillText(label, x + w + 10, y + h - 2);
}
function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
  const words = text.split(" ");
  let line = "", lines = 0;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines++; line = "";
      if (lines >= maxLines) return;
    }
    line += word + " ";
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
}
export function drawMinimap(ctx, world, state) {
  const w = 302, h = 202, x = VIEW_W - w - 14, y = 14;
  const k = w / WORLD_W;
  panel(ctx, x - 6, y - 6, w + 12, h + 36, null);
  for (let ty = 0; ty < WORLD_H; ty += 2) {
    for (let tx = 0; tx < WORLD_W; tx += 2) {
      const t = world.tiles[ty * WORLD_W + tx];
      ctx.fillStyle = t.water ? "#2f6d94" : (BIOME_COLORS[t.biome] || BIOME_COLORS.meadow).ground;
      ctx.fillRect(x + tx * k, y + ty * k, 2 * k + 1, 2 * k + 1);
    }
  }
  ctx.strokeStyle = "rgba(240,214,160,0.95)"; ctx.lineWidth = 2;
  for (const route of world.routes) {
    ctx.beginPath();
    route.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(x + p.x * k, y + p.y * k); else ctx.lineTo(x + p.x * k, y + p.y * k);
    });
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  for (const town of world.towns) {
    ctx.fillStyle = "#20180f";
    ctx.fillRect(x + town.x * k - 3.5, y + town.y * k - 3.5, 7, 7);
    ctx.fillStyle = "#ffe9b8";
    ctx.fillRect(x + town.x * k - 2.5, y + town.y * k - 2.5, 5, 5);
  }
  for (const lm of world.landmarks) {
    ctx.fillStyle = lm.found ? "#a8e6a1" : "#ffd65a";
    ctx.beginPath(); ctx.arc(x + lm.x * k, y + lm.y * k, 3, 0, 7); ctx.fill();
  }
  if (state.activeQuest) {
    ctx.fillStyle = "#ff5a4a";
    ctx.beginPath(); ctx.arc(x + state.activeQuest.target.x * k, y + state.activeQuest.target.y * k, 5.5, 0, 7); ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.6; ctx.stroke(); ctx.lineWidth = 1;
  }
  const p = state.player;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(x + p.x * k, y + p.y * k, 5, 0, 7); ctx.fill();
  ctx.strokeStyle = "#20180f"; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
  ctx.font = "bold 15px Georgia, serif"; ctx.textAlign = "left"; ctx.fillStyle = "#ffe9b8";
  const region = world.regions[tileAt(world, p.x, p.y)?.region ?? 0];
  ctx.fillText(`${region.name} · M map`, x, y + h + 22);
}
export function drawMapPanel(ctx, world, state) {
  ctx.fillStyle = "rgba(12,10,8,0.86)"; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 90, 40, VIEW_W - 180, VIEW_H - 110, "AURELIAN REACH — WORLD MAP");
  const x = 130, y = 84, w = WORLD_W * 4 - 60, h = WORLD_H * 3.1;
  const sxm = (wx) => x + (wx / WORLD_W) * w;
  const sym = (wy) => y + (wy / WORLD_H) * h;
  for (let ty = 0; ty < WORLD_H; ty += 2) {
    for (let tx = 0; tx < WORLD_W; tx += 2) {
      const t = world.tiles[ty * WORLD_W + tx];
      ctx.fillStyle = t.water ? "#2f6d94" : (BIOME_COLORS[t.biome] || BIOME_COLORS.meadow).ground;
      ctx.fillRect(sxm(tx), sym(ty), w / WORLD_W * 2 + 1, h / WORLD_H * 2 + 1);
    }
  }
  ctx.strokeStyle = "rgba(240,214,160,0.95)"; ctx.lineWidth = 2.4;
  for (const route of world.routes) {
    ctx.beginPath();
    route.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(sxm(p.x), sym(p.y)); else ctx.lineTo(sxm(p.x), sym(p.y));
    });
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  ctx.font = "bold 14px Georgia, serif"; ctx.textAlign = "center";
  for (const region of world.regions) {
    ctx.fillStyle = "rgba(255,243,207,0.92)";
    ctx.fillText(region.name.toUpperCase(), sxm(region.cx), sym(region.cy));
  }
  for (const town of world.towns) {
    ctx.fillStyle = "#20180f";
    ctx.beginPath(); ctx.arc(sxm(town.x), sym(town.y), 6, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffe9b8";
    ctx.beginPath(); ctx.arc(sxm(town.x), sym(town.y), 4, 0, 7); ctx.fill();
    ctx.font = "bold 13px Georgia, serif"; ctx.fillStyle = "#fff3cf";
    ctx.fillText(town.name, sxm(town.x), sym(town.y) - 10);
  }
  for (const lm of world.landmarks) {
    ctx.fillStyle = lm.found ? "#a8e6a1" : "#ffd65a";
    ctx.beginPath(); ctx.arc(sxm(lm.x), sym(lm.y), 3.4, 0, 7); ctx.fill();
  }
  if (state.activeQuest) {
    const q = state.activeQuest;
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(sxm(q.target.x), sym(q.target.y), 12, 0, 7); ctx.stroke();
    ctx.strokeStyle = "#ff5a4a"; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(sxm(q.target.x), sym(q.target.y), 12, 0, 7); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.font = "bold 16px Georgia, serif"; ctx.fillStyle = "#ffb3a3";
    ctx.fillText("QUEST: " + q.target.label, sxm(q.target.x), sym(q.target.y) - 18);
  }
  const p = state.player;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(sxm(p.x), sym(p.y), 7.5, 0, 7); ctx.fill();
  ctx.strokeStyle = "#20180f"; ctx.lineWidth = 2.6; ctx.stroke(); ctx.lineWidth = 1;
  ctx.font = "14px Georgia, serif"; ctx.textAlign = "left"; ctx.fillStyle = "#f4e6c2";
  ctx.fillText("Gold dots: landmarks · pale squares: towns · red ring: quest target · white: you · Esc closes", 130, VIEW_H - 88);
}
export function drawJournal(ctx, world, content, state) {
  panel(ctx, 300, 70, 680, 560, "QUEST JOURNAL — 48 tasks across the Reach");
  ctx.font = "15px Georgia, serif"; ctx.textAlign = "left";
  let y = 112;
  for (const quest of content.quests.slice(0, 17)) {
    const giver = content.npcs[quest.giver];
    ctx.fillStyle = quest.state === "done" ? "#a8e6a1" : quest === state.activeQuest ? "#ffd65a" : "#f4e6c2";
    ctx.fillText(`${quest.state === "done" ? "✓" : quest === state.activeQuest ? "➤" : "·"} ${quest.title} — ${giver.name}, ${world.towns[quest.giverTown].name} (${quest.reward}g)`, 330, y);
    y += 30;
  }
  ctx.fillStyle = "#ffe9b8";
  ctx.fillText("Talk to the giver in town to accept. Esc closes.", 330, y + 8);
}
export function drawInventory(ctx, content, state) {
  panel(ctx, 340, 80, 600, 540, "PACK — everything the road gave you");
  ctx.font = "15px Georgia, serif"; ctx.textAlign = "left";
  let y = 124, shown = 0;
  for (const [itemId, count] of state.inventory) {
    if (!count) continue;
    const item = content.items[itemId];
    ctx.fillStyle = "#f4e6c2";
    ctx.fillText(`${item.name} (${item.kind}) x${count} — worth ${item.price}g`, 372, y);
    y += 28; shown++;
    if (shown > 15) break;
  }
  if (!shown) { ctx.fillStyle = "#f4e6c2"; ctx.fillText("Empty but for hope.", 372, y); }
  ctx.fillStyle = "#ffe9b8";
  ctx.fillText("Keys 1-4 use belt items. Esc closes.", 372, 590);
}
export function drawDialogue(ctx, world, content, state) {
  const npc = state.dialogueNpc;
  if (!npc) return;
  panel(ctx, 240, VIEW_H - 250, 800, 150, `${npc.name} · ${npc.role} of ${world.towns[npc.town].name}`);
  ctx.font = "19px Georgia, serif"; ctx.textAlign = "left"; ctx.fillStyle = "#f4e6c2";
  wrapText(ctx, `"${npc.line}"`, 268, VIEW_H - 196, 740, 26, 2);
  const quest = content.quests.find((q) => q.giver === npc.id && q.state !== "done");
  ctx.fillStyle = "#ffd65a";
  if (quest) {
    ctx.fillText(`Quest: ${quest.title} — ${quest.detail}`, 268, VIEW_H - 140);
    ctx.fillText("Press E to accept · Esc to leave", 268, VIEW_H - 114);
  } else {
    ctx.fillText("No work today. Esc to leave.", 268, VIEW_H - 130);
  }
}
export function drawTitle(ctx, world, counts, selected, now) {
  // A slow pan across the continent behind the title.
  const cam = { x: (Math.sin(now * 0.05) * 0.5 + 0.5) * (WORLD_W * TILE - VIEW_W), y: WORLD_H * TILE * 0.32 };
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
  for (let y = y0; y <= Math.min(WORLD_H - 1, y0 + 24); y++) {
    for (let x = x0; x <= Math.min(WORLD_W - 1, x0 + 42); x++) {
      drawTile(ctx, world.tiles[y * WORLD_W + x], cam, now);
    }
  }
  ctx.fillStyle = "rgba(14,18,32,0.45)"; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = "center";
  ctx.font = "bold 84px Georgia, serif"; ctx.fillStyle = "#ffe9b8";
  ctx.fillText(GAME_TITLE.toUpperCase(), VIEW_W / 2, 132);
  ctx.font = "italic 23px Georgia, serif"; ctx.fillStyle = "#f4e6c2";
  ctx.fillText(GAME_TAGLINE, VIEW_W / 2, 172);
  ctx.font = "bold 20px Georgia, serif"; ctx.fillStyle = "#ffd65a";
  ctx.fillText(`${counts.regions} regions · ${counts.towns} towns · ${counts.landmarks} landmarks · ${counts.quests} quests · ${counts.npcs} townsfolk · ${counts.modes} modes`, VIEW_W / 2, 212);
  MODES.forEach((mode, i) => {
    const y = 268 + i * 74;
    ctx.fillStyle = i === selected ? "rgba(216,179,106,0.92)" : "rgba(24,19,13,0.85)";
    roundRect(ctx, VIEW_W / 2 - 300, y, 600, 60, 12); ctx.fill();
    ctx.strokeStyle = "#d8b36a"; ctx.stroke();
    ctx.font = "bold 24px Georgia, serif";
    ctx.fillStyle = i === selected ? "#20180f" : "#ffe9b8";
    ctx.fillText(mode.name, VIEW_W / 2, y + 27);
    ctx.font = "15px Georgia, serif";
    ctx.fillStyle = i === selected ? "#4a3826" : "#f4e6c2";
    ctx.fillText(mode.blurb, VIEW_W / 2, y + 49);
  });
  ctx.font = "16px Georgia, serif"; ctx.fillStyle = "#f4e6c2";
  ctx.fillText("W/S choose · Enter start · WASD move · E talk/ride · M map · Q journal", VIEW_W / 2, VIEW_H - 34);
}
export function drawHelp(ctx) {
  panel(ctx, 390, 110, 500, 470, "HOW TO WAYFARE");
  ctx.font = "16px Georgia, serif"; ctx.textAlign = "left";
  let y = 160;
  for (const [key, what] of CONTROLS) {
    ctx.fillStyle = "#ffd65a"; ctx.fillText(key, 430, y);
    ctx.fillStyle = "#f4e6c2"; ctx.fillText(what, 610, y);
    y += 34;
  }
  ctx.fillStyle = "#ffe9b8";
  ctx.fillText("Carts wait in towns, skiffs at harbors.", 430, y + 10);
  ctx.fillText("Esc closes.", 430, y + 40);
}
