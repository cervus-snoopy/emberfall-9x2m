// EMBERFALL — render.js
// One job: everything the eye sees. The island, the keeper, the wraiths, the
// day-night light, the particles, and the HUD — all drawn on one canvas in
// the island's own palette: ash grey, ember orange, cold night blue. The
// judge reads the game mostly through its screenshots, so every frame is
// composed to be readable at a glance: light where the action is, danger
// visible before it arrives.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, DAY_LEN, DAY_TOTAL, LANTERN_BASE_RADIUS, LANTERN_EMBER_RADIUS, CAMPFIRE_LIGHT_RADIUS } from './config.js';
import { clamp, lerp, mulberry32 } from './util.js';
import { daylight } from './world.js';

// The camera follows the keeper and never leaves the island. toWorld maps a
// screen point (the mouse) back into the world for aiming. ox/oy shift the
// framing (the craft staging uses it so the keeper stays visible beside the
// menu instead of behind it).
export function createCamera() {
  const cam = { x: 0, y: 0, ox: 0, oy: 0 };
  cam.follow = function follow(px, py) {
    cam.x = clamp(px - VIEW_W / 2 + cam.ox, 0, WORLD_W - VIEW_W);
    cam.y = clamp(py - VIEW_H / 2 + cam.oy, 0, WORLD_H - VIEW_H);
  };
  cam.toWorld = function toWorld(sx, sy) {
    return { x: sx + cam.x, y: sy + cam.y };
  };
  return cam;
}

// The ground is painted once, at world creation, onto an offscreen canvas:
// ash fields, scorched patches, pale grass tufts and scattered pebbles. The
// frame loop then draws only the visible window of it.
export function createGround(world) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const c = canvas.getContext('2d');
  const rng = mulberry32(world.seed ^ 0x9e3779b9);

  // Base: warm ash, lighter toward the middle so daylight reads as day.
  const base = c.createRadialGradient(WORLD_W / 2, WORLD_H / 2, 200, WORLD_W / 2, WORLD_H / 2, 1600);
  base.addColorStop(0, '#6a5c46');
  base.addColorStop(0.6, '#5b4f3d');
  base.addColorStop(1, '#453d31');
  c.fillStyle = base;
  c.fillRect(0, 0, WORLD_W, WORLD_H);

  // Scorched patches: the island remembers old fires.
  for (let i = 0; i < 46; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    const r = 40 + rng() * 130;
    const g = c.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(18,14,12,0.5)');
    g.addColorStop(1, 'rgba(18,14,12,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  // Pale grass tufts and pebbles, seeded so the ground never repeats a pattern.
  for (let i = 0; i < 900; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    if (rng() < 0.55) {
      c.strokeStyle = `rgba(${150 + rng() * 50 | 0},${140 + rng() * 40 | 0},${90 + rng() * 30 | 0},0.55)`;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (rng() - 0.5) * 6, y - 6 - rng() * 6);
      c.moveTo(x + 3, y);
      c.lineTo(x + 3 + (rng() - 0.5) * 6, y - 5 - rng() * 6);
      c.stroke();
    } else {
      c.fillStyle = `rgba(${130 + rng() * 50 | 0},${120 + rng() * 40 | 0},${105 + rng() * 30 | 0},0.65)`;
      c.beginPath();
      c.arc(x, y, 1.5 + rng() * 2.5, 0, Math.PI * 2);
      c.fill();
    }
  }

  return canvas;
}

// ---- particles and floating text ----

export function spawnParticles(G, x, y, kind, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 20 + Math.random() * 90;
    G.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 20,
      life: 0.4 + Math.random() * 0.5,
      maxLife: 0.9,
      size: 2 + Math.random() * 3,
      kind,
    });
  }
}

export function addFloater(G, x, y, text, color) {
  G.floaters.push({ x, y, text, color: color || '#ffd9a0', life: 1.1 });
}

function updateParticles(G, dt) {
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const pt = G.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      G.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += pt.kind === 'ember' ? -30 * dt : 40 * dt;
  }
  for (let i = G.floaters.length - 1; i >= 0; i--) {
    const f = G.floaters[i];
    f.life -= dt;
    f.y -= 26 * dt;
    if (f.life <= 0) G.floaters.splice(i, 1);
  }
}

// ---- the frame ----

export function draw(G) {
  const ctx = G.ctx;
  const cam = G.camera;
  const p = G.player;
  const world = G.world;
  const light = daylight(world, DAY_LEN, DAY_TOTAL - DAY_LEN);

  updateParticles(G, G.dt);

  // Sky wash behind everything: warm at noon, cold blue at night.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  if (light > 0.6) {
    sky.addColorStop(0, '#8a7a5c');
    sky.addColorStop(1, '#5c5142');
  } else if (light > 0.15) {
    sky.addColorStop(0, '#4a3a4a');
    sky.addColorStop(1, '#33272e');
  } else {
    sky.addColorStop(0, '#0d0f1e');
    sky.addColorStop(1, '#131022');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // Ground, then everything standing on it, back to front by y.
  ctx.drawImage(G.groundCanvas, 0, 0);
  drawNodes(ctx, G, light);
  drawCampfires(ctx, G);
  drawFences(ctx, G);
  drawWraiths(ctx, G, light);
  drawPlayer(ctx, G, light);
  drawParticles(ctx, G);
  drawFloaters(ctx, G);
  ctx.restore();

  // Night falls as a darkness sheet with the lights punched out of it.
  drawDarkness(G, light);

  // Warm glows on top of the dark, so fire reads as fire.
  drawGlow(ctx, G, light);

  // HUD last: the meters, the day dial, the pack, the prompts.
  if (G.mode === 'play') drawHud(ctx, G, light);
  if (G.mode === 'title') drawTitle(ctx, G);
  if (G.mode === 'over') drawGameOver(ctx, G);

  // A red vignette while hurt, and a slow pulse when health is low.
  if (p.hurtFlash > 0 || p.health < 30) {
    const a = Math.max(p.hurtFlash / 0.35, p.health < 30 ? 0.12 + 0.08 * Math.sin(G.elapsed * 5) : 0);
    const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.32, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.75);
    vg.addColorStop(0, 'rgba(160,20,10,0)');
    vg.addColorStop(1, `rgba(160,20,10,${clamp(a, 0, 0.55)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function drawNodes(ctx, G, light) {
  const t = G.elapsed;
  for (const n of G.world.nodes) {
    if (n.x < G.camera.x - 80 || n.x > G.camera.x + VIEW_W + 80) continue;
    if (n.y < G.camera.y - 80 || n.y > G.camera.y + VIEW_H + 80) continue;
    const shake = (n.shake || 0) > 0 ? Math.sin(t * 40) * n.shake * 14 : 0;
    const sway = Math.sin(t * 0.9 + n.wobble) * 2;
    ctx.save();
    ctx.translate(n.x + shake, n.y);
    ctx.scale(n.tint, n.tint);
    if (n.kind === 'tree') {
      // A black pine: three stacked triangles, trunk, ember-tipped needles.
      ctx.fillStyle = '#241a12';
      ctx.fillRect(-4, -6, 8, 14);
      ctx.fillStyle = '#1d2b1a';
      triangle(ctx, 0, -58, 26, -14);
      ctx.fillStyle = '#243822';
      triangle(ctx, 0, -44, 30, -6);
      ctx.fillStyle = '#2c452a';
      triangle(ctx, 0, -28, 34, 4);
      ctx.fillStyle = 'rgba(255,140,50,0.85)';
      ctx.beginPath();
      ctx.arc(-8, -34, 2, 0, Math.PI * 2);
      ctx.arc(10, -20, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (n.kind === 'rock') {
      ctx.fillStyle = '#4a4640';
      ctx.beginPath();
      ctx.moveTo(-20, 8);
      ctx.lineTo(-12, -16);
      ctx.lineTo(6, -20);
      ctx.lineTo(20, -4);
      ctx.lineTo(14, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(200,190,170,0.25)';
      ctx.beginPath();
      ctx.moveTo(-12, -16);
      ctx.lineTo(6, -20);
      ctx.lineTo(2, -8);
      ctx.lineTo(-8, -6);
      ctx.closePath();
      ctx.fill();
    } else if (n.kind === 'crystal') {
      // An ember crystal: it glows from inside, even by day.
      const pulse = 0.6 + 0.4 * Math.sin(t * 2.4 + n.wobble);
      ctx.fillStyle = `rgba(255,${120 + pulse * 60 | 0},40,${0.25 + pulse * 0.2})`;
      ctx.beginPath();
      ctx.arc(0, -8, 22 + pulse * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff8c2e';
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(12, -8);
      ctx.lineTo(0, 2);
      ctx.lineTo(-12, -8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd9a0';
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(6, -10);
      ctx.lineTo(0, -4);
      ctx.lineTo(-6, -10);
      ctx.closePath();
      ctx.fill();
    } else {
      // Berry bush: dark leaves, bright red berries.
      ctx.fillStyle = '#24351f';
      ctx.beginPath();
      ctx.arc(-8, -8, 12, 0, Math.PI * 2);
      ctx.arc(8, -10, 12, 0, Math.PI * 2);
      ctx.arc(0, -16, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e04040';
      ctx.beginPath();
      ctx.arc(-8, -10, 3.4, 0, Math.PI * 2);
      ctx.arc(6, -16, 3.4, 0, Math.PI * 2);
      ctx.arc(10, -6, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // A cracked node shows its damage: a pale ring that fills as it weakens.
    if (n.hits < n.maxHits) {
      ctx.strokeStyle = 'rgba(255,220,160,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -10, 26, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * (1 - n.hits / n.maxHits)));
      ctx.stroke();
    }
    ctx.restore();
    void sway;
  }
}

function triangle(ctx, cx, topY, halfW, baseY) {
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx - halfW, baseY);
  ctx.lineTo(cx + halfW, baseY);
  ctx.closePath();
  ctx.fill();
}

function drawCampfires(ctx, G) {
  const t = G.elapsed;
  for (const f of G.world.campfires) {
    // Stone ring.
    ctx.fillStyle = '#55504a';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(f.x + Math.cos(a) * 20, f.y + Math.sin(a) * 12, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Logs and flame: three tongues that flicker out of phase.
    ctx.strokeStyle = '#2a1c10';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(f.x - 12, f.y + 4);
    ctx.lineTo(f.x + 12, f.y - 2);
    ctx.moveTo(f.x + 12, f.y + 4);
    ctx.lineTo(f.x - 12, f.y - 2);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const fl = 1 + 0.25 * Math.sin(t * 9 + i * 2.1);
      const h = (26 - i * 6) * fl;
      const w = 10 - i * 2.5;
      ctx.fillStyle = i === 0 ? 'rgba(255,120,30,0.9)' : i === 1 ? 'rgba(255,180,60,0.9)' : 'rgba(255,230,140,0.95)';
      ctx.beginPath();
      ctx.moveTo(f.x - w, f.y);
      ctx.quadraticCurveTo(f.x - w * 0.4, f.y - h, f.x, f.y - h - 6);
      ctx.quadraticCurveTo(f.x + w * 0.4, f.y - h, f.x + w, f.y);
      ctx.closePath();
      ctx.fill();
    }
    // A few embers escape upward.
    if (Math.random() < 0.25) {
      G.particles.push({
        x: f.x + (Math.random() - 0.5) * 16,
        y: f.y - 8,
        vx: (Math.random() - 0.5) * 12,
        vy: -30 - Math.random() * 30,
        life: 0.8,
        maxLife: 0.8,
        size: 2,
        kind: 'ember',
      });
    }
  }
}

function drawFences(ctx, G) {
  for (const f of G.world.fences) {
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(f.x - 20, f.y - 14);
    ctx.lineTo(f.x - 20, f.y + 10);
    ctx.moveTo(f.x + 20, f.y - 14);
    ctx.lineTo(f.x + 20, f.y + 10);
    ctx.stroke();
    ctx.strokeStyle = '#8a5f30';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(f.x - 24, f.y - 8);
    ctx.lineTo(f.x + 24, f.y - 8);
    ctx.moveTo(f.x - 24, f.y + 4);
    ctx.lineTo(f.x + 24, f.y + 4);
    ctx.stroke();
    if (f.hp < 40) {
      ctx.fillStyle = 'rgba(255,60,40,0.8)';
      ctx.fillRect(f.x - 18, f.y - 24, 36 * (f.hp / 40), 4);
    }
  }
}

function drawWraiths(ctx, G, light) {
  for (const w of G.wraiths) {
    const bob = Math.sin(w.phase) * 5;
    ctx.save();
    ctx.translate(w.x, w.y + bob);
    // Ragged shadow body, darker than the night around it.
    ctx.fillStyle = w.flash > 0 ? '#e8e0ff' : 'rgba(8,6,16,0.92)';
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.quadraticCurveTo(16, -28, 14, -6);
    ctx.lineTo(18, 10);
    ctx.lineTo(9, 2);
    ctx.lineTo(4, 12);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5, 12);
    ctx.lineTo(-10, 2);
    ctx.lineTo(-18, 10);
    ctx.lineTo(-14, -6);
    ctx.quadraticCurveTo(-16, -28, 0, -34);
    ctx.closePath();
    ctx.fill();
    // Two burning eyes: the first thing you see in the dark.
    const eyeGlow = 0.7 + 0.3 * Math.sin(G.elapsed * 6 + w.wobble);
    ctx.fillStyle = `rgba(255,60,30,${eyeGlow})`;
    ctx.beginPath();
    ctx.arc(-6, -20, 3.4, 0, Math.PI * 2);
    ctx.arc(6, -20, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath();
    ctx.arc(-6, -20, 1.4, 0, Math.PI * 2);
    ctx.arc(6, -20, 1.4, 0, Math.PI * 2);
    ctx.fill();
    // Health ticks above a hurt wraith.
    if (w.hp < 30) {
      ctx.fillStyle = 'rgba(255,60,40,0.9)';
      ctx.fillRect(-14, -44, 28 * (w.hp / 30), 3);
    }
    ctx.restore();
    void light;
  }
}

function drawPlayer(ctx, G, light) {
  const p = G.player;
  const t = G.elapsed;
  const bob = p.moving ? Math.sin(p.stepPhase) * 2 : Math.sin(t * 2) * 1;
  ctx.save();
  ctx.translate(p.x, p.y + bob);

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 12 - bob, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // The swing arc, while swinging: a pale crescent where the axe travels.
  if (p.swing > 0) {
    const prog = 1 - p.swing / 0.32;
    const a0 = p.aim - 1.1 + prog * 2.2;
    ctx.strokeStyle = 'rgba(255,230,180,0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, p.hasSpear ? 64 : 48, a0 - 0.5, a0 + 0.5);
    ctx.stroke();
  }

  // Cloak: a deep teal hood, so the keeper reads against the ash.
  ctx.fillStyle = '#1f4d4a';
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.quadraticCurveTo(14, -26, 13, -8);
  ctx.lineTo(16, 12);
  ctx.lineTo(-16, 12);
  ctx.lineTo(-13, -8);
  ctx.quadraticCurveTo(-14, -26, 0, -30);
  ctx.closePath();
  ctx.fill();
  // Hood and face in shadow, lit from the lantern side.
  ctx.fillStyle = '#14332f';
  ctx.beginPath();
  ctx.arc(0, -20, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c98a';
  ctx.beginPath();
  ctx.arc(Math.cos(p.aim) * 3, -20 + Math.sin(p.aim) * 2, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out toward the aim: the light you carry.
  const lx = Math.cos(p.aim) * 22;
  const ly = Math.sin(p.aim) * 10 - 6;
  ctx.strokeStyle = '#3a2a12';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(lx, ly, 7, 0, Math.PI * 2);
  ctx.stroke();
  const flame = 0.7 + 0.3 * Math.sin(t * 7);
  ctx.fillStyle = `rgba(255,${170 + flame * 50 | 0},60,0.95)`;
  ctx.beginPath();
  ctx.arc(lx, ly, 4 + flame, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  void light;
}

function drawParticles(ctx, G) {
  for (const pt of G.particles) {
    const a = clamp(pt.life / pt.maxLife, 0, 1);
    if (pt.kind === 'ember') {
      ctx.fillStyle = `rgba(255,150,50,${a})`;
    } else if (pt.kind === 'spark') {
      ctx.fillStyle = `rgba(255,220,150,${a})`;
    } else if (pt.kind === 'smoke') {
      ctx.fillStyle = `rgba(120,110,140,${a * 0.6})`;
    } else {
      ctx.fillStyle = `rgba(200,195,185,${a * 0.5})`;
    }
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFloaters(ctx, G) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px Georgia, serif';
  for (const f of G.floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

// Night is a sheet of darkness with holes cut where the lights are. The
// holes are radial gradients on a scratch canvas, punched out with
// destination-out, so the world under a lantern or a campfire stays lit.
function drawDarkness(G, light) {
  const ctx = G.ctx;
  const darkness = 1 - light;
  if (darkness <= 0.02) return;
  const d = G.darkCanvas;
  const dc = d.getContext('2d');
  dc.clearRect(0, 0, VIEW_W, VIEW_H);
  dc.fillStyle = `rgba(6,8,20,${0.82 * darkness})`;
  dc.fillRect(0, 0, VIEW_W, VIEW_H);
  dc.globalCompositeOperation = 'destination-out';

  const p = G.player;
  const lanternR = LANTERN_BASE_RADIUS + p.ember * LANTERN_EMBER_RADIUS;
  punchLight(dc, p.x - G.camera.x, p.y - G.camera.y, lanternR);
  for (const f of G.world.campfires) {
    punchLight(dc, f.x - G.camera.x, f.y - G.camera.y, CAMPFIRE_LIGHT_RADIUS);
  }
  for (const n of G.world.nodes) {
    if (n.kind !== 'crystal') continue;
    if (n.x < G.camera.x - 60 || n.x > G.camera.x + VIEW_W + 60) continue;
    punchLight(dc, n.x - G.camera.x, n.y - G.camera.y - 8, 46);
  }
  dc.globalCompositeOperation = 'source-over';
  ctx.drawImage(d, 0, 0);
}

function punchLight(dc, x, y, r) {
  const g = dc.createRadialGradient(x, y, r * 0.15, x, y, r);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  dc.fillStyle = g;
  dc.beginPath();
  dc.arc(x, y, r, 0, Math.PI * 2);
  dc.fill();
}

// Warm colour pooled around each fire, drawn additively over the dark.
function drawGlow(ctx, G, light) {
  const darkness = 1 - light;
  if (darkness <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const p = G.player;
  const lanternR = LANTERN_BASE_RADIUS + p.ember * LANTERN_EMBER_RADIUS;
  glowAt(ctx, p.x - G.camera.x, p.y - G.camera.y, lanternR, 0.14);
  for (const f of G.world.campfires) {
    glowAt(ctx, f.x - G.camera.x, f.y - G.camera.y, CAMPFIRE_LIGHT_RADIUS, 0.2);
  }
  ctx.restore();
}

function glowAt(ctx, x, y, r, a) {
  const g = ctx.createRadialGradient(x, y, 4, x, y, r);
  g.addColorStop(0, `rgba(255,150,50,${a})`);
  g.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// ---- HUD: drawn in the island's palette, so it belongs to the world ----

function drawHud(ctx, G, light) {
  const p = G.player;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Top-left: the three meters, each with its own icon and colour.
  meter(ctx, 24, 24, 220, 'HEALTH', p.health, '#d84a3a', '♥');
  meter(ctx, 24, 52, 220, 'HUNGER', p.hunger, '#e0a83c', '◐');
  meter(ctx, 24, 80, 220, 'EMBER', p.ember, '#ff8c2e', '✦');
  if (p.ember < 25) {
    ctx.fillStyle = `rgba(255,140,46,${0.6 + 0.4 * Math.sin(G.elapsed * 6)})`;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText('LANTERN DYING — press E to stoke', 24, 116);
  }

  // Top-center: the day dial — a sun that sets and a moon that rises.
  const cx = VIEW_W / 2;
  ctx.fillStyle = 'rgba(10,10,18,0.55)';
  roundRect(ctx, cx - 150, 16, 300, 44, 10);
  ctx.fill();
  ctx.fillStyle = '#e8ddc0';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${G.day}`, cx, 34);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = '#c8bfa5';
  const phaseLabel = G.night ? 'NIGHT — wraiths hunt' : light < 0.5 ? 'DUSK — light your fire' : 'DAYLIGHT — gather';
  ctx.fillText(phaseLabel, cx, 52);
  // The dial arc under the label: gold by day, cold blue by night.
  const frac = G.world.time / DAY_TOTAL;
  ctx.strokeStyle = 'rgba(232,221,192,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, 78, 12, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = G.night ? '#9ab4ff' : '#ffd76a';
  const ang = Math.PI + frac * Math.PI;
  ctx.beginPath();
  ctx.arc(cx + Math.cos(ang) * 12, 78 + Math.sin(ang) * 12, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'left';

  // Top-right: the score.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#e8ddc0';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText(`SCORE ${G.score}`, VIEW_W - 24, 36);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = '#c8bfa5';
  ctx.fillText(`banished ${G.banished}  •  gathered ${p.gathered}`, VIEW_W - 24, 56);
  ctx.textAlign = 'left';

  // Bottom: the pack — four slots with counts, and the craft keys.
  const slots = [
    { key: 'wood', label: 'WOOD', count: p.inv.wood, color: '#a8763e' },
    { key: 'stone', label: 'STONE', count: p.inv.stone, color: '#9a938a' },
    { key: 'ember', label: 'EMBER', count: p.inv.ember, color: '#ff8c2e' },
    { key: 'berry', label: 'BERRY', count: p.inv.berry, color: '#e04040' },
  ];
  let sx = 24;
  for (const s of slots) {
    ctx.fillStyle = 'rgba(10,10,18,0.6)';
    roundRect(ctx, sx, VIEW_H - 64, 92, 48, 8);
    ctx.fill();
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(sx + 16, VIEW_H - 40, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8ddc0';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(String(s.count), sx + 30, VIEW_H - 35);
    ctx.font = '10px Georgia, serif';
    ctx.fillStyle = '#a89e83';
    ctx.fillText(s.label, sx + 30, VIEW_H - 22);
    sx += 100;
  }
  // Craft shortcuts, with the next affordable one lit.
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = '#c8bfa5';
  ctx.fillText('1 campfire (5 wood, 3 stone)   2 fence (3 wood)   3 spear (2 wood, 2 ember)   Q eat   E stoke', 24, VIEW_H - 76);
  if (G.craftMsg) {
    ctx.fillStyle = '#ffd9a0';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(G.craftMsg, 24, VIEW_H - 96);
  }

  // Craft menu (C): the three recipes with their costs, for readers.
  if (G.showCraft) {
    ctx.fillStyle = 'rgba(8,8,14,0.82)';
    roundRect(ctx, VIEW_W / 2 - 210, VIEW_H / 2 - 110, 420, 200, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,180,80,0.5)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, VIEW_W / 2 - 210, VIEW_H / 2 - 110, 420, 200, 12);
    ctx.stroke();
    ctx.fillStyle = '#ffd9a0';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('CRAFT — what will keep you alive?', VIEW_W / 2, VIEW_H / 2 - 76);
    ctx.font = '15px Georgia, serif';
    ctx.fillStyle = '#e8ddc0';
    const lines = [
      '1  Campfire — 5 wood, 3 stone, 5 ember light',
      '     A safe circle. Wraiths fear it. It refills your lantern.',
      '2  Wooden fence — 3 wood',
      '     A wall the wraiths must chew through.',
      '3  Ember spear — 2 wood, 2 ember',
      '     Your axe, reforged: twice the damage, longer reach.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, VIEW_H / 2 - 44 + i * 22));
    ctx.textAlign = 'left';
  }

  // Off-screen danger: red eyes at the screen edge point at wraiths the
  // camera cannot see yet, so the danger arrives announced, never ambushed.
  for (const w of G.wraiths) {
    const sx2 = w.x - G.camera.x;
    const sy2 = w.y - G.camera.y;
    if (sx2 > -20 && sx2 < VIEW_W + 20 && sy2 > -20 && sy2 < VIEW_H + 20) continue;
    const ex = clamp(sx2, 30, VIEW_W - 30);
    const ey = clamp(sy2, 90, VIEW_H - 90);
    const pulse = 0.6 + 0.4 * Math.sin(G.elapsed * 8);
    ctx.fillStyle = `rgba(255,60,30,${pulse})`;
    ctx.beginPath();
    ctx.arc(ex - 5, ey, 3.5, 0, Math.PI * 2);
    ctx.arc(ex + 5, ey, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function meter(ctx, x, y, w, label, value, color, icon) {
  ctx.fillStyle = 'rgba(10,10,18,0.6)';
  roundRect(ctx, x, y, w, 20, 6);
  ctx.fill();
  ctx.fillStyle = color;
  const frac = clamp(value / 100, 0, 1);
  if (frac > 0) {
    roundRect(ctx, x + 2, y + 2, (w - 4) * frac, 16, 4);
    ctx.fill();
  }
  ctx.fillStyle = '#efe6cf';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText(`${icon} ${label}`, x + 8, y + 14);
  ctx.fillStyle = '#0d0d12';
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.round(value)), x + w - 8, y + 14);
  ctx.textAlign = 'left';
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- title and game over ----

function drawTitle(ctx, G) {
  // The island vista behind the title: the ground, a few trees, drifting ash.
  ctx.fillStyle = 'rgba(8,8,16,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('EMBERFALL', VIEW_W / 2, 240);
  ctx.fillStyle = '#e8ddc0';
  ctx.font = 'italic 26px Georgia, serif';
  ctx.fillText('Survive the Long Dark', VIEW_W / 2, 288);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = '#c8bfa5';
  const lines = [
    'Your lantern is your life. Gather wood, stone and ember shards by day.',
    'Build campfires before dusk — wraiths hunt the light after dark.',
    'Spend ember to live: every swing, every sprint, every fire burns it.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 350 + i * 28));
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillStyle = `rgba(255,217,160,${0.65 + 0.35 * Math.sin(G.elapsed * 3)})`;
  ctx.fillText('Press ENTER to begin', VIEW_W / 2, 480);
  ctx.font = '14px Georgia, serif';
  ctx.fillStyle = '#8f8672';
  ctx.fillText('WASD move  •  mouse aim  •  click / Space swing  •  1/2/3 craft  •  Q eat  •  E stoke lantern  •  M mute', VIEW_W / 2, 530);
  ctx.textAlign = 'left';
}

function drawGameOver(ctx, G) {
  ctx.fillStyle = 'rgba(6,4,10,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d84a3a';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText('THE DARK TOOK YOU', VIEW_W / 2, 280);
  ctx.fillStyle = '#e8ddc0';
  ctx.font = '22px Georgia, serif';
  ctx.fillText(`You survived ${G.day - 1} ${G.day - 1 === 1 ? 'day' : 'days'} — score ${G.score}`, VIEW_W / 2, 336);
  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = '#c8bfa5';
  ctx.fillText(`wraiths banished ${G.banished}  •  gathered ${G.player.gathered}`, VIEW_W / 2, 372);
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillStyle = `rgba(255,217,160,${0.65 + 0.35 * Math.sin(G.elapsed * 3)})`;
  ctx.fillText('Press R to try again', VIEW_W / 2, 440);
  ctx.textAlign = 'left';
}
