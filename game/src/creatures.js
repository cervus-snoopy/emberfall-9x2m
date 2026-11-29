// EMBERFALL — creatures.js
// One job: the night threat. Wraiths spawn at the island's edge after dark,
// hunt the lantern light, and fear campfire light. By day they burn away.
// A wraith is one thing the player can tell apart at a glance: a ragged
// shadow with two burning eyes.

import {
  WRAITH_BASE_SPEED,
  WRAITH_SPEED_PER_DAY,
  WRAITH_HP,
  WRAITH_HIT,
  WRAITH_ATTACK_TIME,
  WRAITH_MAX,
  WRAITH_SPAWN_INTERVAL,
  CAMPFIRE_REPEL_RADIUS,
  WORLD_W,
  WORLD_H,
} from './config.js';
import { clamp, dist2, angleTo } from './util.js';
import { hurtPlayer, nearestCampfire } from './player.js';

export function createWraith(x, y, day) {
  return {
    x,
    y,
    r: 20,
    hp: WRAITH_HP,
    speed: WRAITH_BASE_SPEED + WRAITH_SPEED_PER_DAY * (day - 1),
    attackCd: 0,
    flash: 0, // white flash after being hit
    phase: Math.random() * Math.PI * 2, // drift phase for the hover bob
    wobble: Math.random() * Math.PI * 2, // per-wraith sway so they don't march in step
  };
}

// One frame of the wraith pack. Returns events for sounds and floating text.
export function updateWraiths(G, dt) {
  const events = [];
  const p = G.player;
  const world = G.world;

  // Spawn: only at night, only up to the night's cap, one every few seconds,
  // always at the island's edge so the camera shows them coming.
  if (G.night) {
    G.spawnTimer -= dt;
    const cap = Math.min(3 + G.day, WRAITH_MAX);
    if (G.spawnTimer <= 0 && G.wraiths.length < cap) {
      G.spawnTimer = WRAITH_SPAWN_INTERVAL;
      const edge = Math.floor(Math.random() * 4);
      let x;
      let y;
      if (edge === 0) {
        x = 60 + Math.random() * (WORLD_W - 120);
        y = 60;
      } else if (edge === 1) {
        x = 60 + Math.random() * (WORLD_W - 120);
        y = WORLD_H - 60;
      } else if (edge === 2) {
        x = 60;
        y = 60 + Math.random() * (WORLD_H - 120);
      } else {
        x = WORLD_W - 60;
        y = 60 + Math.random() * (WORLD_H - 120);
      }
      G.wraiths.push(createWraith(x, y, G.day));
      events.push({ type: 'wraithSpawn' });
    }
  }

  // Move and fight.
  for (let i = G.wraiths.length - 1; i >= 0; i--) {
    const w = G.wraiths[i];
    w.phase += dt * 2.2;
    if (w.flash > 0) w.flash -= dt;
    if (w.attackCd > 0) w.attackCd -= dt;

    // Dawn burns them: at first light they dissolve into smoke.
    if (!G.night) {
      events.push({ type: 'wraithBurn', x: w.x, y: w.y });
      G.wraiths.splice(i, 1);
      continue;
    }

    // Dead by the axe: banished, sometimes leaving an ember shard behind.
    if (w.hp <= 0) {
      G.banished++;
      events.push({ type: 'wraithDie', x: w.x, y: w.y });
      if (Math.random() < 0.5) {
        p.inv.ember = (p.inv.ember || 0) + 1;
        events.push({ type: 'gather', kind: 'ember', amount: 1, x: w.x, y: w.y });
      }
      G.wraiths.splice(i, 1);
      continue;
    }

    // Campfire light repels: a wraith inside the repel circle backs away.
    const fire = nearestCampfire(world, w.x, w.y, CAMPFIRE_REPEL_RADIUS);
    let tx = p.x;
    let ty = p.y;
    if (fire) {
      const d = Math.hypot(w.x - fire.x, w.y - fire.y) || 1;
      tx = fire.x + ((w.x - fire.x) / d) * (CAMPFIRE_REPEL_RADIUS + 60);
      ty = fire.y + ((w.y - fire.y) / d) * (CAMPFIRE_REPEL_RADIUS + 60);
    }

    // A fence in the way: chew it instead of walking through it.
    let blocked = false;
    for (const f of world.fences) {
      if (dist2(w.x, w.y, f.x, f.y) < (w.r + 24) * (w.r + 24)) {
        blocked = true;
        f.hp -= 14 * dt;
        if (f.hp <= 0) {
          const idx = world.fences.indexOf(f);
          if (idx >= 0) world.fences.splice(idx, 1);
          events.push({ type: 'fenceBreak', x: f.x, y: f.y });
        }
        break;
      }
    }

    if (!blocked) {
      const a = angleTo(w.x, w.y, tx, ty);
      // A slow sideways sway so the pack doesn't walk in a straight line.
      const sway = Math.sin(w.phase + w.wobble) * 0.35;
      w.x += (Math.cos(a + sway) * w.speed * dt);
      w.y += (Math.sin(a + sway) * w.speed * dt);
    }

    // In reach of the keeper: strike, then wait out the attack cooldown.
    if (dist2(w.x, w.y, p.x, p.y) < (w.r + p.r + 6) * (w.r + p.r + 6) && w.attackCd <= 0) {
      w.attackCd = WRAITH_ATTACK_TIME;
      hurtPlayer(G, w.x, w.y, WRAITH_HIT);
      events.push({ type: 'hurt', x: p.x, y: p.y });
    }
  }

  return events;
}
