// EMBERFALL — world.js
// One job: grow the island. A seeded generator scatters trees, rocks, ember
// crystals and berry bushes, and the world keeps the campfires and fences the
// player builds. Nodes regrow at dawn so a long run never runs dry.

import { WORLD_W, WORLD_H, WORLD_SEED, NODE_HITS } from './config.js';
import { mulberry32, clamp } from './util.js';

const NODE_RADIUS = { tree: 22, rock: 20, crystal: 16, bush: 18 };

export function createWorld(seed = WORLD_SEED) {
  const rng = mulberry32(seed);
  const nodes = [];
  const margin = 90;

  function scatter(kind, count, minGap) {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 40) {
      tries++;
      const x = margin + rng() * (WORLD_W - margin * 2);
      const y = margin + rng() * (WORLD_H - margin * 2);
      // Keep the spawn clearing in the middle of the island empty.
      if (Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < 180) continue;
      let ok = true;
      for (const n of nodes) {
        const gap = minGap + NODE_RADIUS[kind] + NODE_RADIUS[n.kind];
        if (Math.hypot(x - n.x, y - n.y) < gap) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      nodes.push({
        kind,
        x,
        y,
        r: NODE_RADIUS[kind],
        hits: NODE_HITS[kind],
        maxHits: NODE_HITS[kind],
        wobble: rng() * Math.PI * 2, // per-node phase for the sway animation
        tint: 0.85 + rng() * 0.3, // per-node brightness so no two trees match
      });
      placed++;
    }
  }

  scatter('tree', 64, 26);
  scatter('rock', 42, 26);
  scatter('crystal', 26, 30);
  scatter('bush', 34, 26);

  return {
    seed,
    nodes,
    campfires: [], // { x, y, fuel } — fuel never runs out; a fire is a home.
    fences: [], // { x, y, hp } — wraiths chew through them.
    ash: [], // drifting ash motes, spawned by the renderer, kept here
    day: 1,
    time: 0, // seconds into the current day (0..DAY_TOTAL)
    spawnX: WORLD_W / 2,
    spawnY: WORLD_H / 2,
  };
}

// Is it night right now? Night starts when the day length runs out.
export function isNight(world, dayLen, dayTotal) {
  return world.time >= dayLen && world.time < dayTotal;
}

// Daylight factor 1 at noon, 0 in deep night. Used by the renderer to grade
// the darkness overlay and by the game to decide when wraiths burn away.
export function daylight(world, dayLen, nightLen) {
  const total = dayLen + nightLen;
  const t = world.time;
  if (t < dayLen) {
    // Day: full light until the last 8 seconds, then dusk falls fast.
    return t < dayLen - 8 ? 1 : 1 - (t - (dayLen - 8)) / 8;
  }
  // Night: dark until the last 6 seconds, then dawn breaks fast.
  const nt = t - dayLen;
  return nt > nightLen - 6 ? (nt - (nightLen - 6)) / 6 : 0;
}

// At dawn the island regrows a few of each node, so gathering never dead-ends.
export function regrowAtDawn(world, rng) {
  const counts = { tree: 0, rock: 0, crystal: 0, bush: 0 };
  for (const n of world.nodes) counts[n.kind]++;
  const targets = { tree: 64, rock: 42, crystal: 26, bush: 34 };
  const rand = rng || mulberry32(world.seed + world.day * 7919);
  for (const kind of Object.keys(targets)) {
    let missing = targets[kind] - counts[kind];
    let tries = 0;
    while (missing > 0 && tries < 200) {
      tries++;
      const x = 90 + rand() * (WORLD_W - 180);
      const y = 90 + rand() * (WORLD_H - 180);
      if (Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < 180) continue;
      let ok = true;
      for (const n of world.nodes) {
        if (Math.hypot(x - n.x, y - n.y) < 60) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      world.nodes.push({
        kind,
        x,
        y,
        r: NODE_RADIUS[kind],
        hits: NODE_HITS[kind],
        maxHits: NODE_HITS[kind],
        wobble: rand() * Math.PI * 2,
        tint: 0.85 + rand() * 0.3,
      });
      missing--;
    }
  }
}

// The nearest node of any kind inside `range` of a point, for the swing.
export function nearestNode(world, x, y, range) {
  let best = null;
  let bestD = range * range;
  for (const n of world.nodes) {
    const dx = n.x - x;
    const dy = n.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

// Clamp a position inside the island with a soft beach margin.
export function clampToWorld(x, y, r) {
  return {
    x: clamp(x, r + 24, WORLD_W - r - 24),
    y: clamp(y, r + 24, WORLD_H - r - 24),
  };
}
