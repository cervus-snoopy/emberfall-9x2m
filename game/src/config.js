// EMBERFALL — config.js
// One job: every tunable number for the game, in one place. Nothing here
// reads the network or the DOM; main.js imports the constants it needs.

// Canvas (the game is fixed 1280x720, scaled by CSS to fit the window).
export const VIEW_W = 1280;
export const VIEW_H = 720;

// World: one ash island, bigger than the screen so the camera has somewhere to go.
export const WORLD_W = 2400;
export const WORLD_H = 1800;

// Day / night rhythm: a full day is 120 seconds. Day is for gathering, night is
// when the wraiths come. The rhythm is the game's clock and its danger dial.
export const DAY_LEN = 75; // seconds of daylight
export const NIGHT_LEN = 45; // seconds of night
export const DAY_TOTAL = DAY_LEN + NIGHT_LEN;

// Player.
export const PLAYER_SPEED = 175; // px per second
export const PLAYER_SPRINT = 265; // px per second, burns ember
export const PLAYER_RADIUS = 16;
export const SWING_RANGE = 52; // axe reach in px
export const SWING_ARC = 1.9; // radians of the swing cone
export const SWING_TIME = 0.32; // seconds a swing lasts
export const AXE_DAMAGE = 15;
export const SPEAR_DAMAGE = 30;
export const SPEAR_RANGE = 68;

// Survival meters (all 0..100).
export const HUNGER_DRAIN = 100 / 240; // per second: ~4 minutes to empty
export const HUNGER_LOW = 25; // below this, health drains
export const HEALTH_DRAIN_HUNGRY = 2; // per second while starving
export const HEALTH_DRAIN_DARK = 4; // per second in darkness with no light
export const HEALTH_REGEN = 1.5; // per second while fed and lit
export const EMBER_DRAIN = 100 / 300; // lantern burn per second
export const EMBER_SWING = 1; // ember spent per swing
export const EMBER_SPRINT = 3; // ember spent per second of sprinting
export const EMBER_CRAFT = 5; // ember spent to kindle a campfire
export const EMBER_SHARD = 20; // ember restored by one shard
export const EMBER_CAMPFIRE_REFILL = 8; // ember per second near a campfire
export const BERRY_FOOD = 25; // hunger restored by one berry

// Gathering: hits to break a node, and what it yields.
export const NODE_HITS = { tree: 3, rock: 3, crystal: 2, bush: 1 };
export const NODE_YIELD = { tree: 3, rock: 3, crystal: 2, bush: 2 };

// Crafting recipes: [resource, amount] pairs. Crafting spends ember too, so
// every build is a choice: light now, or safety later.
export const RECIPES = {
  campfire: { cost: { wood: 5, stone: 3 }, ember: 5, label: 'Campfire' },
  fence: { cost: { wood: 3 }, ember: 0, label: 'Wooden fence' },
  spear: { cost: { wood: 2, ember: 2 }, ember: 0, label: 'Ember spear' },
};

// Wraiths: the night threat. They hunt light, fear campfire light.
export const WRAITH_BASE_SPEED = 95;
export const WRAITH_SPEED_PER_DAY = 4;
export const WRAITH_HP = 30;
export const WRAITH_HIT = 12; // health lost per wraith hit
export const WRAITH_ATTACK_TIME = 0.9; // seconds between hits
export const WRAITH_MAX = 8;
export const WRAITH_SPAWN_INTERVAL = 7; // seconds between spawns at night
export const CAMPFIRE_REPEL_RADIUS = 240; // wraiths will not enter this circle
export const CAMPFIRE_LIGHT_RADIUS = 220;

// Light: the lantern's radius grows with its ember, so a dying lantern
// literally shrinks your world.
export const LANTERN_BASE_RADIUS = 90;
export const LANTERN_EMBER_RADIUS = 1.2;

// Score.
export const SCORE_PER_DAY = 100;
export const SCORE_PER_WRAITH = 25;

// Deterministic world: the same seed always grows the same island, so a
// screenshot staged from a seed is reproducible.
export const WORLD_SEED = 20261130;
