[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/cervus-snoopy/emberfall-9x2m/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/cervus-snoopy/emberfall-9x2m/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# EMBERFALL — Survive the Long Dark

A survival game for the make.fun `best-survival-game-20261130-2200` bounty.
One resource rules everything: **ember is light, life, and currency at once**.
Your lantern's glow is your health, your money, and your only defense against
the dark — every axe swing, sprint, and campfire burns it.

## The loop

- **Gather** — wood, stone, ember shards, and berries from a seeded,
  deterministic ash-island (2400×1800: 64 trees, 42 rocks, 26 ember crystals,
  34 berry bushes).
- **Craft** — campfire (safe zone that repels wraiths and refills your
  lantern), fence, ember spear. Campfires cost ember, so every build is a
  trade against your own light.
- **Survive the night** — a 120-second day/night cycle (75s day / 45s night).
  At night the wraiths hunt your lantern's light. Hunger drains health;
  darkness without light drains health. Dawn regrows the nodes.

Score = days × 100 + wraiths banished × 25 + resources gathered. Lose all
health and the dark takes you — then restart and try again.

## Controls

WASD move · mouse aim · click / Space swing axe · 1/2/3 craft · Q eat berry ·
E stoke lantern · C craft menu · M mute · Enter start · R restart.

## Tech

Pure Canvas 2D, no engine, no external references. Light, darkness, and
particles are native canvas (radial gradients, destination-out, lighter
blending). All sound is synthesized WebAudio. Deterministic seed 20261130 —
the same world every run.

`main.ts` hands the game in with the kit's `vendor/makefun-game.ts` (copied
byte-identical). Verified with a real headless-Chrome playtest: title → move →
gather → craft → night with wraiths, 0 console errors, 0 failed requests.
