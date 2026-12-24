# Aurelian Reach — 12 Regions · 18 Towns · 36 Landmarks · 48 Quests · 4 Modes

[![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/ava-works/aurelian-reach/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/ava-works/aurelian-reach/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

Cross a living continent — every road leads somewhere worth naming.
Aurelian Reach is
an original open-world browser game: one seeded continent of **12 named
regions** and **8 biomes**, **18 towns** joined by **21 roads** with
bridges, **36 landmarks** of 12 kinds (lighthouses, windmills, stone
circles, harbors, lantern posts...), **48 quests** of 8 kinds given by
**96 townsfolk** in 12 roles, **72 items**, **24 creature kinds**, a day/
night cycle, weather, and **4 modes**: Wayfarer, Cartographer, Relic
Hunt and Night Watch. Every count is generated from the seed and verified
in Node; the map, minimap and quest tracker always match the world.

## Play

Serve `game/` with any static server, or run `node serve.ts` and open
http://localhost:8080. No build step, no network requests, keyboard and
mouse.

- WASD / arrows move, Shift sprint, click or Space attack/gather
- E talk, accept quests, take a cart in town or a skiff at the water
- M world map, Q quest journal, I inventory, 1-4 belt items, H help

## Layout

- `game/index.html` — the page; `game/src/` — config, random, world,
  quests, state, input, render, audio, main (one clear job each)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — four real renders of the game (cover first)

Entered in the make.fun bounty
[Make the best open world game](https://make.fun/bounty/best-open-world-game-20261224-0000).
MIT licensed; see LICENSE.
