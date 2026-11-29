// EMBERFALL — player.js
// One job: the keeper — movement, the lantern, hunger and health, the axe
// swing that gathers and fights, and eating. Crafting lives in crafting.js;
// the player only carries the inventory and the meters.

import {
  PLAYER_SPEED,
  PLAYER_SPRINT,
  PLAYER_RADIUS,
  SWING_RANGE,
  SWING_ARC,
  SWING_TIME,
  AXE_DAMAGE,
  SPEAR_DAMAGE,
  SPEAR_RANGE,
  HUNGER_DRAIN,
  HUNGER_LOW,
  HEALTH_DRAIN_HUNGRY,
  HEALTH_DRAIN_DARK,
  HEALTH_REGEN,
  EMBER_DRAIN,
  EMBER_SWING,
  EMBER_SPRINT,
  EMBER_SHARD,
  BERRY_FOOD,
  EMBER_CAMPFIRE_REFILL,
  CAMPFIRE_LIGHT_RADIUS,
  NODE_YIELD,
} from './config.js';
import { clamp, dist2, angleTo, angleDiff } from './util.js';
import { nearestNode, clampToWorld } from './world.js';

export function createPlayer(x, y) {
  return {
    x,
    y,
    r: PLAYER_RADIUS,
    vx: 0,
    vy: 0,
    aim: -Math.PI / 2, // facing up at spawn
    moving: false,
    sprinting: false,
    health: 100,
    hunger: 100,
    ember: 100,
    // Axe swing state: 0 = idle, otherwise seconds left in the swing.
    swing: 0,
    swingHitDone: false,
    // Inventory: the small pack the HUD shows.
    inv: { wood: 0, stone: 0, ember: 2, berry: 2 },
    gathered: 0, // total resource units gathered, for the score
    hasSpear: false,
    hurtFlash: 0, // seconds of red vignette after a hit
    stepPhase: 0, // walk-cycle phase for the bob animation
  };
}

// One frame of the keeper. Returns an event list the main loop turns into
// sounds and floating text: [{ type: 'chop'|'pickup'|'hurt'|'eat'|'gather', ... }].
export function updatePlayer(G, dt) {
  const p = G.player;
  const input = G.input;
  const events = [];

  // --- aim: the mouse sets the facing, so the axe goes where you point.
  const worldMouse = G.camera.toWorld(input.mouseX, input.mouseY);
  if (Math.hypot(worldMouse.x - p.x, worldMouse.y - p.y) > 8) {
    p.aim = angleTo(p.x, p.y, worldMouse.x, worldMouse.y);
  }

  // --- move: WASD/arrows, Shift to sprint (sprinting burns ember).
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const mag = Math.hypot(mx, my);
  p.moving = mag > 0;
  if (mag > 0) {
    mx /= mag;
    my /= mag;
  }
  const wantSprint = input.sprint && p.ember > 0 && mag > 0;
  p.sprinting = wantSprint;
  const speed = wantSprint ? PLAYER_SPRINT : PLAYER_SPEED;
  p.x += mx * speed * dt;
  p.y += my * speed * dt;
  const clamped = clampToWorld(p.x, p.y, p.r);
  p.x = clamped.x;
  p.y = clamped.y;
  if (p.moving) p.stepPhase += dt * (wantSprint ? 13 : 9);

  // Fences are solid: push the player out of their circles.
  for (const f of G.world.fences) {
    const d2 = dist2(p.x, p.y, f.x, f.y);
    const min = p.r + 24;
    if (d2 < min * min && d2 > 0.01) {
      const d = Math.sqrt(d2);
      p.x = f.x + ((p.x - f.x) / d) * min;
      p.y = f.y + ((p.y - f.y) / d) * min;
    }
  }

  // --- meters: hunger always falls; ember always burns; light and food heal.
  p.hunger = clamp(p.hunger - HUNGER_DRAIN * dt, 0, 100);
  p.ember = clamp(p.ember - EMBER_DRAIN * dt, 0, 100);
  if (p.sprinting) p.ember = clamp(p.ember - EMBER_SPRINT * dt, 0, 100);

  const nearFire = nearestCampfire(G.world, p.x, p.y, CAMPFIRE_LIGHT_RADIUS + 40);
  if (nearFire) p.ember = clamp(p.ember + EMBER_CAMPFIRE_REFILL * dt, 0, 100);

  const lit = isLit(G, p.x, p.y);
  if (p.hunger <= 0) p.health -= HEALTH_DRAIN_HUNGRY * dt;
  if (!lit && G.night) p.health -= HEALTH_DRAIN_DARK * dt;
  if (p.hunger > HUNGER_LOW && lit) p.health = clamp(p.health + HEALTH_REGEN * dt, 0, 100);
  p.health = clamp(p.health, 0, 100);
  if (p.hurtFlash > 0) p.hurtFlash -= dt;

  // --- swing: Space or click starts it; the hit lands mid-swing.
  if (input.swing && p.swing <= 0) {
    p.swing = SWING_TIME;
    p.swingHitDone = false;
    p.ember = clamp(p.ember - EMBER_SWING, 0, 100);
  }
  if (p.swing > 0) {
    p.swing -= dt;
    if (!p.swingHitDone && p.swing <= SWING_TIME * 0.45) {
      p.swingHitDone = true;
      events.push(...resolveSwing(G));
    }
  }

  // --- eat a berry with Q.
  if (input.pressed.has('KeyQ') && p.inv.berry > 0 && p.hunger < 100) {
    p.inv.berry--;
    p.hunger = clamp(p.hunger + BERRY_FOOD, 0, 100);
    events.push({ type: 'eat' });
  }

  // --- stoke the lantern with E: one ember shard from the pack becomes light.
  // Shards are also spear material, so every stoke is a small choice.
  if (input.pressed.has('KeyE') && p.inv.ember > 0 && p.ember < 100) {
    p.inv.ember--;
    p.ember = clamp(p.ember + EMBER_SHARD, 0, 100);
    events.push({ type: 'stoke', x: p.x, y: p.y - 24 });
  }

  return events;
}

// Is this point inside any light? The lantern always lights its keeper; a
// campfire lights its circle; ember crystals glow faintly on their own.
export function isLit(G, x, y) {
  const p = G.player;
  const lanternR = 90 + p.ember * 1.2;
  if (dist2(x, y, p.x, p.y) < lanternR * lanternR) return true;
  for (const f of G.world.campfires) {
    if (dist2(x, y, f.x, f.y) < CAMPFIRE_LIGHT_RADIUS * CAMPFIRE_LIGHT_RADIUS) return true;
  }
  return false;
}

export function nearestCampfire(world, x, y, range) {
  let best = null;
  let bestD = range * range;
  for (const f of world.campfires) {
    const d = dist2(x, y, f.x, f.y);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

// The swing resolves once, mid-swing: first a wraith in the arc, else the
// nearest node in the arc. A hit on a node chips it; on the last hit it breaks
// and yields its resource. A hit on a wraith hurts it.
function resolveSwing(G) {
  const p = G.player;
  const events = [];
  const range = p.hasSpear ? SPEAR_RANGE : SWING_RANGE;
  const damage = p.hasSpear ? SPEAR_DAMAGE : AXE_DAMAGE;

  // Wraiths first: they are the danger, and the swing should answer them.
  let targetW = null;
  let bestD = range * range;
  for (const w of G.wraiths) {
    const d = dist2(p.x, p.y, w.x, w.y);
    if (d > bestD) continue;
    if (Math.abs(angleDiff(angleTo(p.x, p.y, w.x, w.y), p.aim)) > SWING_ARC / 2) continue;
    bestD = d;
    targetW = w;
  }
  if (targetW) {
    targetW.hp -= damage;
    targetW.flash = 0.15;
    targetW.x += Math.cos(p.aim) * 26;
    targetW.y += Math.sin(p.aim) * 26;
    events.push({ type: 'hitWraith', x: targetW.x, y: targetW.y });
    return events;
  }

  // Then the world: trees, rocks, crystals, bushes.
  const node = nearestNode(G.world, p.x + Math.cos(p.aim) * range * 0.6, p.y + Math.sin(p.aim) * range * 0.6, range);
  if (!node) {
    events.push({ type: 'swingMiss' });
    return events;
  }
  if (Math.abs(angleDiff(angleTo(p.x, p.y, node.x, node.y), p.aim)) > SWING_ARC / 2 + 0.35) {
    events.push({ type: 'swingMiss' });
    return events;
  }
  node.hits--;
  node.shake = 0.18;
  events.push({ type: 'chop', x: node.x, y: node.y, kind: node.kind });
  if (node.hits <= 0) {
    const idx = G.world.nodes.indexOf(node);
    if (idx >= 0) G.world.nodes.splice(idx, 1);
    // The node's kind is not the resource's name: a rock yields stone.
    const yieldKind = { tree: 'wood', rock: 'stone', crystal: 'ember', bush: 'berry' }[node.kind];
    const amount = NODE_YIELD[node.kind];
    p.inv[yieldKind] = (p.inv[yieldKind] || 0) + amount;
    p.gathered += amount;
    events.push({ type: 'gather', kind: yieldKind, amount, x: node.x, y: node.y });
  }
  return events;
}

// The player takes a hit: health falls, the screen flashes, the knockback
// shoves them away from the threat.
export function hurtPlayer(G, fromX, fromY, amount) {
  const p = G.player;
  p.health = clamp(p.health - amount, 0, 100);
  p.hurtFlash = 0.35;
  const d = Math.hypot(p.x - fromX, p.y - fromY) || 1;
  p.x += ((p.x - fromX) / d) * 22;
  p.y += ((p.y - fromY) / d) * 22;
  const clamped = clampToWorld(p.x, p.y, p.r);
  p.x = clamped.x;
  p.y = clamped.y;
}
