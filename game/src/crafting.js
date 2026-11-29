// EMBERFALL — crafting.js
// One job: turn gathered resources into things that keep you alive. Three
// recipes, each a choice: a campfire is a safe zone that also refills your
// lantern, a fence is a wall the wraiths must chew through, a spear is the
// axe made twice as deadly. Crafting happens where you stand, facing where
// you aim, so placement is part of the decision.

import { RECIPES, EMBER_CRAFT } from './config.js';
import { clamp } from './util.js';

export const CRAFT_SLOTS = [
  { key: 'Digit1', id: 'campfire' },
  { key: 'Digit2', id: 'fence' },
  { key: 'Digit3', id: 'spear' },
];

// Can the player afford this recipe right now? Returns a reason string when
// not, so the HUD can say why the craft failed instead of staying silent.
export function canCraft(player, id) {
  const recipe = RECIPES[id];
  if (!recipe) return 'no such recipe';
  if (id === 'spear' && player.hasSpear) return 'already forged';
  for (const [res, amount] of Object.entries(recipe.cost)) {
    if ((player.inv[res] || 0) < amount) return `need ${amount} ${res}`;
  }
  if (id === 'campfire' && player.ember < EMBER_CRAFT) return 'need ember light';
  return null;
}

// Spend the cost and place the build. Returns an event for the main loop, or
// null when the craft was refused.
export function craft(G, id) {
  const p = G.player;
  const blocked = canCraft(p, id);
  if (blocked) return { type: 'craftFail', reason: blocked };

  const recipe = RECIPES[id];
  for (const [res, amount] of Object.entries(recipe.cost)) {
    p.inv[res] -= amount;
  }

  if (id === 'campfire') {
    p.ember = clamp(p.ember - EMBER_CRAFT, 0, 100);
    // A fire kindles a step ahead of you, where you are facing.
    const fx = p.x + Math.cos(p.aim) * 64;
    const fy = p.y + Math.sin(p.aim) * 64;
    G.world.campfires.push({ x: clamp(fx, 60, 2340), y: clamp(fy, 60, 1740), fuel: 1 });
    return { type: 'craft', id, x: fx, y: fy };
  }

  if (id === 'fence') {
    const fx = p.x + Math.cos(p.aim) * 52;
    const fy = p.y + Math.sin(p.aim) * 52;
    G.world.fences.push({ x: clamp(fx, 60, 2340), y: clamp(fy, 60, 1740), hp: 40 });
    return { type: 'craft', id, x: fx, y: fy };
  }

  // Spear: no placement, the axe itself is reforged.
  p.hasSpear = true;
  return { type: 'craft', id, x: p.x, y: p.y - 30 };
}

// Read the 1/2/3 keys and the C menu toggle for this frame.
export function updateCrafting(G) {
  const events = [];
  const input = G.input;

  if (input.pressed.has('KeyC')) {
    G.showCraft = !G.showCraft;
    events.push({ type: 'click' });
  }
  for (const slot of CRAFT_SLOTS) {
    if (input.pressed.has(slot.key)) {
      const ev = craft(G, slot.id);
      if (ev) events.push(ev);
    }
  }
  return events;
}
