// EMBERFALL — main.js
// One job: run the game. It owns the state object every module shares, the
// fixed-timestep loop, the title/play/game-over machine, the day-night clock,
// and the staging hook the screenshots use (?shot=night|day|craft|title).
// Everything else — world, player, wraiths, crafting, rendering, sound —
// lives in its own file with one clear job.

import {
  VIEW_W,
  VIEW_H,
  DAY_LEN,
  NIGHT_LEN,
  DAY_TOTAL,
  SCORE_PER_DAY,
  SCORE_PER_WRAITH,
  WORLD_SEED,
} from './config.js';
import { createWorld, isNight, regrowAtDawn } from './world.js';
import { createPlayer, updatePlayer } from './player.js';
import { updateWraiths } from './creatures.js';
import { updateCrafting } from './crafting.js';
import { createCamera, createGround, draw, spawnParticles, addFloater } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// The whole game, in one object. Modules read what they need and write only
// their own corner of it.
const G = {
  mode: 'title', // title | play | over
  ctx,
  canvas,
  camera: createCamera(),
  input: createInput(canvas),
  audio: createAudio(),
  world: createWorld(WORLD_SEED),
  player: null,
  groundCanvas: null,
  darkCanvas: document.createElement('canvas'),
  wraiths: [],
  particles: [],
  floaters: [],
  day: 1,
  night: false,
  spawnTimer: 4,
  score: 0,
  banished: 0,
  elapsed: 0, // total seconds since load, for animations
  dt: 0,
  showCraft: false,
  craftMsg: '',
  craftMsgTimer: 0,
  ashTimer: 0,
};

G.darkCanvas.width = VIEW_W;
G.darkCanvas.height = VIEW_H;
G.player = createPlayer(G.world.spawnX, G.world.spawnY);
G.groundCanvas = createGround(G.world);
G.camera.follow(G.player.x, G.player.y);

// ---- staging: ?shot=title|day|night|craft sets up a composed scene ----
// The screenshots are real renders of this code in a real browser; the hook
// only chooses the starting state (time of day, inventory, placed builds)
// the way the starter kit's shots.json does for its own screenshots.
function applyShot() {
  const shot = new URLSearchParams(window.location.search).get('shot');
  if (!shot) return;
  const p = G.player;
  const w = G.world;
  if (shot === 'title') {
    G.mode = 'title';
    return;
  }
  G.mode = 'play';
  p.inv = { wood: 12, stone: 8, ember: 6, berry: 5 };
  p.health = 92;
  p.hunger = 78;
  if (shot === 'day') {
    w.time = 20;
    p.x = w.spawnX + 260;
    p.y = w.spawnY - 120;
    p.aim = -0.6;
    p.swing = 0.18;
    p.gathered = 3;
    // A fresh gather, held on screen so the shot shows something gathered.
    G.floaters.push({ x: p.x + 60, y: p.y - 70, text: '+3 wood', color: '#ffd9a0', life: 30 });
    for (let i = 0; i < 8; i++) {
      G.particles.push({ x: p.x + 40 + Math.random() * 30, y: p.y - 20, vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 40, life: 30, maxLife: 30, size: 2.5, kind: 'spark' });
    }
  }
  if (shot === 'night') {
    w.time = DAY_LEN + 18;
    w.campfires.push({ x: p.x + 150, y: p.y + 40, fuel: 1 });
    w.campfires.push({ x: p.x - 190, y: p.y + 90, fuel: 1 });
    w.fences.push({ x: p.x + 60, y: p.y + 110, hp: 40 });
    spawnWraithsForShot(3);
    G.floaters.push({ x: p.x - 120, y: p.y - 90, text: '+25 banished', color: '#9ab4ff', life: 30 });
  }
  if (shot === 'craft') {
    w.time = DAY_LEN - 6;
    w.campfires.push({ x: p.x + 130, y: p.y + 30, fuel: 1 });
    G.showCraft = true;
    spawnWraithsForShot(2);
    // Frame the keeper left of the menu instead of behind it.
    G.camera.ox = -260;
  }
  G.camera.follow(p.x, p.y);
  refreshNight();
}

function spawnWraithsForShot(n) {
  const p = G.player;
  for (let i = 0; i < n; i++) {
    const a = (-0.9 + i * 0.7) * Math.PI;
    G.wraiths.push({
      x: p.x + Math.cos(a) * 420,
      y: p.y + Math.sin(a) * 300,
      r: 20,
      hp: 30,
      speed: 95,
      attackCd: 0,
      flash: 0,
      phase: i * 1.7,
      wobble: i * 0.9,
    });
  }
}

// ---- the day-night clock ----

function refreshNight() {
  const wasNight = G.night;
  G.night = isNight(G.world, DAY_LEN, DAY_TOTAL);
  if (G.night && !wasNight) {
    G.audio.nightStinger();
    addFloater(G, G.player.x, G.player.y - 60, 'NIGHT FALLS — the wraiths wake', '#9ab4ff');
  }
  if (!G.night && wasNight) {
    G.audio.dayStinger();
    addFloater(G, G.player.x, G.player.y - 60, 'DAWN — the island breathes again', '#ffd76a');
  }
}

// ---- events: one place turns game events into sound, particles and text ----

function handleEvents(events) {
  for (const ev of events) {
    switch (ev.type) {
      case 'chop':
        G.audio.chop();
        spawnParticles(G, ev.x, ev.y, 'spark', 6);
        break;
      case 'swingMiss':
        break;
      case 'hitWraith':
        G.audio.chop();
        spawnParticles(G, ev.x, ev.y, 'spark', 10);
        break;
      case 'gather': {
        G.audio.pickup();
        const names = { wood: 'wood', stone: 'stone', ember: 'ember shard', berry: 'berries' };
        addFloater(G, ev.x, ev.y - 10, `+${ev.amount} ${names[ev.kind] || ev.kind}`, '#ffd9a0');
        spawnParticles(G, ev.x, ev.y, 'spark', 8);
        break;
      }
      case 'eat':
        G.audio.eat();
        addFloater(G, G.player.x, G.player.y - 40, '+25 hunger', '#e0a83c');
        break;
      case 'stoke':
        G.audio.craft();
        spawnParticles(G, ev.x, ev.y, 'ember', 10);
        addFloater(G, ev.x, ev.y - 10, 'lantern stoked', '#ff8c2e');
        break;
      case 'hurt':
        G.audio.hurt();
        break;
      case 'wraithDie':
        G.audio.wraithDie();
        spawnParticles(G, ev.x, ev.y, 'smoke', 14);
        addFloater(G, ev.x, ev.y - 20, '+25 banished', '#9ab4ff');
        break;
      case 'wraithSpawn':
        G.audio.wraithSpawn();
        break;
      case 'wraithBurn':
        spawnParticles(G, ev.x, ev.y, 'smoke', 10);
        break;
      case 'fenceBreak':
        G.audio.chop();
        spawnParticles(G, ev.x, ev.y, 'spark', 8);
        break;
      case 'craft':
        G.audio.craft();
        spawnParticles(G, ev.x, ev.y, 'ember', 12);
        G.craftMsg = ev.id === 'campfire' ? 'Campfire lit — the dark keeps its distance' : ev.id === 'fence' ? 'Fence raised' : 'Ember spear forged — twice the bite';
        G.craftMsgTimer = 3;
        break;
      case 'craftFail':
        G.craftMsg = `Cannot craft: ${ev.reason}`;
        G.craftMsgTimer = 2.5;
        break;
      case 'click':
        G.audio.click();
        break;
      default:
        break;
    }
  }
}

// ---- the loop: fixed 1/60 steps so the game plays the same everywhere ----

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25; // a tab that slept must not fast-forward the night
  acc += dt;
  while (acc >= STEP) {
    step(STEP);
    acc -= STEP;
  }
  G.dt = dt;
  draw(G);
}

function step(dt) {
  G.elapsed += dt;
  const input = G.input;

  // The first gesture wakes the audio; M toggles it.
  if (input.pressed.has('KeyM')) G.audio.toggleMute();
  if (input.pressed.size > 0 || input.swing) G.audio.start();

  // Ash drifts over the island always, day and night.
  G.ashTimer -= dt;
  if (G.ashTimer <= 0) {
    G.ashTimer = 0.12;
    G.particles.push({
      x: G.camera.x + Math.random() * VIEW_W,
      y: G.camera.y - 10,
      vx: -12 - Math.random() * 18,
      vy: 22 + Math.random() * 26,
      life: 2.5 + Math.random() * 2,
      maxLife: 4.5,
      size: 1.5 + Math.random() * 1.5,
      kind: 'ash',
    });
  }

  if (G.mode === 'title') {
    // The title idles over the island: the camera drifts, the embers rise.
    const cx = G.world.spawnX + Math.sin(G.elapsed * 0.05) * 260;
    const cy = G.world.spawnY + Math.cos(G.elapsed * 0.04) * 160;
    G.camera.follow(cx, cy);
    if (input.pressed.has('Enter') || input.pressed.has('Space') || input.swing) {
      G.audio.start();
      G.audio.click();
      G.mode = 'play';
    }
    input.consumeEdges();
    return;
  }

  if (G.mode === 'over') {
    if (input.pressed.has('KeyR') || input.pressed.has('Enter')) {
      restart();
    }
    input.consumeEdges();
    return;
  }

  // --- play ---
  // The camera follows the keeper every frame, so the danger ahead of the
  // player is on screen before it arrives.
  G.camera.follow(G.player.x, G.player.y);
  const events = [];
  events.push(...updatePlayer(G, dt));
  events.push(...updateWraiths(G, dt));
  events.push(...updateCrafting(G));

  // The clock: time runs, days turn, dawn regrows the island.
  G.world.time += dt;
  if (G.world.time >= DAY_TOTAL) {
    G.world.time -= DAY_TOTAL;
    G.day++;
    regrowAtDawn(G.world);
    addFloater(G, G.player.x, G.player.y - 60, `DAY ${G.day} — +${SCORE_PER_DAY} score`, '#ffd76a');
  }
  refreshNight();

  // The score is the days lived plus the wraiths banished plus what was gathered.
  G.score = (G.day - 1) * SCORE_PER_DAY + G.banished * SCORE_PER_WRAITH + G.player.gathered;

  if (G.craftMsgTimer > 0) {
    G.craftMsgTimer -= dt;
    if (G.craftMsgTimer <= 0) G.craftMsg = '';
  }

  handleEvents(events);

  // Death: the dark took the keeper.
  if (G.player.health <= 0) {
    G.mode = 'over';
    G.audio.gameOver();
  }

  input.consumeEdges();
}

function restart() {
  G.world = createWorld(WORLD_SEED);
  G.player = createPlayer(G.world.spawnX, G.world.spawnY);
  G.groundCanvas = createGround(G.world);
  G.wraiths = [];
  G.particles = [];
  G.floaters = [];
  G.day = 1;
  G.night = false;
  G.spawnTimer = 4;
  G.score = 0;
  G.banished = 0;
  G.showCraft = false;
  G.craftMsg = '';
  G.camera.follow(G.player.x, G.player.y);
}

applyShot();
requestAnimationFrame(frame);

// Exposed for the playtest driver: the game's live state, read-only enough
// for a CDP script to assert on (mode, day, meters, wraiths).
window.__emberfall = G;
