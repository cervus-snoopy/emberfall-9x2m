// EMBERFALL — input.js
// One job: read the keyboard and the mouse into one plain state object the
// game loop polls. WASD/arrows move, Shift sprints, Space or click swings the
// axe, 1/2/3 craft, Q eats a berry, C opens the craft menu, Enter starts,
// R restarts, M mutes. Nothing else in the game touches event listeners.

export function createInput(canvas) {
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    swing: false, // edge-triggered: set true on press, consumed by the loop
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    keys: new Set(), // raw keys held, for menus and one-shot actions
    pressed: new Set(), // keys pressed since the last poll, consumed by the loop
  };

  const KEYMAP = {
    KeyW: 'up',
    ArrowUp: 'up',
    KeyS: 'down',
    ArrowDown: 'down',
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
    ShiftLeft: 'sprint',
    ShiftRight: 'sprint',
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const dir = KEYMAP[e.code];
    if (dir) input[dir] = true;
    if (e.code === 'Space') {
      input.swing = true;
      e.preventDefault();
    }
    input.keys.add(e.code);
    input.pressed.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    const dir = KEYMAP[e.code];
    if (dir) input[dir] = false;
    input.keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = false;
    input.sprint = false;
    input.keys.clear();
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      input.mouseDown = true;
      input.swing = true;
    }
  });

  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });

  // The loop calls this once a frame after reading the edge-triggered flags.
  input.consumeEdges = function consumeEdges() {
    input.swing = false;
    input.pressed.clear();
  };

  return input;
}
